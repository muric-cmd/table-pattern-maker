import { PatternLoadError } from "@/components/editor/PatternLoadError";

/** 006 D9: one message for a missing, someone else's or malformed id, so it never reveals whether a venue exists. */
export default function PatternNotFound() {
  return <PatternLoadError message="editor.page.notFound" />;
}
