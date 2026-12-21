import "server-only";
import { ekzaConfig } from "./ekza-link.mjs";
import { registryRequest } from "./market-server.mjs";
import { isMapTarget, isModelHash } from "./creator-map-models";
import map from "./verdant-creator-map.json";

type Binding = {
  requirementId: string;
  sha256: string;
  sizeBytes: number;
  name: string;
  credit: string;
  license: string;
};

export async function readMap() {
  try {
    const { registry } = ekzaConfig();
    const { status, json } = await registryRequest(
      registry,
      "/v1/projects/omoba/map-visuals",
      {
        maxBytes: 64 * 1024,
      }
    );
    if (
      status !== 200 ||
      !json ||
      typeof json !== "object" ||
      !("schemaVersion" in json) ||
      json.schemaVersion !== 1 ||
      !("geometryId" in json) ||
      json.geometryId !== map.geometryId ||
      !("baseProfile" in json) ||
      json.baseProfile !== "verdant_default" ||
      !("revision" in json) ||
      typeof json.revision !== "number" ||
      !Number.isSafeInteger(json.revision) ||
      json.revision < 1 ||
      !("bindings" in json) ||
      !Array.isArray(json.bindings) ||
      json.bindings.length > 64
    )
      return null;
    const visuals = new Map<string, Binding>();
    for (const binding of json.bindings) {
      if (typeof binding?.requirementId !== "string") return null;
      if (!isMapTarget(binding.requirementId)) continue;
      if (
        visuals.has(binding.requirementId) ||
        !isModelHash(binding.sha256) ||
        !Number.isSafeInteger(binding.sizeBytes) ||
        binding.sizeBytes < 1 ||
        binding.sizeBytes > 8 * 1024 * 1024 ||
        typeof binding.name !== "string" ||
        binding.name.length > 240 ||
        typeof binding.credit !== "string" ||
        binding.credit.length > 2000 ||
        typeof binding.license !== "string" ||
        binding.license.length > 2000
      )
        return null;
      visuals.set(binding.requirementId, {
        requirementId: binding.requirementId,
        sha256: binding.sha256,
        sizeBytes: binding.sizeBytes,
        name: binding.name,
        credit: binding.credit,
        license: binding.license,
      });
    }
    return { revision: json.revision, bindings: [...visuals.values()] };
  } catch {
    return null;
  }
}
