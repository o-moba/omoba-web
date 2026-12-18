import { notFound } from "next/navigation";
import { marketFeatures } from "@/lib/market-profile.mjs";
import FaceStudio from "@/components/face-studio";
import "./faces.css";

export const metadata = { title: "Face Studio · OMOBA" };

export default function FacePage() {
  if (!marketFeatures().ekza) notFound();
  return <FaceStudio />;
}
