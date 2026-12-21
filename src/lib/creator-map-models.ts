import type { PreviewAsset } from "./market-types";
import map from "./verdant-creator-map.json";

export type MapLibraryModel = PreviewAsset & {
  kind: "map_prop";
  credit: string;
  license: string;
  active: boolean;
};

export type MapLibraryPage = {
  items: MapLibraryModel[];
  nextOffset: number | null;
};
export type MapDraft = Record<string, string>;

const targets = new Set(
  [...map.targets, ...map.groups].map((target) => target.requirementId)
);
export const isMapTarget = (id: string) => targets.has(id);
export const isModelHash = (value: unknown): value is string =>
  typeof value === "string" && /^[0-9a-f]{64}$/.test(value);

export const MAP_DRAFT_KEY = "omoba:creator-map:draft:v1";

// These mirrored anchors match shared::forest_pickups::pickup_layout at WORLD_SCALE 0.8.
// They are gameplay pickups, so their local appearance never creates a Hub requirement.
export const butterfly = {
  requirementId: "verdant.forest.butterfly",
  kind: "butterfly",
  name: "Healing butterfly",
  nameRu: "Лечебная бабочка",
  maxTriangles: 0,
  referenceFile: "",
  placements: [
    [-66, 45],
    [-65, -40],
    [-39, -71],
    [-24, 24],
    [-52, 52],
  ]
    .flatMap((pair) => [pair, pair.map((n) => -n)])
    .map((pair, i) => ({
      instanceKey: "butterfly-" + (i + 1),
      position: pair.map((n) => n * 0.8),
      solid: false,
    })),
};
export const forestGroups = [...map.groups, butterfly];
export const wingColors = [
  ["jade", "Jade", "Нефрит", "#42ffa8"],
  ["amber", "Amber", "Янтарь", "#ff9e2e"],
  ["sky", "Sky", "Небо", "#3dc7ff"],
  ["rose", "Rose", "Роза", "#ff76cc"],
];
const owners = new Map(
  forestGroups.flatMap((group) =>
    group.placements.map(
      (point) => [point.instanceKey, group.requirementId] as const
    )
  )
);

function validPreset(id: string, value: unknown): value is string {
  if (typeof value !== "string") return false;
  if (id === butterfly.requirementId)
    return wingColors.some(([color]) => color === value);
  const source = map.groups.find((group) => group.requirementId === id);
  return (
    !!source &&
    map.groups.some(
      (group) => group.kind === source.kind && group.requirementId === value
    )
  );
}

export function draftDocument(draft: MapDraft) {
  const selections = Object.entries(draft)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => {
      const owner = owners.get(key);
      return {
        requirementId: owner ?? key,
        ...(owner ? { instanceKey: key } : {}),
        ...(isModelHash(value) ? { sha256: value } : { preset: value }),
      };
    });
  return {
    schemaVersion: selections.some((s) => "instanceKey" in s || "preset" in s)
      ? 2
      : 1,
    geometryId: map.geometryId,
    selections,
  };
}

export function parseMapDraft(json: string | null): MapDraft {
  if (!json || json.length > 512 * 1024) return {};
  try {
    const doc = JSON.parse(json);
    if (
      ![1, 2].includes(doc?.schemaVersion) ||
      doc.geometryId !== map.geometryId ||
      !Array.isArray(doc.selections) ||
      doc.selections.length > targets.size + owners.size + 1
    )
      return {};
    const draft: MapDraft = {};
    for (const entry of doc.selections) {
      const id = entry?.requirementId;
      if (
        typeof id !== "string" ||
        (!isMapTarget(id) && id !== butterfly.requirementId)
      )
        continue;
      const instance = entry.instanceKey;
      if (
        instance !== undefined &&
        (typeof instance !== "string" || owners.get(instance) !== id)
      )
        continue;
      if (
        doc.schemaVersion === 1 &&
        (instance !== undefined || entry.preset !== undefined)
      )
        continue;
      if (
        isMapTarget(id) &&
        isModelHash(entry.sha256) &&
        entry.preset === undefined
      )
        draft[instance ?? id] = entry.sha256;
      else if (entry.sha256 === undefined && validPreset(id, entry.preset))
        draft[instance ?? id] = entry.preset;
    }
    return draft;
  } catch {
    return {};
  }
}
