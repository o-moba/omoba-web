// Run against a local portal. This test makes no authenticated submissions.
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { faceError } from "../src/lib/face.mjs";

const browser = await chromium.launch({channel:"chrome",headless:true});
try {
  const page = await browser.newPage({viewport:{width:1360,height:940},locale:"en-US"});
  const errors = [];
  page.on("pageerror",e=>errors.push(e.message));
  await page.goto("http://127.0.0.1:3010/creators/faces");
  const button = name => page.getByRole("button",{name,exact:true});
  await button("Mint Shades").click();
  await button("Edit frame 2").click();
  const canvas = page.locator(".face-pad");
  const box = await canvas.boundingBox();
  await page.mouse.move(box.x+100,box.y+100);
  await page.mouse.down();
  await page.mouse.move(box.x+170,box.y+155,{steps:10});
  await page.mouse.up();
  await button("Duplicate").click();
  await page.getByLabel("Animation name").fill("Studio Loop");
  await button("▶ Play").click();
  await page.waitForTimeout(240);
  await button("Ⅱ Pause").click();
  const [file]=await Promise.all([page.waitForEvent("download"),button("Download JSON ↓").click()]);
  const data=await readFile(await file.path(),"utf8");
  assert.equal(faceError(JSON.parse(data)),"");
  const doc=JSON.parse(data);
  assert.equal(doc.frames.length,5);
  assert.equal(doc.frames[1].strokes.at(-1)[2].length,11);
  assert.equal(doc.name,"Studio Loop");
  if(process.env.FACE_OUTPUT)await file.saveAs(process.env.FACE_OUTPUT + "/studio.json");
  await page.locator("input[type=file]").setInputFiles({name:"studio.json",mimeType:"application/json",buffer:Buffer.from(data)});
  assert.equal(await button("Submit for review ↗").isDisabled(),true);
  await page.getByRole("checkbox").check();
  assert.equal(await button("Submit for review ↗").isEnabled(),true);
  await button("Ember Wink").click();
  await button("Edit frame 4").click();
  assert.equal(await button("Submit for review ↗").isDisabled(),true);
  if(process.env.FACE_OUTPUT)await page.screenshot({path:process.env.FACE_OUTPUT+"/studio.png",fullPage:true});
  assert.deepEqual(errors,[]);
  console.log("PASS: draw, duplicate, play, import, export, reset permission");
} finally {
  await browser.close();
}
