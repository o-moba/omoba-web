import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ekzaConfig, studioOrigin } from "@/lib/ekza-link.mjs";
import { marketFeatures } from "@/lib/market-profile.mjs";
import { registryRequest } from "@/lib/market-server.mjs";
import { isMapTarget, isModelHash } from "@/lib/creator-map-models";
import map from "@/lib/verdant-creator-map.json";
import CreatorMap, { type PublishedVisual } from "@/components/creator-map";
import "../creators.css";
import "../../market/market.css";
import "./map.css";

export const metadata: Metadata = {
  title: "Verdant Confluence · OMOBA Creator Map",
  description: "Choose an object on Verdant Confluence and propose a 3D model for OMOBA.",
};

async function loadVisuals(): Promise<PublishedVisual[] | null> {
  try {
    const { registry } = ekzaConfig();
    const { status, json } = await registryRequest(registry, "/v1/projects/omoba/map-visuals", {
      maxBytes: 64 * 1024,
    });
    if (status !== 200 || !json || typeof json !== "object" || !("schemaVersion" in json) ||
        json.schemaVersion !== 1 ||
        !("geometryId" in json) || json.geometryId !== map.geometryId ||
        !("baseProfile" in json) || json.baseProfile !== "verdant_default" ||
        !("revision" in json) || typeof json.revision !== "number" ||
        !Number.isSafeInteger(json.revision) || json.revision < 1 ||
        !("bindings" in json) || !Array.isArray(json.bindings) ||
        json.bindings.length > 64) return null;
    const visuals = new Map<string, PublishedVisual>();
    for (const binding of json.bindings) {
      if (typeof binding?.requirementId !== "string") return null;
      if (!isMapTarget(binding.requirementId)) continue;
      if (visuals.has(binding.requirementId) || !isModelHash(binding.sha256) ||
          !Number.isSafeInteger(binding.sizeBytes) || binding.sizeBytes < 1 || binding.sizeBytes > 8 * 1024 * 1024 ||
          typeof binding.name !== "string" || binding.name.length > 240 ||
          typeof binding.credit !== "string" || binding.credit.length > 2000 ||
          typeof binding.license !== "string" || binding.license.length > 2000) return null;
      visuals.set(binding.requirementId, {
        requirementId: binding.requirementId, name: binding.name, credit: binding.credit,
        license: binding.license,
      });
    }
    return [...visuals.values()];
  } catch {
    return null;
  }
}

export default async function CreatorMapPage() {
  await connection();
  if (!marketFeatures().ekza) notFound();
  const visuals = await loadVisuals();
  return <CreatorMap visuals={visuals} studio={studioOrigin()} />;
}
