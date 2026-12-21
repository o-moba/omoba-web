"use client";

import { useEffect, useRef, useState } from "react";
import { BROWSER_GAME_ENTRY, browserGameMessage } from "@/lib/browser-game.mjs";
import { draftDocument, type MapDraft } from "@/lib/creator-map-models";

type Props = {
  ru: boolean;
  target: string;
  instance: string | null;
  category: string;
  draft: MapDraft | null;
  onPick: (target: string, instance: string) => void;
};

export default function MapGamePreview({ ru, target, instance, category, draft, onPick }: Props) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [connection, connect] = useState(0);
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  const snapshot = draft && JSON.stringify(draftDocument(draft));

  useEffect(() => {
    function receive(event: MessageEvent) {
      const game = frame.current?.contentWindow;
      if (!game || event.source !== game || event.origin !== location.origin) return;
      if (browserGameMessage(event, game, location.origin) === "error") setFailed(true);
      if (event.data?.type === "omoba-map-ready") connect(n => n + 1);
      if (event.data?.type === "omoba-map-pick" && typeof event.data.target === "string" &&
          typeof event.data.instance === "string") onPick(event.data.target, event.data.instance);
    }
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [onPick]);

  useEffect(() => {
    if (connection) return;
    const timer = setTimeout(() => setFailed(true), 120000);
    return () => clearTimeout(timer);
  }, [connection, attempt]);

  useEffect(() => {
    if (connection) frame.current?.contentWindow?.postMessage({
      type: "omoba-map-preview", target, instance, category, draft: snapshot,
    }, location.origin);
  }, [connection, target, instance, category, snapshot]);

  return <div className="map-game-preview">
    {failed ? <div role="alert">
      <p>{ru ? "Не удалось открыть 3D-карту. Проверьте поддержку WebGL 2." :
        "Could not open the 3D map. Check WebGL 2 support."}</p>
      <button type="button" className="creator-map-refresh" onClick={() => {
        connect(0);
        setFailed(false);
        retry(n => n + 1);
      }}>{ru ? "Повторить" : "Retry"}</button>
    </div> : <iframe ref={frame} title={ru ? "Карта в игре" : "In-game map"}
      src={BROWSER_GAME_ENTRY + "?mode=explore&editor=1&lang=" + (ru ? "ru" : "en")} />}
  </div>;
}
