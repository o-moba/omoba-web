// Run only with the disposable check_map_placement_http.py database and loopback servers.
// The Studio identity and storage fixtures are confined to this test environment.
import assert from "node:assert/strict";
import { chromium } from "@playwright/test";

const portal = "http://127.0.0.1:30883";
const hub = "http://127.0.0.1:30882";
const registry = "http://127.0.0.1:30881";
const target = "verdant.map.lantern-green";
const configuration = "/projects/omoba/map-visuals";
const proof = process.env.OMOBA_MAP_PROOF;
const shot = async (page, name, fullPage = false) => {
  if (proof)
    await page.screenshot({ path: proof + "/" + name + ".png", fullPage });
};
async function owner(path, body) {
  const response = await fetch(registry + "/v1/studio" + path, {
    redirect: "error",
    method: body ? "POST" : "GET",
    headers: {
      Authorization: "Bearer local-studio-owner-identity-token",
      "Content-Type": "application/json",
    },
    body: body && JSON.stringify(body),
  });
  assert.ok(response.ok, path + " " + response.status);
  return response.json();
}
const initial = await owner(configuration);
assert.equal(initial.bindings[0]?.name, "River Light");
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
const errors = [];
const options = {
  locale: "en-US",
  viewport: { width: 852, height: 393 },
  hasTouch: true,
};
async function open(url) {
  const page = await browser.newPage(options);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => {
    if (r.status() >= 500) errors.push([r.url(), r.status()]);
  });
  await page.goto(url);
  return page;
}
async function expectModel(page, expected) {
  await page.bringToFront();
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange"))
  );
  await page.waitForFunction(
    (n) => window.__omobaPractice?.omoba_map_instances(0) === n,
    expected,
    { timeout: 60000 }
  );
}
try {
  const page = await open(portal + "/creators/map");
  await page.locator(".creator-map-library-active").waitFor();
  const uploads = await page
    .locator(".creator-map-uploads")
    .getAttribute("href");
  assert.equal(new URL(uploads).origin, hub);
  await page.locator(".creator-map-tour").scrollIntoViewIfNeeded();
  await shot(page, "editor");
  await page.locator(".creator-map-tour").click();
  await page.locator("#loading").waitFor({ state: "hidden", timeout: 60000 });
  const profile = page.locator("#tour-profile");
  await profile.waitFor();
  await page.locator("#tour-in").click({ clickCount: 4 });
  await page.waitForTimeout(1200);
  assert.equal(await page.locator("#tour-author").textContent(), "@sculptor");
  await shot(page, "river");
  const [popup] = await Promise.all([
    page.waitForEvent("popup"),
    profile.click(),
  ]);
  assert.equal(new URL(popup.url()).origin, hub);
  await popup.getByText("@sculptor", { exact: true }).waitFor();
  await shot(popup, "artist", true);
  await popup.getByText("View model").click();
  await popup.getByText("River Light", { exact: true }).first().waitFor();
  await popup.close();

  await page.bringToFront();
  await page.locator("#tour-sites").selectOption("27");
  await page.waitForTimeout(1100);
  const position = () =>
    page.evaluate(() =>
      [0, 1].map(
        (axis) =>
          window.__omobaPractice.omoba_map_project(
            -78.83961,
            1,
            -48.43961,
            axis
          ) * (axis ? innerHeight : innerWidth)
      )
    );
  await page.touchscreen.tap(...(await position()));
  await page.waitForFunction(
    () => document.querySelector("#tour-sites").value === "0"
  );
  await page.waitForTimeout(500);
  const original = await position();
  await page.keyboard.down("d");
  await page.waitForTimeout(900);
  await page.keyboard.up("d");
  await page.waitForTimeout(500);
  assert.ok(Math.abs((await position())[0] - original[0]) > 5);
  await page.locator("#tour-focus").click();
  console.log("PASS actual 3D point selection, movement, Hub artist and asset");

  const practice = await open(portal + "/game/index.html?map=live");
  await expectModel(practice, 1);
  assert.equal(await practice.locator("#tour").count(), 0);
  const studio = await open("about:blank");
  await studio
    .context()
    .addCookies([
      {
        url: hub,
        name: "ekza_studio_session",
        value: "local-studio-creator-identity-token",
        httpOnly: true,
      },
    ]);
  await studio.goto(uploads);
  await studio.getByText("River Light", { exact: true }).first().waitFor();
  const remove = studio.waitForResponse(
    (r) =>
      r.request().method() === "DELETE" && r.url().includes("/submissions/")
  );
  await studio
    .getByRole("button", { name: "Withdraw", exact: true })
    .first()
    .click();
  assert.ok((await remove).ok());
  const submit = studio
    .getByRole("button", { name: /Resubmit to omoba/i })
    .first();
  await submit.waitFor();
  assert.equal(
    await studio
      .locator("select")
      .evaluateAll((nodes, id) => nodes.some((n) => n.value === id), target),
    true
  );
  await submit.scrollIntoViewIfNeeded();
  await shot(studio, "submit");
  for (const p of [page, practice]) await expectModel(p, 0);
  await profile.waitFor({ state: "hidden" });
  await shot(page, "original");
  await studio.bringToFront();
  const posted = studio.waitForResponse(
    (r) => r.request().method() === "POST" && r.url().endsWith("/submissions")
  );
  await submit.click();
  const answer = await posted;
  assert.equal(answer.status(), 201);
  const pending = await answer.json();
  assert.equal(pending.requirementId, target);
  assert.equal(pending.status, "pending");
  await owner("/submissions/" + pending.submissionId + "/decision", {
    decision: "approve",
  });
  const reviewed = await owner(configuration);
  assert.equal(reviewed.bindings.length, 0);
  await owner(configuration + "/" + target, {
    expectedRevision: reviewed.revision,
    submissionId: pending.submissionId,
  });
  for (const p of [practice, page]) await expectModel(p, 1);
  await profile.waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "PASS two independent running clients, withdrawal, Hub resubmission, separate owner activation and live restoration"
  );
} finally {
  await browser.close();
}
