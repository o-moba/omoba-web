"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Brand } from "@/components/brand";
import { api, ApiFailure } from "@/lib/client-api";
import presets from "@/lib/face-defaults.json";
import { byteLimit, faceError, frameAt } from "@/lib/face.mjs";

type Point = [number, number];
type Stroke = [number[], number, Point[]];
type Frame = { ms: number; strokes: Stroke[] };
type Face = { name: string; schema: string; frames: Frame[]; background: number[] };
type Receipt = { id: string; name: string; status: string };
const defaults = presets as Face[];
const palette = ["#ffbc85", "#ff4777", "#ffe475", "#62ffba", "#72f1ff", "#c795ff", "#fff3d3"];
const path = "me/face-submissions";
const rgb = (color: number[]) => "rgb(" + color.join(",") + ")";

function Art({ frame, bg }: { frame: Frame; bg: number[] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current?.getContext("2d");
    if (!c) return;
    c.fillStyle = rgb(bg);
    c.fillRect(0, 0, 256, 256);
    c.save();
    c.scale(2, 2);
    c.lineJoin = c.lineCap = "round";
    c.shadowBlur = 11;
    for (const [color, r, points] of frame.strokes) {
      c.shadowColor = c.strokeStyle = c.fillStyle = rgb(color);
      c.lineWidth = r * 2;
      c.beginPath();
      if (points.length === 1) {
        c.arc(points[0][0] + .5, points[0][1] + .5, r, 0, Math.PI * 2);
        c.fill();
      } else {
        points.forEach(([x, y]) => c.lineTo(x + .5, y + .5));
        c.stroke();
      }
    }
    c.restore();
  }, [frame, bg]);
  return <canvas ref={ref} width={256} height={256} aria-hidden />;
}

export default function FaceStudio() {
  const [face, setFace] = useState(defaults[0]);
  const [index, setIndex] = useState(0);
  const [clock, setClock] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [color, setColor] = useState(palette[0]);
  const [radius, setRadius] = useState(3);
  const [rights, setRights] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [history, setHistory] = useState<Receipt[]>([]);
  const active = useRef<number | null>(null);
  const timer = useRef(0);
  const { frames, background } = face;
  const selected = playing ? frameAt(frames, clock) : index;
  const frame = frames[selected];
  const issue = faceError(face);
  const duration = frames.reduce((s, f) => s + f.ms, 0);

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) setPlaying(false);
    timer.current = performance.now();
    const handle = window.setInterval(() => setClock(performance.now() - timer.current), 50);
    return () => clearInterval(handle);
  }, []);

  function select(i: number) {
    active.current = null;
    setIndex(i);
    setPlaying(false);
  }
  function update(next: Face, i: number) {
    setNotice("");
    setRights(false);
    setFace(next);
    setIndex(i);
    setPlaying(false);
  }
  function load(next: Face) {
    active.current = null;
    update(next, 0);
    setClock(0);
    timer.current = performance.now();
    setPlaying(!matchMedia("(prefers-reduced-motion: reduce)").matches);
  }
  function edit(next: Frame) {
    update({ ...face, frames: frames.map((f, i) => i === selected ? next : f) }, selected);
  }
  function draw(event: React.PointerEvent<HTMLDivElement>, start: boolean) {
    const area = event.currentTarget;
    if (start) {
      if (active.current !== null || event.button !== 0 || frame.strokes.length >= 48) return;
      area.setPointerCapture(event.pointerId);
      active.current = event.pointerId;
    }
    if (event.pointerId !== active.current) return;
    const rect = area.getBoundingClientRect();
    const unit = (n: number) => Math.max(0, Math.min(127, Math.floor(n * 128)));
    const point: Point = [unit((event.clientX - rect.left) / rect.width), unit((event.clientY - rect.top) / rect.height)];
    const strokes = [...frame.strokes];
    if (strokes.reduce((sum, s) => sum + s[2].length, 0) >= 256) return;
    if (start) {
      strokes.push([color.slice(1).match(/../g)!.map(c => parseInt(c, 16)), radius, [point]]);
    } else {
      const last = strokes.pop();
      if (!last) return;
      const [x, y] = last[2].at(-1)!;
      if (Math.hypot(x - point[0], y - point[1]) < 2) return;
      strokes.push([last[0], last[1], [...last[2], point]]);
    }
    edit({ ...frame, strokes });
  }
  function download() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(face)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = face.name + ".face.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function importFile(file: File) {
    try {
      if (file.size > byteLimit) throw Error();
      const doc = JSON.parse(await file.text());
      const error = faceError(doc);
      if (error) return setNotice(error);
      load(doc);
    } catch {
      setNotice("Choose an Ekza animation JSON file up to 16 KB.");
    }
  }
  async function submit(send: boolean) {
    if (busy || (send && (issue || !rights))) return;
    setBusy(true);
    setNotice("");
    try {
      if (send) {
        const result = await api<Receipt>(path + "?permission=omoba-v1", "POST", face);
        setNotice(face.name + " · " + result.status + " · " + result.id.slice(0, 10));
        setRights(false);
      } else {
        const result = await api<{ submissions: Receipt[] }>(path);
        setHistory(result.submissions);
        setNotice(result.submissions.length ? "Your latest submissions" : "No submissions yet.");
      }
    } catch (e) {
      setNotice(e instanceof ApiFailure && e.status === 401 ? "Sign in to your player account, then retry."
        : e instanceof ApiFailure && e.status === 429 ? "Submission limit reached. Try again later."
        : "Could not reach the review queue. Download your work and try again later.");
    } finally { setBusy(false); }
  }
  return (
    <main className="face-lab">
      <header>
        <Link href="/creators"><Brand section="Creators" /></Link>
        <Link href="/creators">← Asset library</Link>
        <Link href="/me" target="_blank" rel="noopener" prefetch={false}>Player account ↗</Link>
      </header>
      <div className="face-title">
        <div><small>OMOBA &nbsp; / &nbsp; EKZA SDK</small><h1>Face Studio<span>.</span></h1></div>
        <p>Pick a face, draw on a frame and play the loop. Export it for your hero or send your design to the game team.</p>
      </div>
      <div className="face-presets" aria-label="Starter animations">
        {defaults.map(f => <button key={f.name} aria-pressed={f === face} onClick={() => load(f)}>
          <Art frame={f.frames[playing ? frameAt(f.frames, clock) : 0]} bg={f.background} />
          {f.name}
        </button>)}
      </div>
      <section className="face-work">
        <div className="face-editor">
          <div className="face-top">
            <small>Drawing canvas</small>
            <button onClick={() => {
              if (playing) select(selected);
              else { setClock(0); timer.current = performance.now(); setPlaying(true); }
            }}>{playing ? "Ⅱ  Pause" : "▶  Play"}</button>
          </div>
          <div className="face-stage" style={{ "--ink": rgb(background) } as React.CSSProperties}>
            <div className="face-pad" aria-label="Draw on the current frame"
              onPointerDown={e => draw(e, true)} onPointerMove={e => draw(e, false)}
              onLostPointerCapture={() => { active.current = null; }}>
              <Art frame={frame} bg={background} />
            </div>
          </div>
          <div className="face-tools">
            {palette.map(c => <button key={c} aria-label={"Brush " + c} aria-pressed={color === c}
              style={{ backgroundColor: c }} onClick={() => setColor(c)} />)}
            <input type="color" value={color} aria-label="Custom brush color" onChange={e => setColor(e.target.value)} />
            <label>Size {radius}<input aria-label="Brush radius" type="range" min="1" max="12" value={radius} onChange={e => setRadius(+e.target.value)} /></label>
          </div>
          <div className="face-top">
            <span>{frame.strokes.length}/48 strokes · {frame.strokes.reduce((s, v) => s + v[2].length, 0)}/256 points</span>
            <button disabled={!frame.strokes.length} onClick={() => edit({ ...frame, strokes: frame.strokes.slice(0, -1) })}>Undo stroke</button>
            <button onClick={() => edit({ ...frame, strokes: [] })}>Clear</button>
          </div>
        </div>
        <div className="face-side">
          <label className="face-name">Animation name
            <input maxLength={32} value={face.name} onChange={e => update({ ...face, name: e.target.value }, selected)} />
          </label>
          <div className="face-top"><small>Frames · {frames.length}/16</small><span>{(duration / 1000).toFixed(2)} s loop</span></div>
          <div className="face-frames">{frames.map((f, i) => <button key={i}
            aria-label={"Edit frame " + (i + 1)} aria-pressed={selected === i} onClick={() => select(i)}>
            <Art frame={f} bg={background} />{i + 1}</button>)}</div>
          <div className="face-top">
            <label>Hold {frame.ms} ms<input aria-label="Frame duration" type="range" min={100} max={2000} step={10} value={frame.ms} onChange={e => edit({ ...frame, ms: +e.target.value })} /></label>
            <button disabled={frames.length >= 16} onClick={() => update({ ...face, frames: [...frames.slice(0, selected + 1), frame, ...frames.slice(selected + 1)] }, selected + 1)}>Duplicate</button>
            <button disabled={frames.length <= 2} onClick={() => update({ ...face, frames: frames.filter((_, i) => i !== selected) }, Math.max(0, selected - 1))}>Remove</button>
          </div>
          <div className="face-file">
            <label>Import JSON<input type="file" accept=".json,application/json" onChange={e => {
              const file = e.target.files?.[0]; if (file) void importFile(file); e.target.value = "";
            }} /></label>
            <button disabled={!!issue} onClick={download}>Download JSON ↓</button>
          </div>
          <p>On desktop, open Avatars → Face → Import animation to try the file locally.</p>
          <label className="face-rights"><input type="checkbox" checked={rights} onChange={e => setRights(e.target.checked)} />
            I have permission to share this design and allow OMOBA to review and include it in the game.</label>
          <div className="face-top">
            <button className="face-send" disabled={busy || !!issue || !rights} onClick={() => submit(true)}>Submit for review ↗</button>
            <button disabled={busy} onClick={() => submit(false)}>My submissions</button>
          </div>
          <output aria-live="polite">{issue || notice}</output>
          {history.map(r => <p key={r.id}>{r.name} · {r.status} · {r.id.slice(0, 10)}</p>)}
        </div>
      </section>
    </main>
  );
}
