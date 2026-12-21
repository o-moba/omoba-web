import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { studioOrigin } from "@/lib/ekza-link.mjs";
import { marketFeatures } from "@/lib/market-profile.mjs";
import { readMap } from "@/lib/creator-map-server";
import CreatorMap from "@/components/creator-map";
import "../creators.css";
import "../../market/market.css";
import "./map.css";

export const metadata: Metadata = {
  title: "Verdant Confluence · OMOBA Creator Map",
  description: "Choose an object on Verdant Confluence and propose a 3D model for OMOBA.",
};

export default async function CreatorMapPage() {
  await connection();
  if (!marketFeatures().ekza) notFound();
  const visuals = (await readMap())?.bindings ?? null;
  return <CreatorMap visuals={visuals} studio={studioOrigin()} />;
}
