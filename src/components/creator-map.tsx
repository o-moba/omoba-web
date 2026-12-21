"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type MouseEvent, useEffect, useRef, useState, useTransition } from "react";
import { BROWSER_GAME_MANIFEST, validBrowserGameManifest } from "@/lib/browser-game.mjs";
import { Brand } from "@/components/brand";
import { LanguageSelector, useLocale } from "@/components/locale-provider";
import MapModelLibrary from "@/components/map-model-library";
import { MAP_DRAFT_KEY, draftDocument, parseMapDraft, type MapDraft } from "@/lib/creator-map-models";
import map from "@/lib/verdant-creator-map.json";

export type PublishedVisual = { requirementId: string; name: string; credit: string; license: string };
type Target = (typeof map.targets)[number];
type Group = (typeof map.groups)[number];
type Placement = Group["placements"][number];
type Kind = "all" | "tree" | "vegetation" | "rock" | "decoration" | "tower" | "nexus";
const REFERENCE_REVISION = "dec1e52f98e527604af76668128b5beb9d837919";
const groupColors: Record<string, string> = {
  tree: "#a9e07e", vegetation: "#73c7a6", rock: "#c5c6e0", decoration: "#eac595",
};

function mapPoint([x, z]: number[]) {
  const { min, max } = map.bounds;
  return [
    8 + 84 * (z - min[1]) / (max[1] - min[1]),
    8 + 84 * (max[0] - x) / (max[0] - min[0]),
  ];
}

function ArenaPaths({ groups, selectedId, placement, draft }: {
  groups: Group[]; selectedId: string; placement: Placement | null; draft: MapDraft;
}) {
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
    for (const group of groups) {
      const selected = group.requirementId === selectedId;
      const customized = Boolean(draft[group.requirementId]);
      context.fillStyle = customized ? "#ffd78a" : groupColors[group.kind];
      context.globalAlpha = selected || customized ? 0.95 : 0.34;
      for (const point of group.placements) {
        const [x, y] = mapPoint(point.position);
        context.beginPath();
        context.arc(x, y, selected || customized ? 0.65 : 0.32, 0, Math.PI * 2);
        context.fill();
      }
    }
    if (placement) {
      const [x, y] = mapPoint(placement.position);
      context.globalAlpha = 1;
      context.strokeStyle = "#fff2cc";
      context.lineWidth = 0.35;
      context.beginPath();
      context.arc(x, y, 1.25, 0, Math.PI * 2);
      context.stroke();
    }
    context.globalAlpha = 1;
  }, [groups, placement, selectedId, draft]);
  return <canvas aria-hidden="true" ref={canvas} width="600" height="600" />;
}

export default function CreatorMap({ visuals, studio }: {
  visuals: PublishedVisual[] | null; studio: string | null;
}) {
  const { locale } = useLocale();
  const ru = locale === "ru";
  const [kind, setKind] = useState<Kind>("all");
  const [selectedId, setSelectedId] = useState(map.targets[0].requirementId);
  const [pickedPlacement, setPickedPlacement] = useState<Placement | null>(null);
  const [pending, startTransition] = useTransition();
  const [libraryVersion, refreshLibrary] = useState(0);
  const [draft, setDraft] = useState<MapDraft>({});
  const [tourReady, setTourReady] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch(BROWSER_GAME_MANIFEST, { cache: "no-store", credentials: "omit", signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then(info => {
        if (!controller.signal.aborted) setTourReady(info?.mapExplorer === 1 && validBrowserGameManifest(info));
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);
  const [stored, setStored] = useState(true);
  const router = useRouter();
  const targets = map.targets.filter(target => kind === "all" || target.kind === kind);
  const groups = map.groups.filter(group => kind === "all" || group.kind === kind);
  const options = [...targets, ...groups];
  const selected = options.find(target => target.requirementId === selectedId) ?? options[0];
  const selectedGroup = "placements" in selected ? selected : null;
  const published = visuals?.find(visual => visual.requirementId === selected.requirementId);
  const draftSize = Object.keys(draft).length;
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const focus = params.get("target");
    if (focus && [...map.targets, ...map.groups].some(t => t.requirementId === focus)) {
      setSelectedId(focus);
      const group = map.groups.find(g => g.requirementId === focus);
      setPickedPlacement(group?.placements.find(p => p.instanceKey === params.get("instance")) ?? null);
    }
    try { setDraft(parseMapDraft(localStorage.getItem(MAP_DRAFT_KEY))); }
    catch { setStored(false); }
    function sync(event: StorageEvent) {
      if (event.key === MAP_DRAFT_KEY || event.key === null) setDraft(parseMapDraft(event.newValue));
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  function saveModel(sha: string | null) {
    let updated = { ...draft };
    // Merge the most recent other-tab choices before changing one target.
    if (stored) {
      try { updated = parseMapDraft(localStorage.getItem(MAP_DRAFT_KEY)); }
      catch { /* Continue with the in-memory draft. */ }
    }
    if (sha) updated[selected.requirementId] = sha;
    else delete updated[selected.requirementId];
    try {
      localStorage.setItem(MAP_DRAFT_KEY, JSON.stringify(draftDocument(updated)));
      setStored(true);
    } catch {
      setStored(false);
    }
    setDraft(updated);
  }

  function downloadDraft() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(draftDocument(draft), null, 2) + "\n"], {
      type: "application/json",
    }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "verdant-map-draft.json";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const names: Record<Kind, string> = {
    all: ru ? "Все объекты" : "All objects",
    tree: ru ? "Деревья" : "Trees",
    vegetation: ru ? "Растения" : "Plants",
    rock: ru ? "Камни" : "Rocks",
    decoration: ru ? "Декор" : "Decoration",
    tower: ru ? "Башни" : "Towers",
    nexus: ru ? "Нексусы" : "Nexuses",
  };
  function label(target: Target | Group) {
    if ("placements" in target) return ru ? target.nameRu : target.name;
    if (target.kind === "decoration") return ru ? "Фонарь Calyx" : "Calyx Lantern";
    const team = target.team === "green" ? (ru ? "Зелёные" : "Green") : (ru ? "Синие" : "Blue");
    if (target.kind === "nexus") return `${ru ? "Нексус" : "Nexus"} · ${team}`;
    const lane = {
      top: ru ? "Верхняя" : "Top", mid: ru ? "Центр" : "Mid", bot: ru ? "Нижняя" : "Bottom",
    }[target.lane ?? "mid"];
    const tier = (ru ? ["Внешняя", "Внутренняя", "У базы"] : ["Outer", "Inner", "Base"])[target.tier];
    return `${team} · ${lane} · ${tier}`;
  }
  function choose(id: string) {
    setSelectedId(id);
    setPickedPlacement(null);
  }
  function choosePlacement(event: MouseEvent<HTMLDivElement>) {
    if ((event.target as Element).closest("a, button")) return;
    const area = event.currentTarget.getBoundingClientRect();
    let distance = 15;
    let closest: { group: Group; point: Placement } | undefined;
    for (const group of groups) {
      for (const point of group.placements) {
        const [x, y] = mapPoint(point.position);
        const next = Math.hypot(event.clientX - area.left - x * area.width / 100,
          event.clientY - area.top - y * area.height / 100);
        if (next < distance) {
          distance = next;
          closest = { group, point };
        }
      }
    }
    if (closest) {
      setSelectedId(closest.group.requirementId);
      setPickedPlacement(closest.point);
    }
  }
  const submission = studio ? new URL("/studio", studio) : null;
  if (submission) {
    submission.search = new URLSearchParams({
      view: "new", kind: "map_prop", project: "omoba", requirement: selected.requirementId,
    }).toString();
  }
  const uploads = submission && new URL(submission.href);
  uploads?.searchParams.set("view", "uploads");
  const tour = new URLSearchParams({ mode: "explore", target: selected.requirementId, lang: ru ? "ru" : "en" });
  if (pickedPlacement) tour.set("instance", pickedPlacement.instanceKey);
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
        <p>{ru ? "Выберите объект или группу ассетов и предложите свою 3D-модель." :
          "Choose an object or asset group and propose your own 3D model."}</p>
        <div className="creator-map-layout">
          <section aria-label={ru ? "Карта объектов" : "Map objects"}>
            <div className="creator-map-filters" role="group" aria-label={ru ? "Тип объекта" : "Object type"}>
              {(Object.keys(names) as Kind[]).map(filter => (
                <button key={filter} type="button" aria-pressed={kind === filter} onClick={() => {
                  setKind(filter);
                  setPickedPlacement(null);
                }}>
                  {names[filter]}
                </button>
              ))}
            </div>
            <div className="creator-map-arena" onClick={choosePlacement}>
              <ArenaPaths groups={groups} selectedId={selected.requirementId} placement={pickedPlacement} draft={draft} />
              {targets.map(target => {
                const [x, y] = mapPoint(target.position);
                const isSelected = target.requirementId === selected.requirementId;
                const name = label(target);
                return (
                  <button
                    key={target.requirementId} type="button" className="creator-map-marker"
                    data-kind={target.kind} data-team={target.team} data-draft={Boolean(draft[target.requirementId])} aria-label={name}
                    title={name} aria-pressed={isSelected} onClick={() => choose(target.requirementId)}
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
            {draftSize > 0 && <div className="creator-map-draft">
              <div aria-live="polite">
                <strong>{ru ? "Мой черновик карты" : "My map draft"}</strong>
                <p>{ru ? `Выбрано замен — ${draftSize}. Они отмечены золотым.` :
                  `Replacements selected: ${draftSize}. Marked in gold.`}</p>
                {!stored && <p>{ru ? "Черновик доступен до закрытия страницы." :
                  "The draft is available until you close this page."}</p>}
              </div>
              <button type="button" className="creator-map-refresh" onClick={downloadDraft}>
                {ru ? "Скачать черновик" : "Download draft"}
              </button>
            </div>}
          </section>
          <aside className="creator-map-detail">
            <label htmlFor="creator-map-object">{ru ? "Объект или группа" : "Object or group"}</label>
            <select id="creator-map-object" value={selected.requirementId}
              onChange={event => choose(event.target.value)}>
              {targets.length > 0 && <optgroup label={ru ? "Отдельные точки" : "Individual objects"}>
                {targets.map(target => <option key={target.requirementId} value={target.requirementId}>{label(target)}</option>)}
              </optgroup>}
              {groups.length > 0 && <optgroup label={ru ? "Группы ассетов" : "Asset groups"}>
                {groups.map(group => <option key={group.requirementId} value={group.requirementId}>
                  {label(group)} ({group.placements.length})
                </option>)}
              </optgroup>}
            </select>
            <div aria-live="polite">
              <h2>{label(selected)}</h2>
              {selectedGroup && (
                <p>{ru ? `Точек на карте — ${selectedGroup.placements.length}` :
                  `${selectedGroup.placements.length} placements on the map`}</p>
              )}
              {pickedPlacement && <p className="creator-map-point">
                {ru ? "Точка" : "Placement"} {pickedPlacement.instanceKey.split(" / ").at(-1)}
                {pickedPlacement.solid && (ru ? " · с коллизией" : " · with collision")}
              </p>}
              {visuals === null ? (
                <p>{ru ? "Реестр моделей сейчас недоступен." : "The model registry is currently unavailable."}</p>
              ) : published ? (
                <p><strong>{published.name}</strong><br />{published.credit} · {published.license}</p>
              ) : (
                <p>{ru ? "Сейчас используется модель из игры." : "Currently using the built-in game model."}</p>
              )}
            </div>
            <p>{selectedGroup ? (ru
              ? `Один GLB заменит внешний вид всей группы. Сохраните опору у земли. Бюджет модели — ${selectedGroup.maxTriangles} треугольников, до 12 примитивов и 24 узлов.`
              : `One GLB updates every placement in the group. Keep the pivot at ground level. Use up to ${selectedGroup.maxTriangles} triangles, 12 primitives and 24 nodes.`)
              : selected.kind === "decoration"
              ? (ru ? "Сохраните точку опоры и пропорции фонаря." : "Match the lantern’s ground pivot and proportions.")
              : (ru ? "Сохраните точку опоры и размеры оригинала. Подача меняет внешний вид." :
                "Match the original ground pivot and dimensions. Submissions change appearance.")}</p>
            <a className="creator-map-reference"
              href={`https://github.com/o-moba/omoba-bevy/blob/${REFERENCE_REVISION}/${selected.referenceFile}`}>
              {ru ? "Открыть GLB оригинала" : "Open the reference GLB"}
            </a>
            <p>{ru ? "Самодостаточный GLB до 8 МиБ, с цветом материалов или вершин. Укажите автора и лицензию." :
              "Use a self-contained GLB up to 8 MiB with material or vertex colors. Include credit and a license."}</p>
            {tourReady && <a className="creator-map-tour" href={"/game/index.html?" + tour}>
              {ru ? "Открыть это место в 3D" : "Explore this spot in 3D"} <span aria-hidden="true">↗</span>
            </a>}
            {visuals !== null && uploads && <a className="creator-map-uploads" href={uploads.href}>
              {ru ? "Выбрать из моих моделей в Hub" : "Choose from my Hub uploads"}
            </a>}
            {visuals !== null && (submission ? <a className="creator-map-submit" href={submission.href}>
              {ru ? "Предложить модель в Ekza Hub" : "Propose a model in Ekza Hub"}
            </a> : <p>{ru ? "Ekza Hub сейчас недоступен." : "Ekza Hub is currently unavailable."}</p>)}
            {visuals !== null && submission && <p>{ru
              ? "В Hub выберите модель, подготовьте версию для OMOBA и отправьте её на проверку. После одобрения владелец игры выбирает версию для общей карты."
              : "In Hub, prepare a version for OMOBA and submit it for review. Once approved, the game owner chooses which version goes live."}</p>}
            <button type="button" className="creator-map-refresh" disabled={pending}
              onClick={() => {
                refreshLibrary(version => version + 1);
                startTransition(() => router.refresh());
              }}>
              {pending ? (ru ? "Обновляем…" : "Refreshing…") : (ru ? "Обновить статус" : "Refresh status")}
            </button>
            {visuals !== null && <MapModelLibrary key={selected.requirementId + ":" + libraryVersion}
              requirement={selected.requirementId} ru={ru} saved={draft[selected.requirementId]} onSave={saveModel} />}
          </aside>
        </div>
      </main>
    </div>
  );
}
