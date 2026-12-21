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
  if (url.pathname === api + "/library") {
    reads++;
    return reply({ schemaVersion: 1, nextOffset: null,
      items: !revoked && url.searchParams.get("requirement") === target ? [model] : [] });
  }
  if (url.pathname === "/v1/studio/assets/" + sha256 + "/rendition") {
    res.writeHead(200, { "Content-Type": "model/gltf-binary", "Access-Control-Allow-Origin": "*" });
    return res.end(glb);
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
  await page.goto(origin + "/creators/map");
  const choices = page.locator("#creator-map-object");
  assert.equal(await choices.locator("option").count(), 40);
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
  await page.locator(".creator-map-library-save").click();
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
  geometryId = "incompatible";
  await page.reload();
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
