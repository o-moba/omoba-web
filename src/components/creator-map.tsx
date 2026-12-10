"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Brand } from "@/components/brand";
import { LanguageSelector, useLocale } from "@/components/locale-provider";
import map from "@/lib/verdant-creator-map.json";

export type PublishedVisual = { requirementId: string; name: string; credit: string; license: string };
type Target = (typeof map.targets)[number];
type Kind = "all" | "decoration" | "tower" | "nexus";
const REFERENCE_REVISION = "c42f5df647020d4b8e5b984082a5be9a942f1d6f";

function mapPoint([x, z]: number[]) {
  const { min, max } = map.bounds;
  return [
    8 + 84 * (z - min[1]) / (max[1] - min[1]),
    8 + 84 * (max[0] - x) / (max[0] - min[0]),
  ];
}

function ArenaPaths() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!context) return;
    context.setTransform(6, 0, 0, 6, 0, 0);
    const paths = map.lanes.map(lane => {
      const path = new Path2D();
      lane.forEach((point, index) => {
        const [x, y] = mapPoint(point);
        if (index === 0) path.moveTo(x, y);
        else path.lineTo(x, y);
      });
      return path;
    });
    context.clearRect(0, 0, 100, 100);
    context.lineCap = "round";
    context.lineJoin = "round";
    const river = new Path2D();
    river.moveTo(6, 6);
    river.bezierCurveTo(32, 19, 62, 70, 94, 94);
    context.lineWidth = 6;
    context.strokeStyle = "#294e4e";
    context.stroke(river);
    for (const [width, color] of [[5, "#4c5436"], [3, "#8c7c53"], [0.4, "#ad9d70"]] as const) {
      context.lineWidth = width;
      context.strokeStyle = color;
      paths.forEach(path => context.stroke(path));
    }
  }, []);
  return <canvas aria-hidden="true" ref={canvas} width="600" height="600" />;
}

export default function CreatorMap({ visuals, studio }: {
  visuals: PublishedVisual[] | null; studio: string | null;
}) {
  const { locale } = useLocale();
  const ru = locale === "ru";
  const [kind, setKind] = useState<Kind>("all");
  const [selectedId, setSelectedId] = useState(map.targets[0].requirementId);
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const targets = map.targets.filter(target => kind === "all" || target.kind === kind);
  const selected = targets.find(target => target.requirementId === selectedId) ?? targets[0];
  const published = visuals?.find(visual => visual.requirementId === selected.requirementId);
  const names: Record<Kind, string> = {
    all: ru ? "Все объекты" : "All objects",
    decoration: ru ? "Декор" : "Decoration",
    tower: ru ? "Башни" : "Towers",
    nexus: ru ? "Нексусы" : "Nexuses",
  };
  function label(target: Target) {
    if (target.kind === "decoration") return ru ? "Фонарь Calyx" : "Calyx Lantern";
    const team = target.team === "green" ? (ru ? "Зелёные" : "Green") : (ru ? "Синие" : "Blue");
    if (target.kind === "nexus") return `${ru ? "Нексус" : "Nexus"} · ${team}`;
    const lane = {
      top: ru ? "Верхняя" : "Top", mid: ru ? "Центр" : "Mid", bot: ru ? "Нижняя" : "Bottom",
    }[target.lane ?? "mid"];
    const tier = (ru ? ["Внешняя", "Внутренняя", "У базы"] : ["Outer", "Inner", "Base"])[target.tier];
    return `${team} · ${lane} · ${tier}`;
  }
  const submission = studio ? new URL("/studio", studio) : null;
  if (submission) {
    submission.search = new URLSearchParams({
      view: "new", kind: "map_prop", project: "omoba", requirement: selected.requirementId,
    }).toString();
  }
  const [sculptureX, sculptureY] = mapPoint(map.sculptureSlot);
  return (
    <div className="creator-page creator-map-page" lang={locale === "zh" ? "zh-CN" : locale}>
      <a className="creator-skip" href="#creator-map-content">{ru ? "К карте" : "Skip to map"}</a>
      <header className="creator-header">
        <Link href="/creators" className="creator-brand" aria-label="OMOBA Creators">
          <Brand section={ru ? "Авторам" : "Creators"} />
        </Link>
        <nav aria-label={ru ? "Навигация для авторов" : "Creator navigation"}>
          <Link href="/creators">{ru ? "Библиотека" : "Creator library"}</Link>
          <Link href="/sponsor">{ru ? "Скульптуры сообщества" : "Community sculptures"}</Link>
        </nav>
        <LanguageSelector />
      </header>
      <main id="creator-map-content" className="creator-map-content">
        <h1>Verdant Confluence</h1>
        <p>{ru ? "Выберите объект на карте и предложите свою 3D-модель." :
          "Choose an object on the map and propose your own 3D model."}</p>
        <div className="creator-map-layout">
          <section aria-label={ru ? "Карта объектов" : "Map objects"}>
            <div className="creator-map-filters" role="group" aria-label={ru ? "Тип объекта" : "Object type"}>
              {(Object.keys(names) as Kind[]).map(filter => (
                <button key={filter} type="button" aria-pressed={kind === filter} onClick={() => setKind(filter)}>
                  {names[filter]}
                </button>
              ))}
            </div>
            <div className="creator-map-arena">
              <ArenaPaths />
              {targets.map(target => {
                const [x, y] = mapPoint(target.position);
                const isSelected = target.requirementId === selected.requirementId;
                const name = label(target);
                return (
                  <button
                    key={target.requirementId} type="button" className="creator-map-marker"
                    data-kind={target.kind} data-team={target.team} aria-label={name}
                    title={name} aria-pressed={isSelected} onClick={() => setSelectedId(target.requirementId)}
                    style={{ left: `${x}%`, top: `${y}%` }}
                  ><span aria-hidden="true" /></button>
                );
              })}
              {(kind === "all" || kind === "decoration") && (
                <Link
                  className="creator-map-marker" data-kind="sculpture" href="/sponsor"
                  style={{ left: `${sculptureX}%`, top: `${sculptureY}%` }}
                  aria-label={ru ? "Точка скульптуры на 24 часа" : "24-hour sculpture slot"}
                  title={ru ? "Точка скульптуры на 24 часа" : "24-hour sculpture slot"}
                ><span aria-hidden="true" /></Link>
              )}
            </div>
          </section>
          <aside className="creator-map-detail">
            <label htmlFor="creator-map-object">{ru ? "Объект" : "Object"}</label>
            <select id="creator-map-object" value={selected.requirementId}
              onChange={event => setSelectedId(event.target.value)}>
              {targets.map(target => <option key={target.requirementId} value={target.requirementId}>{label(target)}</option>)}
            </select>
            <div aria-live="polite">
              <h2>{label(selected)}</h2>
              {visuals === null ? (
                <p>{ru ? "Реестр моделей сейчас недоступен." : "The model registry is currently unavailable."}</p>
              ) : published ? (
                <p><strong>{published.name}</strong><br />{published.credit} · {published.license}</p>
              ) : (
                <p>{ru ? "Сейчас используется модель из игры." : "Currently using the built-in game model."}</p>
              )}
            </div>
            <p>{selected.kind === "decoration"
              ? (ru ? "Сохраните точку опоры и пропорции фонаря." : "Match the lantern’s ground pivot and proportions.")
              : (ru ? "Сохраните точку опоры и размеры оригинала. Подача меняет внешний вид." :
                "Match the original ground pivot and dimensions. Submissions change appearance.")}</p>
            <a className="creator-map-reference"
              href={`https://github.com/o-moba/omoba-bevy/blob/${REFERENCE_REVISION}/${selected.referenceFile}`}>
              {ru ? "Открыть GLB оригинала" : "Open the reference GLB"}
            </a>
            <p>{ru ? "Самодостаточный GLB до 8 МиБ, с цветом материалов или вершин. Укажите автора и лицензию." :
              "Use a self-contained GLB up to 8 MiB with material or vertex colors. Include credit and a license."}</p>
            {submission ? <a className="creator-map-submit" href={submission.href}>
              {ru ? "Предложить модель в Ekza Hub" : "Propose a model in Ekza Hub"}
            </a> : <p>{ru ? "Ekza Hub сейчас недоступен." : "Ekza Hub is currently unavailable."}</p>}
            <button type="button" className="creator-map-refresh" disabled={pending}
              onClick={() => startTransition(() => router.refresh())}>
              {pending ? (ru ? "Обновляем…" : "Refreshing…") : (ru ? "Обновить статус" : "Refresh status")}
            </button>
          </aside>
        </div>
      </main>
    </div>
  );
}
