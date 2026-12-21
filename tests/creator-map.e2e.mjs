// Run against the production portal build with an isolated, read-only Registry fixture.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { createServer } from "node:http";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "@playwright/test";

const map = JSON.parse(await readFile("src/lib/verdant-creator-map.json", "utf8"));
const files = "public/asset-catalog/files/";
const glb = await readFile(process.env.OMOBA_MAP_TEST_MODEL ||
  files + (await readdir(files)).find(name => name.endsWith(".glb")));
const sha256 = createHash("sha256").update(glb).digest("hex");
const target = map.targets[0].requirementId;
const model = { name: "Lantern fixture", license: "Test only", credit: "Fixture",
  sha256, sizeBytes: glb.length, active: true };
const artist = "909f4849-de88-4bf7-8b03-123456789012";
let corrupt = false;
let revoked = false;
let geometryId = map.geometryId;
let reads = 0;
const api = "/v1/projects/omoba/map-visuals";
const registry = createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  const reply = data => {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(data));
  };
  if (url.pathname === api) return reply({ schemaVersion: 1, revision: 4, geometryId,
    baseProfile: "verdant_default", bindings: revoked ? [] : [{ ...model, requirementId: target }] });
  if (url.pathname === api + "/credits") return reply({ schemaVersion: 1,
    items: [{ requirementId: target, assetId: artist, sha256, author: "river", description: "A <light> in the garden" }] });
  if (url.pathname === api + "/library") {
    reads++;
    return reply({ schemaVersion: 1, nextOffset: null,
      items: !revoked && url.searchParams.get("requirement") === target ? [model] : [] });
  }
  if (url.pathname === "/v1/studio/assets/" + sha256 + "/rendition") {
    res.writeHead(200, { "Content-Type": "model/gltf-binary", "Access-Control-Allow-Origin": "*" });
    return res.end(corrupt ? Buffer.alloc(glb.length) : glb);
  }
  res.writeHead(404).end();
});
await new Promise(resolve => registry.listen(0, "127.0.0.1", resolve));
const registryOrigin = "http://127.0.0.1:" + registry.address().port;
const port = process.env.OMOBA_MAP_TEST_PORT || "30439";
const origin = "http://127.0.0.1:" + port;
const server = spawn(process.execPath, ["scripts/start.mjs"], { stdio: "inherit",
  env: { ...process.env, OMOBA_MARKET: "global", OMOBA_FEATURE_EKZA: "on",
    PORT: port, OMOBA_PORTAL_ORIGIN: origin, OMOBA_ACCOUNT_MODE: "disabled",
    OMOBA_ALLOW_INSECURE_LOCAL: "1", OMOBA_REGISTRY_URL: registryOrigin, OMOBA_STUDIO_URL: registryOrigin } });
let browser;
try {
  const invalid = origin + "/api/creator-map/library?requirement=unknown";
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) throw Error("Portal exited before the test");
    if (await fetch(invalid).catch(() => null)) break;
    await delay(200);
  }
  assert.equal((await fetch(invalid)).status, 404);
  assert.equal(reads, 0);
  browser = await chromium.launch({ channel: "chrome", args: ["--enable-unsafe-swiftshader"] });
  const page = await browser.newPage({ locale: "en-US", viewport: { width: 852, height: 393 }, hasTouch: true });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", msg => { if (["error","warning"].includes(msg.type())) console.log(msg.text().slice(0,300)); });
  page.on("pageerror", e => console.error(e.message));
  await page.goto(origin + "/creators/map");
  const choices = page.locator("#creator-map-object");
  assert.equal(await choices.locator("option").count(), 41);
  const brief = page.locator(".creator-map-submit");
  const requirement = async () => new URL(await brief.getAttribute("href")).searchParams.get("requirement");
  assert.equal(await requirement(), target);
  await page.locator(".creator-map-library-active").waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  if (process.env.OMOBA_MAP_SCREEN) await page.screenshot({ path: process.env.OMOBA_MAP_SCREEN, fullPage: true });
  await page.locator(".creator-map-library-preview").click();
  await page.locator("dialog canvas").waitFor();
  await page.locator("dialog .market-model-fallback").waitFor({ state: "hidden" });
  await page.keyboard.press("Escape");
  if (process.env.OMOBA_MAP_EDITOR) {
    // Use the packaged game and the validated Calyx reference, never a mocked renderer.
    assert.ok(process.env.OMOBA_MAP_TEST_MODEL);
    const stored = () => page.evaluate(() => localStorage.getItem("omoba:creator-map:draft:v1"));
    const button = name => page.getByRole("button", { name, exact: true });
    await button("Try in game").click();
    const iframe = page.locator(".map-game-preview iframe");
    const game = await (await iframe.elementHandle()).contentFrame();
    const count = (slot, total) => game.waitForFunction(([slot, total]) =>
      window.__omobaPractice?.omoba_map_instances(slot) === total, [slot, total]);
    await game.waitForSelector("#loading[hidden]", { state: "attached", timeout: 60000 });
    await count(64, 1);
    assert.equal(await stored(), null);
    await button("Shared map").click();
    await count(64, 0);
    await count(0, 1);
    await button("Try on").click();
    await count(64, 1);
    await button("Cancel").click();
    await count(64, 0);
    assert.equal(await stored(), null);
    await page.locator(".map-view-bar select").selectOption("tree");
    await button("Jade canopy tree").click();
    await count(64, map.groups[0].placements.length);
    const scope = page.locator("#forest-scope");
    const box = await iframe.boundingBox();
    const [x, z] = map.groups[0].placements[0].position;
    const [u, v] = await game.evaluate(([x, z]) => [0, 1].map(axis =>
      window.__omobaPractice.omoba_map_project(x, 2, z, axis)), [x, z]);
    await page.touchscreen.tap(box.x + u * box.width, box.y + v * box.height);
    await page.waitForFunction(key => document.querySelector("#forest-scope").value === key,
      map.groups[0].placements[0].instanceKey);
    await button("River pine").click();
    await game.waitForFunction(() => document.querySelector("#tour-name").textContent === "River Pine");
    const totals = () => game.evaluate(() => [64, 65].map(i => window.__omobaPractice.omoba_map_instances(i)));
    assert.deepEqual((await totals()).sort((a,b) => a-b), [1, map.groups[0].placements.length - 1]);
    await button("Shared map").click();
    await count(64, 0);
    await count(65, 0);
    await button("Draft").click();
    await button("Use group setting").click();
    await scope.selectOption({ index: 0 });
    await button("Reset group").click();
    await count(64, 0);
    await page.locator(".map-view-bar select").selectOption("all");
    await choices.selectOption(target);
    await button("Map").click();
    assert.equal(JSON.parse(await stored()).selections.length, 0);
    console.log("PASS embedded game, unsaved try-on, comparison, picking and scoped reset");
  }
  await page.locator(".creator-map-library-save[aria-pressed]").click();
  await page.reload();
  await page.locator('.creator-map-library-save[aria-pressed="true"]').waitFor();
  await choices.selectOption(map.groups[0].requirementId);
  assert.equal(await requirement(), map.groups[0].requirementId);
  await page.getByText("Models appear here", { exact: false }).waitFor();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download draft" }).click();
  const draft = JSON.parse(await readFile(await (await download).path(), "utf8"));
  assert.deepEqual(draft, { schemaVersion: 1, geometryId, selections: [{ requirementId: target, sha256 }] });
  revoked = true;
  await page.reload();
  await page.getByText("The draft model is no longer available", { exact: false }).waitFor();
  await page.getByRole("button", { name: "Remove draft choice" }).click();
  await page.locator(".creator-map-draft").waitFor({ state: "detached" });
  const uploads = new URL(await page.locator(".creator-map-uploads").getAttribute("href"));
  assert.equal(uploads.searchParams.get("view"), "uploads");
  assert.equal(uploads.searchParams.get("requirement"), target);
  if (process.env.OMOBA_MAP_EXPLORER_SCREEN) {
    assert.ok(process.env.OMOBA_MAP_TEST_MODEL, "Use the Calyx reference for the compiled explorer");
    await page.locator(".creator-map-tour").click();
    await page.waitForSelector("#tour-sites");
    await page.waitForSelector("#loading[hidden]", { state: "attached", timeout: 60000 });
    assert.equal(await page.locator("#tour-sites option").count(), 41);
    const count = () => page.evaluate(() => window.__omobaPractice.omoba_map_instances(0));
    assert.equal(await count(), 0);
    revoked = false;
    const profile = page.locator("#tour-profile");
    await profile.waitFor({ timeout: 55000 });
    assert.equal(await count(), 1);
    assert.equal(await profile.getAttribute("href"), registryOrigin + "/authors/" + artist);
    assert.equal(await page.locator("#tour-description").textContent(), "A <light> in the garden");
    await page.screenshot({ path: process.env.OMOBA_MAP_EXPLORER_SCREEN });
    await page.locator("#tour-sites").selectOption("21");
    await page.locator("#tour-count").click();
    assert.match(await page.locator("#tour-count").textContent(), /^2 /);
    await page.locator("#tour-sites").selectOption("0");
    const refresh = () => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    revoked = true;
    await refresh();
    await profile.waitFor({state:"hidden"});
    await page.waitForFunction(() => window.__omobaPractice.omoba_map_instances(0) === 0);
    corrupt = true;
    revoked = false;
    const download = page.waitForResponse(r => r.url().endsWith("/rendition"));
    await refresh();
    await (await download).finished();
    await delay(1000);
    assert.equal(await count(), 0);
    assert.equal(await profile.getAttribute("href"), null);
    await page.locator("#tour-editor").click();
    await page.locator("#creator-map-object").waitFor();
    const scope = page.locator("#forest-scope");
    const pick = name => page.locator(".forest-options").getByRole("button",{name,exact:true}).click();
    await page.getByRole("button",{name:/^Trees/}).click();
    assert.equal(await choices.locator("option").count(),5);
    await scope.selectOption({index:1});
    await pick("Jade canopy tree");
    await scope.selectOption({index:2});
    await pick("River pine");
    await page.getByRole("button",{name:/^Butterflies/}).click();
    assert.equal(await scope.locator("option").count(),11);
    await scope.selectOption({index:1});
    await pick("Rose");
    assert.equal(await brief.count(),0);
    await page.reload();
    const file = page.waitForEvent("download");
    await page.getByRole("button",{name:"Download draft"}).click();
    const exported = JSON.parse(await readFile(await (await file).path(),"utf8"));
    assert.equal(exported.schemaVersion,2);
    assert.equal(exported.selections.length,3);
    assert.ok(exported.selections.some(e=>e.instanceKey === map.groups[0].placements[0].instanceKey &&
      e.preset===map.groups[1].requirementId));
    await page.getByRole("button",{name:/^Trees/}).click();
    await scope.selectOption({index:1});
    await page.locator(".forest-options").scrollIntoViewIfNeeded();
    await page.screenshot({path:process.env.OMOBA_MAP_EXPLORER_SCREEN+".choices.png"});
    await page.locator(".forest-preview").click();
    await page.waitForSelector("#loading[hidden]", {state:"attached",timeout:60000});
    await page.waitForFunction(()=>document.querySelector("#tour-name").textContent==="Jade Canopy Tree",null,{timeout:11000});
    await page.screenshot({path:process.env.OMOBA_MAP_EXPLORER_SCREEN+".tree.png"});
    await page.locator("#tour-count").click();
    assert.equal(await page.locator("#tour-name").textContent(),"River Pine");
    await page.locator("#tour-count").click();
    assert.equal(await page.locator("#tour-name").textContent(),"Spire Cypress");
    await page.locator("#tour-category").selectOption("butterfly");
    assert.equal(await page.locator("#tour-sites option").count(),1);
    assert.equal(await page.locator("#tour-sites").inputValue(),"40");
    await page.locator("#tour-in").click({clickCount:4});
    await delay(1000);
    await page.screenshot({path:process.env.OMOBA_MAP_EXPLORER_SCREEN+".wings.png"});
    await page.locator("#tour-editor").click();
    await page.waitForFunction(()=>document.querySelector("#forest-scope")?.value==="butterfly-1");
    await page.locator(".forest-reset").click();
    await choices.selectOption(target);
    console.log("PASS separate forest choices, export, private 3D preview and butterfly selection");
    console.log("PASS compiled tour, scheduled activation, credits, revocation and tampered bytes");
  }
  geometryId = "incompatible";
  await page.goto(origin + "/creators/map");
  await page.getByText("The model registry is currently unavailable.").waitFor();
  assert.equal(await brief.count(), 0);
  assert.equal(await page.locator(".creator-map-library").count(), 0);
  assert.deepEqual(errors, []);
  console.log("PASS creator map, GLB preview, group, draft, revocation and incompatible geometry");
} finally {
  await browser?.close();
  server.kill();
  registry.close();
}
