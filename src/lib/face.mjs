// Editing hints mirror the SDK. The Account API revalidates the exact posted bytes.
export const byteLimit = 16384;
const tuple = (a, n, max) => Array.isArray(a) && a.length === n &&
  a.every(x => Number.isInteger(x) && x >= 0 && x <= max);
const fields = (v, keys) => v && typeof v === "object" &&
  Object.keys(v).sort().join(",") === keys;

export function faceError(doc) {
  if (!fields(doc, "background,frames,name,schema") ||
    doc.schema !== "ekza.face.v1" || !tuple(doc.background, 3, 255))
    return "Use an ekza.face.v1 document.";
  if (typeof doc.name !== "string" || doc.name.trim() !== doc.name ||
    !/^[A-Za-z0-9 _-]{1,32}$/.test(doc.name) || !/[A-Za-z0-9]/.test(doc.name))
    return "Use 1–32 letters A–Z, numbers, spaces, dashes or underscores.";
  if (!Array.isArray(doc.frames) || doc.frames.length < 2 || doc.frames.length > 16)
    return "Use 2–16 frames.";
  let ms = 0;
  for (const f of doc.frames) {
    if (!fields(f, "ms,strokes") || !Number.isInteger(f.ms) || f.ms < 100 || f.ms > 2000)
      return "Each frame must last 100–2000 ms.";
    ms += f.ms;
    if (!Array.isArray(f.strokes) || !f.strokes.length || f.strokes.length > 48)
      return "Draw 1–48 strokes in each frame.";
    let points = 0;
    for (const s of f.strokes) {
      if (!Array.isArray(s) || s.length !== 3 || !tuple(s[0], 3, 255) ||
        !Number.isInteger(s[1]) || s[1] < 1 || s[1] > 12 || !Array.isArray(s[2]) ||
        !s[2].length || !s[2].every(p => tuple(p, 2, 127))) return "Invalid brush or coordinates.";
      points += s[2].length;
    }
    if (points > 256) return "Use at most 256 points per frame.";
  }
  if (ms > 10000) return "Keep the loop within 10 seconds.";
  if (new Set(doc.frames.map(f => JSON.stringify(f.strokes))).size === 1)
    return "Change the drawing in at least one frame.";
  if (new TextEncoder().encode(JSON.stringify(doc)).length > byteLimit)
    return "Keep the file within 16 KB.";
  return "";
}

export function frameAt(frames, ms) {
  let t = ms % frames.reduce((sum, f) => sum + f.ms, 0);
  return frames.findIndex(f => (t -= f.ms) < 0);
}
