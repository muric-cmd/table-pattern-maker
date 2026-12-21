import { ViewerLoadError } from "@/components/viewer/ViewerLoadError";

/** FR-16/FR-18: one message for a malformed, unknown, turned-off or replaced link, with no sign-in pressure. */
export default function SharedPatternNotFound() {
  return <ViewerLoadError message="viewer.notFound" />;
}
