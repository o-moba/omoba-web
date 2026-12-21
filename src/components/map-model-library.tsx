"use client";

import { useEffect, useState } from "react";
import MarketPreviewDialog from "./market-preview-dialog";
import type { MapLibraryModel, MapLibraryPage } from "@/lib/creator-map-models";

function ModelCover({ model }: { model: MapLibraryModel }) {
  const [failed, setFailed] = useState(false);
  return <span className="creator-map-library-cover">
    {model.thumbnailUrl && !failed
      ? <img src={model.thumbnailUrl} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} />
      : <span aria-hidden="true">3D</span>}
  </span>;
}

export default function MapModelLibrary({ requirement, ru, saved, onSave, onTry }: {
  requirement: string;
  ru: boolean;
  saved: string | undefined;
  onTry?: (model: MapLibraryModel) => void;
  onSave: (sha: string | null) => void;
}) {
  const [offset, setOffset] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [page, setPage] = useState<MapLibraryPage>({ items: [], nextOffset: null });
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [preview, setPreview] = useState<MapLibraryModel | null>(null);

  useEffect(() => {
    const request = new AbortController();
    const query = new URLSearchParams({ requirement, offset: String(offset) });
    async function read() {
      try {
        const response = await fetch("/api/creator-map/library?" + query, {
          cache: "no-store", signal: request.signal,
        });
        if (!response.ok) throw new Error("Library unavailable");
        const result: MapLibraryPage = await response.json();
        if (request.signal.aborted) return;
        setPage(previous => {
          const models = new Map((offset === 0 ? [] : previous.items).map(model => [model.sha256, model]));
          for (const model of result.items) models.set(model.sha256, model);
          return { items: [...models.values()], nextOffset: result.nextOffset };
        });
        setStatus("ready");
      } catch {
        if (!request.signal.aborted) setStatus("error");
      }
    }
    void read();
    return () => request.abort();
  }, [requirement, offset, attempt]);

  const unavailableDraft = saved && status === "ready" && page.nextOffset === null &&
    !page.items.some(model => model.sha256 === saved);
  return <section className="creator-map-library" aria-label={ru ? "Одобренные модели" : "Approved models"}>
    <h3>{ru ? "Одобренные модели" : "Approved models"}</h3>
    <div aria-live="polite">
      {status === "loading" && page.items.length === 0 && <p>{ru ? "Загрузка моделей…" : "Loading models…"}</p>}
      {status === "ready" && page.items.length === 0 && <p>{ru ? "Здесь появятся модели после одобрения OMOBA." :
        "Models appear here once OMOBA approves them."}</p>}
      {status === "error" && <p>{ru ? "Библиотека сейчас недоступна." : "The library is unavailable."}</p>}
      {unavailableDraft && <p>{ru ? "Модель из черновика больше недоступна для этой точки." :
        "The draft model is no longer available for this target."}</p>}
    </div>
    {page.items.length > 0 && <div className="creator-map-library-grid">
      {page.items.map(model => <article className="creator-map-library-item" key={model.sha256}>
        <button type="button" className="creator-map-library-preview" onClick={() => setPreview(model)}
          aria-label={ru ? `Открыть в 3D — ${model.name}` : `Preview ${model.name} in 3D`}>
          <ModelCover model={model} />
          <strong>{model.name}</strong>
        </button>
        <div className="creator-map-library-meta">
          {model.active && <span className="creator-map-library-active">{ru ? "На общей карте" : "On the shared map"}</span>}
          {model.credit && <span>{model.credit}</span>}
          {model.license && <span>{model.license}</span>}
        </div>
        {onTry && <button className="creator-map-library-save map-try" type="button"
          onClick={() => onTry(model)}>{ru ? "Примерить в игре" : "Try in game"}</button>}
        <button className="creator-map-library-save" type="button" aria-pressed={model.sha256 === saved}
          aria-label={ru ? `Выбрать для черновика — ${model.name}` : `Choose ${model.name} for the draft`}
          onClick={() => onSave(model.sha256)}>
          {model.sha256 === saved ? (ru ? "В черновике" : "In draft") : (ru ? "В мой черновик" : "Use in my draft")}
        </button>
      </article>)}
    </div>}
    <div className="creator-map-library-actions">
      {saved && <button className="creator-map-refresh" type="button" onClick={() => onSave(null)}>
        {ru ? "Убрать из черновика" : "Remove draft choice"}
      </button>}
      {status === "error" && <button className="creator-map-refresh" type="button" onClick={() => {
        setStatus("loading");
        setAttempt(count => count + 1);
      }}>{ru ? "Повторить" : "Try again"}</button>}
      {status !== "error" && page.nextOffset !== null && <button className="creator-map-refresh" type="button"
        disabled={status === "loading"} onClick={() => {
          setStatus("loading");
          setOffset(page.nextOffset!);
        }}>
        {status === "loading" ? (ru ? "Загрузка…" : "Loading…") : (ru ? "Ещё модели" : "More models")}
      </button>}
    </div>
    {preview && <MarketPreviewDialog item={preview} onClose={() => setPreview(null)} />}
  </section>;
}
