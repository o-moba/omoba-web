import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { allowedPath } from "../src/lib/security.mjs";
import { faceError, frameAt } from "../src/lib/face.mjs";
const presets = JSON.parse(readFileSync(new URL("../src/lib/face-defaults.json",import.meta.url),"utf8"));

test("seven SDK templates play with exact, looping hold times",()=>{
  assert.equal(presets.length,7);
  for (const face of presets) {
    assert.equal(faceError(face),"");
    let ms = 0;
    for (const [i,f] of face.frames.entries()) {
      assert.equal(frameAt(face.frames,ms),i);
      ms += f.ms;
      assert.equal(frameAt(face.frames,ms-1),i);
    }
    assert.equal(frameAt(face.frames,ms),0);
  }
});
test("invalid brush, input fields and oversized frames are rejected",()=>{
  for(const change of [
    d=>d.status="approved",d=>d.frames[0].ms=0,d=>d.frames[0].strokes[0][1]=13,
    d=>d.frames[0].strokes[0][2]=[[0,128]],d=>d.frames[0].strokes[0][2]=Array(257).fill([0,1]),
    d=>d.frames=[d.frames[0],d.frames[0]],d=>d.name="../path",d=>d.frames[0].strokes=[]
  ]) {
    const doc=structuredClone(presets[0]);
    change(doc);
    assert.ok(faceError(doc));
  }
});
test("only owner submission routes are exposed in Ekza-enabled markets",()=>{
  for(const method of ["GET","POST","DELETE","PUT","PATCH"]) {
    const path="me/face-submissions";
    assert.equal(allowedPath(path,method,{ekza:true}),["GET","POST"].includes(method));
    assert.equal(allowedPath(path,method,{ekza:false}),false);
    assert.equal(allowedPath(path+"/approve",method,{ekza:true}),false);
  }
});
