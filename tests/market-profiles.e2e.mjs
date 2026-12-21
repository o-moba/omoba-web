// Market profiles against the real standalone build. Run after a build, in the
// market the build was made for:
//   npm run build && npm run test:market-profiles                                   # global
//   OMOBA_MARKET=ru OMOBA_VKID_CLIENT_ID=12345 npm run build && npm run test:market-profiles
// Only loopback services are contacted: a fake Account API answers the VK ID
// exchange, tickets, device lookup/approval and /me. VK itself is never called;
// the authorize redirect is only inspected. Screenshots (ru build) go to
// .agent/market-profiles/.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { chromium } from "@playwright/test";

const executablePath = process.env.OMOBA_E2E_CHROMIUM;
const browserOptions = { ...(executablePath ? { executablePath } : { channel: "chrome" }), headless: true };

// The provider-frame rehearsal belongs to test:vk-sign-in.
async function disableProviderFrame(context) {
  await context.route('**/api/auth/vk/one-tap/prepare', route => route.fulfill({
    status: 503, contentType: 'application/json', body: '{"code":"unavailable"}',
  }));
}

const required = JSON.parse(await readFile(new URL("../.next/required-server-files.json", import.meta.url), "utf8"));
const built = required.config?.env?.OMOBA_BUILT_MARKET;
const RU_LINE = "ru (ekza off, supporter on, vk_sign_in on)", GLOBAL_LINE = "global (ekza on, supporter on, vk_sign_in off)";
assert.ok(built === RU_LINE || built === GLOBAL_LINE, "run after a global or a ru build (got " + built + ")");
const market = built === RU_LINE ? "ru" : "global";

const SESSION = "e".repeat(64), TICKET = "f".repeat(64), CODE = "ABCD2345", KEY = "0123456789abcdef".repeat(4);
const calls = [];
const discoveries = [];
let staleGoogleOffer = false;
let responseRegion = market;
let apiEdition = null;
const RU_IP = "198.51.100.10", INTERNATIONAL_IP = "203.0.113.8";
const account = {
  profile: { profile_id: "a".repeat(64), nickname: "Иван#1234", rating: 1000, matches_played: 0, rated_matches: 0, wins: 0, losses: 0, progression_xp: "0", level: "1" },
  settings: { public_profile_enabled: false, public_stats_enabled: false, discoverable: false, locale: "ru", timezone: "Europe/Moscow", version: "1" },
  rules: { newcomer_matches: 10 }, session: { session_id: "s".repeat(64) },
  social: [{ provider: "vk", method: "vkid", linked_at: "2026-10-23T09:00:00Z" }],
};
const later = () => new Date(Date.now() + 25 * 60000).toISOString();
const RELEASE = { platform: "linux", architecture: "x86_64", version: "0.45.0", url: "https://omoba.ru/downloads/omoba-0.45.0-ru-linux-x64.tar.gz", sha256: "0".repeat(64), size_bytes: "1000", published_at: "2026-10-24T00:00:00Z", instructions: "", test_status: "Открытая бета" };
const api = createServer(async (req, res) => {
  let raw = "";
  for await (const chunk of req) raw += chunk;
  const path = new URL(req.url, "http://127.0.0.1").pathname;
  const body = raw ? JSON.parse(raw) : null;
  calls.push({ method: req.method, path, body, auth: req.headers.authorization ?? null });
  const send = (status, value) => { res.writeHead(status, { "Content-Type": "application/json", ...(responseRegion ? { "X-Omoba-Account-Region": responseRegion } : {}) }); res.end(JSON.stringify(value)); };
  const authed = req.headers.authorization === "Bearer " + SESSION;
  const ip = req.headers['x-real-ip'];
  if (req.method === "GET" && path === "/v1/auth/methods" && market === "global") {
    return send(200, { account_region: market, registration_version: apiEdition, methods: staleGoogleOffer || ip === INTERNATIONAL_IP ? ['google', 'email'] : [] });
  }
  if (req.method === "GET" && path === "/v1/auth/region" && market === "global") {
    discoveries.push({ ip, cookie: req.headers.cookie, authorization: req.headers.authorization });
    return send(200, { region: ip === RU_IP ? 'ru' : ip === INTERNATIONAL_IP ? 'global' : null });
  }
  if (req.method === "POST" && path === "/v1/auth/social/google" && market === "global") {
    if (ip !== INTERNATIONAL_IP || !apiEdition || req.headers["x-omoba-terms"] !== apiEdition
        || !/^[a-f0-9]{64}$/.test(body?.code_verifier)) return send(403, { code: "unavailable" });
    if (body.code === "device" && body.register === false) return send(200, { state: "unlinked", social_ticket: TICKET });
    if (body.code === "linked" && body.register === true) return send(200, { state: "signed_in", session_token: SESSION });
    return send(400, { code: "invalid_request" });
  }
  if (req.method === "POST" && path === "/v1/auth/social/vk") {
    if (body.code === "linked") return send(200, { state: "signed_in", session_token: SESSION, profile: { profile_id: account.profile.profile_id, nickname: account.profile.nickname } });
    if (body.code === "new") return send(200, { state: "unlinked", social_ticket: TICKET, display_name: "Иван П.", expires_at: later() });
    return send(503, { code: "provider_unavailable" });
  }
  if (req.method === "POST" && path === "/v1/auth/social/ticket")
    return body?.social_ticket === TICKET ? send(200, { display_name: "Иван П.", expires_at: later() }) : send(404, { code: "not_found" });
  if (req.method === "POST" && path === "/v1/auth/social/enrollment")
    return body?.social_ticket === TICKET && body.code === CODE
      ? send(200, { enrollment_id: "b".repeat(64), public_key: KEY, label: "Desktop", expires_at: later() }) : send(404, { code: "not_found" });
  if (req.method === "POST" && path === "/v1/auth/social/attach")
    return market === 'ru' && body?.social_ticket === TICKET && body.code === CODE
      ? send(200, { status: "social_pending", label: "Desktop", expires_at: later() }) : send(404, { code: "not_found" });
  if (req.method === "POST" && path === "/v1/auth/pairings/complete") return send(200, { session_token: SESSION });
  if (req.method === "GET" && path === "/v1/me") {
    const current = market === "global" && ip === RU_IP ? { ...account, social: [{ ...account.social[0], provider: 'email', method: 'email' }] } : account;
    return authed ? send(200, current) : send(401, { code: "unauthorized" });
  }
  if (req.method === "POST" && path === "/v1/me/devices/lookup")
    return !authed ? send(401, { code: "unauthorized" }) : body?.code === CODE
      ? send(200, { enrollment_id: "b".repeat(64), public_key: KEY, label: "Desktop", expires_at: later(), nickname: account.profile.nickname, profile_id: account.profile.profile_id })
      : send(404, { code: "not_found" });
  if (req.method === "POST" && path === "/v1/me/devices/approve") return authed ? send(200, { status: "approved" }) : send(401, { code: "unauthorized" });
  if (req.method === "GET" && path === "/v1/releases") return send(200, { releases: [RELEASE] });
  if (req.method === "GET" && path === "/v1/me/matches") return send(200, { matches: [], next_cursor: null, data_as_of: new Date().toISOString() });
  if (req.method === "GET" && path === "/v1/me/sessions") return send(200, { sessions: [] });
  if (req.method === "POST" && path === "/v1/auth/logout") return authed ? send(200, { status: "logged_out" }) : send(401, { code: "unauthorized" });
  send(404, { code: "not_found" });
});
await new Promise((resolve) => api.listen(0, "127.0.0.1", resolve));
const apiOrigin = "http://127.0.0.1:" + api.address().port;
const clean = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("OMOBA_") && !key.startsWith("VERCEL")));
let nextPort = 40900 + Math.floor(Math.random() * 200);

async function run(name, env, body) {
  const port = nextPort++, origin = "http://127.0.0.1:" + port;
  const server = spawn(process.execPath, ["scripts/start.mjs"], {
    env: { ...clean, OMOBA_ALLOW_INSECURE_LOCAL: "1", OMOBA_PORTAL_ORIGIN: origin, OMOBA_ACCOUNT_API_URL: apiOrigin, OMOBA_ACCOUNT_MODE: "enabled", ...env, PORT: String(port) },
    stdio: ["ignore", "pipe", "pipe"], detached: true,
  });
  let log = "";
  server.stdout.on("data", (chunk) => (log += chunk));
  server.stderr.on("data", (chunk) => (log += chunk));
  try {
    let first;
    for (let attempt = 0; attempt < 80 && !first; attempt++) {
      if (server.exitCode !== null) break;
      try { first = await fetch(origin + "/workshop", { signal: AbortSignal.timeout(4000) }); } catch { await new Promise((resolve) => setTimeout(resolve, 250)); }
    }
    await body({ origin, first, log: () => log });
    console.log("ok -", name);
  } catch (error) {
    console.error("not ok -", name, "\n" + log);
    throw error;
  } finally {
    const exited = new Promise((resolve) => (server.exitCode !== null || server.signalCode !== null ? resolve() : server.once("exit", resolve)));
    try { process.kill(-server.pid, "SIGTERM"); } catch {}
    const timer = setTimeout(() => { try { process.kill(-server.pid, "SIGKILL"); } catch {} }, 3000);
    await exited;
    clearTimeout(timer);
  }
}

let acceptedTerms = {};
const cookieHeader = (cookies) => Object.entries({ ...acceptedTerms, ...cookies }).map(([k, v]) => k + "=" + v).join("; ");
async function get(origin, path, cookies = {}) {
  return fetch(origin + path, { redirect: "manual", headers: { Cookie: cookieHeader(cookies), "Accept-Language": "ru-RU" } });
}
/** name -> {value, attributes} for every Set-Cookie of a response. */
function setCookies(response) {
  return Object.fromEntries(response.headers.getSetCookie().map((line) => {
    const [pair, ...attributes] = line.split("; ");
    const at = pair.indexOf("=");
    return [pair.slice(0, at), { value: pair.slice(at + 1), attributes }];
  }));
}
async function csrf(origin) {
  const response = await get(origin, "/api/csrf");
  return { token: (await response.json()).token, cookie: setCookies(response)["omoba-csrf"].value };
}
async function post(origin, path, json, cookies = {}) {
  const { token, cookie } = await csrf(origin);
  return fetch(origin + path, {
    method: "POST", redirect: "manual",
    headers: { Origin: origin, "X-CSRF-Token": token, "Content-Type": "application/json", Cookie: cookieHeader({ ...cookies, "omoba-csrf": cookie }) },
    body: JSON.stringify(json),
  });
}
async function refused(response, log, pattern) {
  assert.ok(response, "server never answered");
  assert.equal(response.status, 500);
  for (let i = 0; i < 20 && !pattern.test(log()); i++) await new Promise((resolve) => setTimeout(resolve, 100));
  assert.match(log(), pattern);
}

await run("the portal rejects account data and session tokens without its own region marker",
  market === "ru" ? { OMOBA_MARKET: "ru", OMOBA_VKID_CLIENT_ID: "12345" } : {}, async ({ origin }) => {
    const auth = { "omoba-session": SESSION };
    const accepted = await get(origin, "/api/me", auth);
    assert.equal(accepted.status, 200);
    assert.equal((await accepted.json()).profile.nickname, account.profile.nickname);
    assert.ok((await (await get(origin, "/me", auth)).text()).includes(account.profile.nickname));
    try {
      for (const region of [market === "ru" ? "global" : "ru", null]) {
        responseRegion = region;
        const mismatch = await get(origin, "/api/me", auth);
        assert.equal(mismatch.status, 502);
        assert.deepEqual(await mismatch.json(), { code: "account_region_mismatch" });
        assert.ok(!(await (await get(origin, "/me", auth)).text()).includes(account.profile.nickname));
        const social = await post(origin, "/api/auth/social/ticket", {}, { "omoba-social": TICKET });
        assert.equal(social.status, 502);
        const pairing = await post(origin, "/api/auth/pairings/complete", {}, { "omoba-pair": SESSION + "." + TICKET });
        assert.equal(pairing.status, 502);
        assert.ok(!setCookies(pairing)["omoba-session"]);
      }
    } finally {
      responseRegion = market;
    }
  });

if (market === "ru") {
  const RU = { OMOBA_MARKET: "ru", OMOBA_VKID_CLIENT_ID: "12345" };
  await run("a ru build hides every Ekza surface and Solana or Apple checkout, and serves the Hero pages", RU, async ({ origin }) => {
    for (const page of ["/market", "/sponsor", "/creators", "/market/x"])
      assert.equal((await get(origin, page)).status, 404, page);
    // Hero tiers through YooKassa (LR-67): the pages exist, with prices for guests.
    for (const page of ["/supporter", "/supporters"]) assert.equal((await get(origin, page)).status, 200, page);
    assert.match(await (await get(origin, "/supporter")).text(), /data-hero-tiers/);
    const before = calls.length;
    for (const path of ["/api/ekza/csrf", "/api/ekza/library", "/api/sponsor/csrf", "/api/me/ekza-library", "/api/me/supporter/solana/orders", "/api/me/supporter/apple/prepare"]) {
      const response = await get(origin, path);
      assert.equal(response.status, 404, path);
      assert.deepEqual(await response.json(), { code: "not_found" }, path);
    }
    assert.equal(calls.length, before, "a disabled feature or provider reached the Account API");
    const workshop = await (await get(origin, "/workshop")).text();
    for (const link of ['href="/market"', 'href="/creators"', 'href="/sponsor"', "studio.ekza.io", "hub.ekza.io", "Ekza"])
      assert.ok(!workshop.includes(link), "workshop contains " + link);
    const login = await (await get(origin, "/login")).text();
    assert.match(login, /data-registration-terms/);
    assert.doesNotMatch(login, /data-vk-method/);
    assert.match(login, /data-pairing/);
    assert.match(login, /<html lang="ru"/);

    for (const link of ['href="/market"', 'href="/creators"']) assert.ok(!login.includes(link), "nav contains " + link);
    for (const link of ['href="/supporter"', 'href="/supporters"', 'href="/offer"']) assert.ok(login.includes(link), "nav or footer lacks " + link);
  });

  await run("VK ID start, callback, ticket and /connect through the BFF", RU, async ({ origin }) => {
    assert.equal((await get(origin, "/api/auth/vk/start?method=vkid")).status, 428);
    assert.equal((await post(origin, "/api/auth/terms", { edition: "ru.0", accepted: true })).status, 428);
    const agreement = await post(origin, "/api/auth/terms", { edition: "ru.1", accepted: true });
    assert.equal(agreement.status, 200);
    acceptedTerms = { "omoba-terms": setCookies(agreement)["omoba-terms"].value };
    const start = await get(origin, "/api/auth/vk/start?method=ok_ru&returnTo=" + encodeURIComponent("/connect?code=" + CODE));
    assert.equal(start.status, 302);
    const authorize = new URL(start.headers.get("location"));
    assert.equal(authorize.origin + authorize.pathname, "https://id.vk.ru/authorize");
    const params = Object.fromEntries(authorize.searchParams);
    assert.equal(params.client_id, "12345");
    assert.equal(params.redirect_uri, origin + "/api/auth/vk/callback");
    assert.equal(params.provider, "ok_ru");
    assert.equal(params.code_challenge_method, "s256");
    assert.equal(params.prompt, "login");
    assert.equal(params.scope, "vkid.personal_info");
    assert.equal(params.response_type, "code");
    assert.match(start.headers.get("cache-control"), /no-store/);
    const attempt = setCookies(start)["omoba-vk"];
    for (const attribute of ["Path=/", "Max-Age=600", "HttpOnly", "SameSite=lax"]) assert.ok(attempt.attributes.includes(attribute), attribute);
    const [state, verifier] = attempt.value.split(".");
    assert.equal(state, params.state);
    assert.ok(!start.headers.get("location").includes(verifier));
    assert.equal((await get(origin, "/api/auth/vk/start?method=google")).status, 400);

    // A foreign state never reaches the Account API.
    let before = calls.length;
    const foreign = await get(origin, "/api/auth/vk/callback?code=linked&device_id=d1&state=" + "0".repeat(64), { "omoba-vk": attempt.value });
    assert.equal(foreign.status, 302);
    assert.equal(new URL(foreign.headers.get("location")).pathname + new URL(foreign.headers.get("location")).search, "/login?signin=failed&returnTo=%2Fconnect%3Fcode%3DABCD2345");
    assert.ok(setCookies(foreign)["omoba-vk"].attributes.includes("Max-Age=0"));
    assert.equal(calls.length, before);

    const signedIn = await get(origin, "/api/auth/vk/callback?code=linked&device_id=d1&type=code_v2&state=" + state, { "omoba-vk": attempt.value });
    assert.equal(signedIn.status, 302);
    assert.equal(signedIn.headers.get("location"), origin + "/connect?code=" + CODE);
    const exchange = calls.at(-1);
    assert.deepEqual({ method: exchange.method, path: exchange.path, auth: exchange.auth }, { method: "POST", path: "/v1/auth/social/vk", auth: null });
    assert.deepEqual(exchange.body, { method: "ok_ru", code: "linked", code_verifier: verifier, device_id: "d1", redirect_uri: origin + "/api/auth/vk/callback", state });
    const session = setCookies(signedIn)["omoba-session"];
    assert.equal(session.value, SESSION);
    for (const attribute of ["Path=/", "Max-Age=604800", "HttpOnly", "SameSite=lax"]) assert.ok(session.attributes.includes(attribute), attribute);
    assert.ok(setCookies(signedIn)["omoba-vk"].attributes.includes("Max-Age=0"));

    // Unlinked VK ID: a ticket cookie, the registration view and attach with the injected ticket.
    const again = await get(origin, "/api/auth/vk/start?method=vkid");
    const second = setCookies(again)["omoba-vk"].value;
    const unlinked = await get(origin, "/api/auth/vk/callback?code=new&device_id=d2&state=" + second.split(".")[0], { "omoba-vk": second });
    assert.equal(unlinked.headers.get("location"), origin + "/me");
    const ticket = setCookies(unlinked)["omoba-social"];
    assert.equal(ticket.value, TICKET);
    assert.ok(ticket.attributes.includes("HttpOnly"));
    const registration = await (await get(origin, "/me", { "omoba-social": TICKET })).text();
    assert.match(registration, /data-registration/);
    assert.match(registration, /Иван П\./);
    assert.ok(!registration.includes(TICKET), "the ticket reached the page");
    const lookup = await post(origin, "/api/auth/social/enrollment", { code: CODE }, { "omoba-social": TICKET });
    assert.equal(lookup.status, 200);
    assert.equal((await lookup.json()).public_key, KEY);
    assert.deepEqual(calls.at(-1).body, { code: CODE, social_ticket: TICKET });
    for (const name of ["omoba-session", "omoba-pair", "omoba-csrf"]) assert.ok(setCookies(unlinked)[name].attributes.includes("Max-Age=0"));
    const attach = await post(origin, "/api/auth/social/attach", { code: CODE }, { "omoba-social": TICKET });
    assert.equal(attach.status, 200);
    assert.equal((await attach.json()).status, "social_pending");
    assert.deepEqual(calls.at(-1).body, { code: CODE, social_ticket: TICKET });
    before = calls.length;
    const forged = await post(origin, "/api/auth/social/attach", { code: CODE, social_ticket: "d".repeat(64) }, { "omoba-social": TICKET });
    assert.equal(forged.status, 400);
    assert.equal(calls.length, before, "a browser-supplied ticket reached the Account API");

    // The provider's failure becomes a message on the login view.
    const failing = setCookies(await get(origin, "/api/auth/vk/start?method=mail_ru"))["omoba-vk"].value;
    const down = await get(origin, "/api/auth/vk/callback?code=busy&device_id=d3&state=" + failing.split(".")[0], { "omoba-vk": failing });
    assert.equal(down.headers.get("location"), origin + "/login?signin=provider_unavailable");
    assert.match(await (await get(origin, "/login?signin=provider_unavailable")).text(), /VK ID сейчас не отвечает/);

    // Sign-out also clears the ticket.
    acceptedTerms = {};
    const out = await post(origin, "/api/auth/logout", {}, { "omoba-social": TICKET });
    assert.ok(setCookies(out)["omoba-social"].attributes.includes("Max-Age=0"));
  });

  await run("browser: ru login and /connect device confirmation", RU, async ({ origin }) => {
    const dir = ".agent/market-profiles";
    await mkdir(dir, { recursive: true });
    const browser = await chromium.launch(browserOptions);
    try {
      const context = await browser.newContext({ locale: "ru-RU", viewport: { width: 1440, height: 1000 } });
      await disableProviderFrame(context);
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(origin + "/login");
      await page.locator("[data-registration-terms] input").check();
      await page.locator("[data-registration-terms] button").click();
      await page.locator("[data-vk-method]").first().waitFor();
      assert.equal(await page.locator("[data-vk-method]").count(), 3);
      assert.equal(await page.locator('nav a[href="/market"], nav a[href="/creators"]').count(), 0);
      assert.equal(await page.locator('aside nav a[href="/supporter"]').count(), 1);
      await page.screenshot({ path: dir + "/ru-login.png", fullPage: true });
      // Signed in (as after "signed_in"): the game's code is looked up and approved.
      await context.addCookies([{ name: "omoba-session", value: SESSION, url: origin, httpOnly: true }]);
      await page.goto(origin + "/connect?code=" + CODE);
      await page.locator("[data-connect-review]").waitFor();
      const review = await page.locator("[data-connect-review]").innerText();
      assert.match(review, /Войти как Иван#1234 на устройстве «Desktop»\?/);
      assert.match(review, /01234567…89abcdef/);
      await page.screenshot({ path: dir + "/ru-connect.png", fullPage: true });
      await page.getByRole("button", { name: "Подтвердить вход" }).click();
      await page.locator("[data-connect-done]").waitFor();
      assert.match(await page.locator("[data-connect-done]").innerText(), /Вернитесь в игру и подтвердите вход/);
      assert.deepEqual(calls.filter((c) => c.path === "/v1/me/devices/approve").at(-1).body, { enrollment_id: "b".repeat(64), public_key: KEY, profile_id: "a".repeat(64) });
      assert.deepEqual(errors, []);
    } finally {
      await browser.close();
    }
  });

  await run("ru legal pages, the sign-in notice and the footer links (LR-06)", RU, async ({ origin }) => {
    const before = calls.length;
    // The user agreement and the privacy policy are drafts; the offer is published as edition 1.
    for (const [name, title, version] of [["privacy", "Политика обработки персональных данных", "1"], ["terms", "Пользовательское соглашение", "1"], ["offer", "Публичная оферта", "1"]]) {
      const response = await get(origin, "/" + name);
      assert.equal(response.status, 200, name);
      const html = await response.text();
      assert.match(html, /<html lang="ru"/, name);
      const draft = version.endsWith("-draft");
      assert.match(html, new RegExp('data-legal-document="' + name + '" data-legal-version="' + version + '" data-legal-status="' + (draft ? "draft" : "final") + '"'), name);
      assert.equal(/data-legal-draft/.test(html), draft, name + " draft banner");
      assert.equal(html.includes("Проект — требует проверки юристом."), draft, name + " draft banner text");
      if (draft) assert.match(html, /Редакция[\s\S]{0,40}0-draft[\s\S]{0,80}не вступила в силу/, name);
      else assert.match(html, /Редакция[\s\S]{0,40}>1<[\s\S]{0,80}действует с[\s\S]{0,20}5 ноября 2026/, name);
      assert.ok(html.includes("<title>" + title), name + " title");
      assert.match(html, /<footer class="legal-page-footer">[\s\S]*data-legal-link="privacy"[\s\S]*data-legal-link="terms"/, name);
    }
    assert.equal(calls.length, before, "a legal page called the Account API");
    const login = await (await get(origin, "/login")).text();
    const notice = /<p class="legal-notice"[\s\S]*?<\/p>/.exec(login)?.[0] ?? "";
    assert.match(notice, /data-legal-version="1"/);
    assert.match(notice, /Ознакомьтесь с документами/);
    assert.deepEqual([...notice.matchAll(/href="([^"]+)"/g)].map((m) => m[1]), ["/terms", "/privacy"]);
    const footer = /<nav class="legal-links"[\s\S]*?<\/nav>/.exec(login)?.[0] ?? "";
    // RU sells Hero tiers (LR-67): the offer is linked; support and community wait for the owner (LR-21).
    assert.deepEqual([...footer.matchAll(/data-legal-link="(\w+)"/g)].map((m) => m[1]), ["privacy", "terms", "offer", "contacts", "delete", "support", "source"]);
    assert.match(footer, /href="https:\/\/github.com\/o-moba\/omoba-bevy"/);
    assert.match(await (await get(origin, "/connect?code=" + CODE)).text(), /<p class="legal-notice"/);
    assert.match(await (await get(origin, "/workshop")).text(), /data-legal-links/);
  });

  await run("browser: ru footer and notice links open the documents", RU, async ({ origin }) => {
    const browser = await chromium.launch(browserOptions);
    try {
      const context = await browser.newContext({ locale: "ru-RU", viewport: { width: 1440, height: 1000 } });
      await disableProviderFrame(context);
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(origin + "/login");
      await page.locator("footer [data-legal-link=privacy]").click();
      await page.waitForURL("**/privacy");
      await page.locator("[data-legal-document=privacy][data-legal-status=final]").waitFor();
      assert.equal(await page.locator("[data-legal-draft]").count(), 0, "a published policy has no draft banner");
      await page.locator("footer [data-legal-link=contacts]").click();
      await page.waitForURL("**/contacts");
      assert.equal(await page.locator("h1").innerText(), "Контакты и реквизиты");
      assert.equal(await page.locator("[data-contacts-email] a").getAttribute("href"), "mailto:wotori@list.ru");
      assert.match(await page.locator("[data-contacts]").innerText(), /ИНН: 501502113878[\s\S]*ОГРНИП: 326508100266477[\s\S]*wotori@list\.ru/);
      await page.locator("footer [data-legal-link=terms]").click();
      await page.waitForURL("**/terms");
      assert.equal(await page.locator("h1").innerText(), "Пользовательское соглашение");
      await page.locator("footer [data-legal-link=delete]").click();
      await page.waitForURL("**/delete");
      assert.equal(await page.locator("h1").innerText(), "Удаление аккаунта OMOBA");
      await page.locator("[data-deletion-page] [data-legal-link=privacy]").click();
      await page.waitForURL("**/privacy#requests");
      await page.goto(origin + "/login");
      await page.locator("[data-legal-notice] [data-legal-link=privacy]").click();
      await page.waitForURL("**/privacy");
      assert.equal(await page.locator("h1").innerText(), "Политика обработки персональных данных");
      // Each download links the source of its release (the public tag v<version>-ru).
      await page.goto(origin + "/download");
      await page.locator("[data-release-source]").waitFor();
      assert.equal(await page.locator("[data-release-source]").getAttribute("href"), "https://github.com/o-moba/omoba-bevy/tree/v0.45.0-ru");
      // Phones hide the portal footer; with legal links it stays visible.
      const phoneContext = await browser.newContext({ locale: "ru-RU", viewport: { width: 360, height: 800 } });
      await disableProviderFrame(phoneContext);
      const phone = await phoneContext.newPage();
      phone.on("pageerror", (error) => errors.push(error.message));
      await phone.goto(origin + "/login");
      assert.ok(await phone.locator("footer [data-legal-links]").isVisible(), "legal links hidden on a phone");
      for (const path of ["/login", "/privacy", "/terms", "/offer", "/contacts", "/delete"]) {
        await phone.goto(origin + path);
        await phone.locator("footer [data-legal-links]").waitFor();
        assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth), path + " overflows on a phone");
      }
      assert.deepEqual(errors, []);
    } finally {
      await browser.close();
    }
  });

  await run("unknown paths are real 404s; shell pages and legal pages answer 200", RU, async ({ origin }) => {
    for (const path of ["/zzz", "/me/zzz", "/matches/a/b", "/download/ru", "/contacts/x"]) assert.equal((await get(origin, path)).status, 404, path);
    for (const path of ["/login", "/download", "/supporter", "/supporters", "/contacts", "/offer", "/privacy", "/terms", "/delete"]) assert.equal((await get(origin, path)).status, 200, path);
  });

  await run("a ru build refuses to serve as global", {}, async ({ first, log }) => {
    await refused(first, log, /OMOBA market mismatch, refusing to serve \(fail closed\): this build was made for ru/);
  });
} else {
  await run("a global build offers no VK ID and keeps its pages", { OMOBA_VKID_CLIENT_ID: "12345" }, async ({ origin }) => {
    for (const path of ["/api/auth/vk/start?method=vkid", "/api/auth/vk/callback?code=x&state=y&device_id=z"]) {
      const response = await get(origin, path);
      assert.equal(response.status, 404, path);
      assert.deepEqual(await response.json(), { code: "not_found" });
    }
    const before = calls.length;
    assert.equal((await post(origin, "/api/auth/social/attach", { code: CODE })).status, 404);
    assert.equal(calls.length, before);
    assert.equal((await post(origin, "/api/auth/social/attach", { code: CODE }, { "omoba-social": TICKET })).status, 428);
    assert.equal(calls.length, before, 'a ticket without an accepted edition never reaches the API');
    const login = await (await get(origin, "/login")).text();
    assert.ok(!/data-vk-method/.test(login));
    for (const link of ['href="/market"', 'href="/creators"', 'href="/supporter"', 'href="/supporters"']) assert.ok(login.includes(link), "nav lacks " + link);
    assert.equal((await get(origin, "/supporters")).status, 200);
    // Global keeps its Supporter page (sign-in for guests; Solana and Apple) and never offers YooKassa.
    const supporter = await get(origin, "/supporter");
    assert.equal(supporter.status, 200);
    assert.ok(!(await supporter.text()).includes("data-hero-tiers"), "the YooKassa page in a global build");
    const before2 = calls.length;
    assert.equal((await get(origin, "/api/me/supporter/yookassa/payments")).status, 404);
    assert.equal((await post(origin, "/api/me/supporter/yookassa/checkout", {})).status, 404);
    assert.equal(calls.length, before2, "a YooKassa route reached the Account API in a global build");
  });
  await run("global game privacy is readable without activating registration terms", {}, async ({ origin }) => {
    const privacy = await get(origin, "/privacy");
    assert.equal(privacy.status, 200);
    const notice = await privacy.text();
    assert.match(notice, /Game privacy policy/);
    assert.match(notice, /id="requests"/);
    assert.match(notice, /mailto:wotorimovako@gmail.com/);
    for (const path of ["/terms", "/offer", "/delete"]) assert.equal((await get(origin, path)).status, 404, path);
    for (const path of ["/login", "/workshop", "/connect?code=" + CODE, "/download"]) {
      const html = await (await get(origin, path)).text();
      for (const marker of ["data-legal-notice", "data-legal-links", "data-legal-link", "data-release-source"]) assert.ok(!html.includes(marker), path + " contains " + marker);
    }
  });
  await run('regional sign-in offers Russia without carrying a device code or changing an existing account',
    { OMOBA_TRUST_LOOPBACK_PROXY: '1', OMOBA_GOOGLE_CLIENT_ID: 'regional-test.apps.googleusercontent.com' }, async ({ origin }) => {
      const browser = await chromium.launch(browserOptions);
      try {
        const ru = await browser.newContext({ locale: 'ru-RU', extraHTTPHeaders: { 'X-Real-IP': RU_IP } });
        const page = await ru.newPage();
        await page.goto(origin + '/login?returnTo=' + encodeURIComponent('/connect?code=' + CODE));
        const recommendation = page.locator('[data-account-region-switch]').filter({ hasText: 'Ваше подключение определено как российское.' });
        const russianLogin = recommendation.getByRole('link', { name: 'Войти в российский аккаунт' });
        await russianLogin.waitFor();
        assert.equal(await russianLogin.getAttribute('href'), 'https://omoba.ru/login');
        assert.equal(await russianLogin.getAttribute('referrerpolicy'), 'no-referrer');
        assert.equal(await page.locator('[data-regional-sign-in]').count(), 0);
        await page.goto(origin + '/connect?code=' + CODE + '&method=email');
        await page.locator('[data-russian-device-sign-in]').waitFor();
        assert.equal(await page.locator('[data-account-region-switch]').count(), 0, 'a pending device must stay on its own portal');
        assert.ok(page.url().startsWith(origin + '/connect?code=' + CODE));

        await ru.addCookies([{ name: 'omoba-session', value: SESSION, url: origin }]);
        await page.goto(origin + '/me');
        await page.locator('[data-game-next-step]').getByText(/сайте omoba.io/).waitFor();
        assert.equal(new URL(page.url()).origin, origin, 'geolocation does not move a signed-in account');
        assert.ok(discoveries.length >= 2);
        assert.ok(discoveries.every(request => request.ip === RU_IP && !request.cookie && !request.authorization), 'GeoIP receives no browser credentials');

        const world = await browser.newContext({ locale: 'en-US', extraHTTPHeaders: { 'X-Real-IP': INTERNATIONAL_IP } });
        const unlocked = await world.newPage();
        await unlocked.goto(origin + '/login');
        await unlocked.getByText('Registration is temporarily unavailable.').waitFor();
        assert.equal(await unlocked.locator('[data-regional-sign-in]').count(), 0, 'missing international terms must block registration');
        assert.equal(await unlocked.getByText('Your network is in Russia.').count(), 0);
      } finally {
        await browser.close();
      }
    });
  // Supply an ephemeral edition to this local server only. Never change
  // the source legal directory or follow the redirect to Google.
  await run("Global edition 2 takes precedence over the guest notice without enabling Google", {
    OMOBA_GLOBAL_LEGAL_VERSION: "2",
  }, async ({ origin }) => {
    for (const [path, title] of [["privacy", "OMOBA Global Privacy Policy"], ["terms", "OMOBA Global Terms of Use"],
      ["delete", "Delete your OMOBA account"]]) {
      const response = await fetch(origin + "/" + path, { headers: { "Accept-Language": "en" } });
      assert.equal(response.status, 200);
      const html = await response.text();
      assert.ok(html.includes(title), path);
      assert.ok(html.includes("mailto:wotorimovako@gmail.com"), path);
      assert.ok(html.includes("30 days"), path);
      assert.ok(!html.includes("Game privacy policy"), path);
    }
    assert.deepEqual((await (await get(origin, "/api/auth/methods")).json()).methods, []);
  });
  const edition = "test-" + randomBytes(8).toString("hex");
  const directory = ".next/standalone/legal/global/" + edition;
  await mkdir(".next/standalone/legal/global", { recursive: true });
  await mkdir(directory);
  try {
    for (const name of ["terms", "privacy"]) {
      await writeFile(directory + "/" + name + ".md", [
        "---", "title: Local fixture", "version: " + edition, "status: final", "effective: 2020-01-01",
        "---", "## Test {#requests}", "Local browser test only.", "",
      ].join("\n"));
    }
    await run("game Google link requires agreement and keeps the device code through OAuth start", {
      OMOBA_TRUST_LOOPBACK_PROXY: "1", OMOBA_GLOBAL_LEGAL_VERSION: edition,
      OMOBA_GOOGLE_CLIENT_ID: "regional-test.apps.googleusercontent.com",
    }, async ({ origin }) => {
      const browser = await chromium.launch(browserOptions);
      try {
        const context = await browser.newContext({ locale: "en-US", extraHTTPHeaders: { "X-Real-IP": INTERNATIONAL_IP } });
        const page = await context.newPage();
        const before = calls.length;
        await page.goto(origin + "/delete");
        assert.match(await page.locator("[data-deletion-review]").innerText(), /within 30 days/);
        assert.equal(await page.locator("[data-deletion-contact]").getAttribute("href"), "mailto:wotorimovako@gmail.com");
        assert.match(await page.locator("[data-deletion-safety]").innerText(), /recovery code/);
        assert.equal(await page.locator("[data-deletion-deadline], [data-deletion-key-refused]").count(), 0);
        assert.ok(!(await page.locator("body").innerText()).includes("wotori@list.ru"));
        await page.locator("[data-deletion-page] [data-legal-link=privacy]").click();
        await page.waitForURL("**/privacy#requests");
        await page.locator("h2#requests").waitFor();
        assert.equal(calls.length, before, "reading deletion instructions must not contact the Account API");
        const target = "/connect?code=" + CODE;
        const start = "/api/auth/google/start?returnTo=" + encodeURIComponent(target);
        assert.equal((await context.request.get(origin + start, { maxRedirects: 0 })).status(), 428);
        for (const stale of [null, "old"]) {
          apiEdition = stale;
          const offered = await context.request.get(origin + "/api/auth/methods");
          assert.deepEqual((await offered.json()).methods, [], "no sign-in on an edition mismatch");
        }
        apiEdition = edition;
        await page.goto(origin + target + "&method=google");
        const form = page.locator("[data-registration-terms]");
        await form.waitFor();
        assert.equal(await page.locator("footer [data-legal-link=delete]").getAttribute("href"), "/delete");
        assert.match(await form.innerText(), /12\+/);
        assert.match(await form.locator("[data-registration-beta]").innerText(), /voluntary/);
        assert.equal(await form.locator('a[href^="mailto:"]').getAttribute("href"), "mailto:wotorimovako@gmail.com");
        assert.match(await form.locator("[data-registration-region-help]").innerText(), /country of residence/);
        assert.equal(await page.locator("[data-regional-sign-in]").count(), 0);
        await form.locator("input").check();
        await form.locator("button").click();
        const link = page.getByRole("link", { name: "Continue with Google" });
        assert.equal(await link.getAttribute("href"), start);
        const redirect = await context.request.get(origin + start, { maxRedirects: 0 });
        assert.equal(redirect.status(), 302);
        const google = new URL(redirect.headers().location);
        assert.equal(google.origin, "https://accounts.google.com");
        assert.ok(!google.href.includes(CODE), "device code must stay on the portal");
        const attempt = (await context.cookies()).find(c => c.name === "omoba-sign-in-google");
        assert.ok(attempt?.httpOnly);
        assert.equal(JSON.parse(Buffer.from(attempt.value, "base64url")).returnTo, target);
        // Simulate a stale provider list after the browser switches networks.
        staleGoogleOffer = true;
        try {
          const headers = { "X-Real-IP": RU_IP };
          const offered = await context.request.get(origin + "/api/auth/methods", { headers });
          assert.deepEqual((await offered.json()).methods, ["email"]);
          assert.equal((await context.request.get(origin + start, { headers, maxRedirects: 0 })).status(), 404);
          const previous = calls.length;
          const callback = new URL("/api/auth/google/callback", origin);
          callback.searchParams.set("state", google.searchParams.get("state"));
          callback.searchParams.set("code", "test-only");
          const result = await context.request.get(callback.href, { headers, maxRedirects: 0 });
          assert.equal(result.status(), 302);
          assert.match(result.headers().location, /regionalSignIn=failed/);
          assert.ok(calls.slice(previous).some(call => call.path === "/v1/auth/region"));
          assert.ok(!calls.slice(previous).some(call => call.method === "POST"));
          assert.ok(!(await context.cookies()).some(c => c.name === attempt.name));
          await page.setExtraHTTPHeaders(headers);
          await page.goto(result.headers().location);
          await page.getByText("Sign-in did not complete. Try again.").waitFor();
          assert.doesNotMatch(await page.locator("body").innerText(), /Google/i);
          await page.setExtraHTTPHeaders({});
        } finally {
          staleGoogleOffer = false;
        }
        // Complete both paths against the local Account API, without contacting Google.
        for (const [destination, code, cookieName, expected] of [
          [target, "device", "omoba-social", TICKET],
          ["/me", "linked", "omoba-session", SESSION],
        ]) {
          const begin = await context.request.get(origin + "/api/auth/google/start?returnTo=" + encodeURIComponent(destination), { maxRedirects: 0 });
          assert.equal(begin.status(), 302);
          const authorize = new URL(begin.headers().location);
          assert.equal(authorize.searchParams.get("redirect_uri"), origin + "/api/auth/google/callback");
          const callback = new URL("/api/auth/google/callback", origin);
          callback.searchParams.set("state", authorize.searchParams.get("state"));
          callback.searchParams.set("code", code);
          const response = await context.request.get(callback.href, { maxRedirects: 0 });
          assert.equal(response.status(), 302);
          assert.equal(response.headers().location, origin + destination);
          const jar = await context.cookies();
          assert.ok(jar.some(c => c.name === cookieName && c.httpOnly && c.value === expected));
          assert.ok(!jar.some(c => c.name === attempt.name));
          const count = calls.length;
          const replay = await context.request.get(callback.href, { maxRedirects: 0 });
          assert.match(replay.headers().location, /regionalSignIn=failed/);
          assert.equal(calls.length, count, "a consumed attempt cannot exchange a second code");
        }
      } finally {
        await browser.close();
      }
    });
  } finally {
    apiEdition = null;
    await rm(directory, { recursive: true, force: true });
  }
  await run("the international portal refuses the Russian password endpoint", {}, async ({ origin }) => {
    const before = calls.length;
    const response = await post(origin, "/api/auth/email/password", { action: "sign_in", email: "fixture@example.test", password: "example test password" });
    assert.equal(response.status, 404);
    assert.equal(calls.length, before, "the password route contacted the international Account API");
  });
  await run("a global build refuses to serve as ru", { OMOBA_MARKET: "ru" }, async ({ first, log }) => {
    await refused(first, log, /OMOBA market mismatch, refusing to serve \(fail closed\): this build was made for global/);
  });
}
api.close();
console.log("market profiles e2e passed for a " + market + " build");
