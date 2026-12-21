import type { PreviewAsset } from "./market-types";
import map from "./verdant-creator-map.json";

export type MapLibraryModel = PreviewAsset & {
  kind: "map_prop";
  credit: string;
  license: string;
  active: boolean;
};

export type MapLibraryPage = { items: MapLibraryModel[]; nextOffset: number | null };
export type MapDraft = Record<string, string>;

const targets = new Set([...map.targets, ...map.groups].map(target => target.requirementId));
export const isMapTarget = (id: string) => targets.has(id);
export const isModelHash = (value: unknown): value is string =>
  typeof value === "string" && /^[0-9a-f]{64}$/.test(value);

export const MAP_DRAFT_KEY = "omoba:creator-map:draft:v1";

export function draftDocument(draft: MapDraft) {
  return {
    schemaVersion: 1,
    geometryId: map.geometryId,
    selections: Object.entries(draft).sort(([a], [b]) => a.localeCompare(b))
      .map(([requirementId, sha256]) => ({ requirementId, sha256 })),
  };
}

export function parseMapDraft(json: string | null): MapDraft {
  if (!json || json.length > 16 * 1024) return {};
  try {
    const document = JSON.parse(json);
    if (document?.schemaVersion !== 1 || document.geometryId !== map.geometryId ||
        !Array.isArray(document.selections) || document.selections.length > targets.size) return {};
    return Object.fromEntries(document.selections.flatMap((item: unknown) =>
      item && typeof item === "object" && "requirementId" in item && "sha256" in item &&
      typeof item.requirementId === "string" && isMapTarget(item.requirementId) && isModelHash(item.sha256)
        ? [[item.requirementId, item.sha256]]
        : []));
  } catch {
    return {};
  }
}
