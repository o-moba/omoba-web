import { ekzaConfig } from "@/lib/ekza-link.mjs";
import { marketFeatures } from "@/lib/market-profile.mjs";
import { registryRequest } from "@/lib/market-server.mjs";
import { isMapTarget, isModelHash, type MapLibraryModel, type MapLibraryPage } from "@/lib/creator-map-models";

const headers = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  if (!marketFeatures().ekza) return new Response(null, { status: 404, headers });
  const query = new URL(request.url).searchParams;
  const requirement = query.get("requirement");
  const rawOffset = query.get("offset") ?? "0";
  if (!requirement || !isMapTarget(requirement) || !/^\d{1,5}$/.test(rawOffset) || Number(rawOffset) > 10_000) {
    return new Response(null, { status: 404, headers });
  }
  const offset = Number(rawOffset);
  try {
    const { registry } = ekzaConfig();
    const search = new URLSearchParams({ requirement, offset: String(offset) });
    const { status, json } = await registryRequest(registry, "/v1/projects/omoba/map-visuals/library?" + search, {
      maxBytes: 128 * 1024,
    });
    if (status !== 200 || !json || typeof json !== "object" || !("schemaVersion" in json) ||
        json.schemaVersion !== 1 || !("items" in json) || !Array.isArray(json.items) ||
        json.items.length > 12 || !("nextOffset" in json) ||
        (json.nextOffset !== null && (json.nextOffset !== offset + 12 || json.nextOffset > 10_000))) {
      throw new Error("Invalid library");
    }

    const items: MapLibraryModel[] = [];
    for (const model of json.items) {
      if (!model || !isModelHash(model.sha256) || !Number.isSafeInteger(model.sizeBytes) ||
          model.sizeBytes < 1 || model.sizeBytes > 8 * 1024 * 1024 || typeof model.active !== "boolean" ||
          typeof model.name !== "string" || model.name.length > 240 ||
          typeof model.credit !== "string" || model.credit.length > 2000 ||
          typeof model.license !== "string" || model.license.length > 2000) {
        throw new Error("Invalid model");
      }
      items.push({
        kind: "map_prop", name: model.name, credit: model.credit, license: model.license, active: model.active,
        sha256: model.sha256, sizeBytes: model.sizeBytes,
        modelUrl: registry + "/v1/studio/assets/" + model.sha256 + "/rendition",
        thumbnailUrl: isModelHash(model.thumbnailSha256)
          ? registry + "/v1/studio/assets/" + model.thumbnailSha256 + "/rendition-thumbnail"
          : null,
      });
    }
    return Response.json({ items, nextOffset: json.nextOffset } satisfies MapLibraryPage, { headers });
  } catch {
    return new Response(null, { status: 503, headers });
  }
}
