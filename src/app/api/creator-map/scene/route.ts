import { marketFeatures } from "@/lib/market-profile.mjs";
import { ekzaConfig, studioOrigin } from "@/lib/ekza-link.mjs";
import { registryRequest } from "@/lib/market-server.mjs";
import { readMap } from "@/lib/creator-map-server";
import { forestGroups } from "@/lib/creator-map-models";
import map from "@/lib/verdant-creator-map.json";

const headers = { "Cache-Control": "no-store" };
const asset = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
type Credit = { author: string; assetId: string; description: string };

async function credits(registry: string) {
  const entries = new Map<string, Credit>();
  try {
    const { status, json } = await registryRequest(
      registry,
      "/v1/projects/omoba/map-visuals/credits",
      { maxBytes: 2 * 1024 * 1024 }
    );
    if (
      status === 200 &&
      json &&
      typeof json === "object" &&
      "schemaVersion" in json &&
      json.schemaVersion === 1 &&
      "items" in json &&
      Array.isArray(json.items) &&
      json.items.length <= 64
    ) {
      for (const row of json.items) {
        if (
          typeof row?.assetId === "string" &&
          asset.test(row.assetId) &&
          typeof row.author === "string" &&
          /^[a-zA-Z0-9_.-]{3,64}$/.test(row.author) &&
          typeof row.description === "string" &&
          row.description.length <= 8000
        )
          entries.set(row.requirementId + ":" + row.sha256, row);
      }
    }
  } catch {
    /* Missing credits cannot authorize or suppress a model. */
  }
  return entries;
}

export async function GET(request: Request) {
  if (!marketFeatures().ekza)
    return new Response(null, { status: 404, headers });
  const layout = new URL(request.url).searchParams.has("layout");
  const sites = layout
    ? [
        ...map.targets.map((t) => ({
          id: t.requirementId,
          kind: t.kind,
          name: t.instanceKey.replaceAll("_", " "),
          points: [[...t.position, t.instanceKey]],
        })),
        ...(new URL(request.url).searchParams.has("forest")
          ? forestGroups
          : map.groups
        ).map((g) => ({
          id: g.requirementId,
          kind: g.kind,
          name: g.name,
          nameRu: g.nameRu,
          points: g.placements.map((p) => [...p.position, p.instanceKey]),
        })),
      ]
    : undefined;
  const scene = await readMap();
  if (!scene)
    return Response.json(
      { geometryId: map.geometryId, sites, unavailable: true },
      { headers }
    );
  const { registry } = ekzaConfig();
  const studio = studioOrigin();
  const authors = scene.bindings.length ? await credits(registry) : null;
  const bindings = scene.bindings.map((binding) => {
    const credit = authors?.get(binding.requirementId + ":" + binding.sha256);
    return {
      ...binding,
      modelUrl: registry + "/v1/studio/assets/" + binding.sha256 + "/rendition",
      author: credit?.author,
      description: credit?.description,
      profile:
        credit && studio
          ? new URL("/authors/" + credit.assetId, studio).href
          : undefined,
    };
  });
  return Response.json(
    { geometryId: map.geometryId, revision: scene.revision, bindings, sites },
    { headers }
  );
}
