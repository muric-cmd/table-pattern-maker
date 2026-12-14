import { notFound } from "next/navigation";
import { DevEditorPlayground } from "@/components/dev/DevEditorPlayground";

// Dev-only playground for the canvas editor (004). 404 in production builds.
export default function DevEditorPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <DevEditorPlayground />;
}
