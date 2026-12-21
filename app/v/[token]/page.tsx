import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { cache, Suspense } from "react";
import { ViewerLoadError } from "@/components/viewer/ViewerLoadError";
import { ViewerPage } from "@/components/viewer/ViewerPage";
import { t } from "@/lib/i18n";
import { ShareTokenSchema, SharedPatternSchema, type SharedPattern } from "@/lib/pattern/share";
import { createClient } from "@/lib/supabase/server";

type Loaded = { kind: "ok"; pattern: SharedPattern } | { kind: "missing" } | { kind: "error" };

/**
 * NFR-04: viewers read only through `get_shared_pattern` (notes are stripped in SQL). One call per request,
 * shared by `generateMetadata` and the page. Logs never contain the token or doc values.
 */
const loadShared = cache(async (token: string): Promise<Loaded> => {
  if (!ShareTokenSchema.safeParse(token).success) return { kind: "missing" };
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_shared_pattern", { p_token: token });
  if (error) {
    console.error("Shared pattern load failed", { code: error.code });
    return { kind: "error" };
  }
  if (data === null) return { kind: "missing" };
  const parsed = SharedPatternSchema.safeParse(data);
  if (!parsed.success) {
    const paths = parsed.error.issues.map((issue) => issue.path.join("."));
    console.error("Shared pattern failed validation", { paths });
    return { kind: "error" };
  }
  return { kind: "ok", pattern: parsed.data };
});

/** D9: the venue title only, never guest data. robots comes from `app/v/layout.tsx`. */
export async function generateMetadata({ params }: PageProps<"/v/[token]">): Promise<Metadata> {
  const { token } = await params;
  const result = await loadShared(token);
  return { title: result.kind === "ok" ? t("viewer.pageTitle", { title: result.pattern.title }) : t("app.name") };
}

export default function SharedPatternPage({ params }: PageProps<"/v/[token]">) {
  return (
    <Suspense fallback={<p className="p-6 text-muted-foreground">{t("common.loading")}</p>}>
      <SharedPatternViewer params={params} />
    </Suspense>
  );
}

/** D8: dynamic per request (`connection()`), so every load shows the latest saved version. */
async function SharedPatternViewer({ params }: Pick<PageProps<"/v/[token]">, "params">) {
  const { token } = await params;
  const result = await loadShared(token);
  if (result.kind === "missing") notFound();
  if (result.kind === "error") return <ViewerLoadError />;
  const { title, doc, showNotes } = result.pattern;
  return <ViewerPage title={title} doc={doc} showNotes={showNotes} />;
}
