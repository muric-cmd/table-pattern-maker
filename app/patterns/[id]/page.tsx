import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EditorPage } from "@/components/editor/EditorPage";
import { PatternLoadError } from "@/components/editor/PatternLoadError";
import { requireUser } from "@/lib/auth/requireUser";
import { t } from "@/lib/i18n";
import { PatternDocSchema } from "@/lib/pattern/schema";
import { PatternIdSchema } from "@/lib/pattern/title";
import { createClient } from "@/lib/supabase/server";

type PatternRow = { id: string; title: string; doc: unknown };

export default function PatternPage({ params }: PageProps<"/patterns/[id]">) {
  return (
    <Suspense fallback={<p className="p-6 text-muted-foreground">{t("common.loading")}</p>}>
      <PatternEditor params={params} />
    </Suspense>
  );
}

async function PatternEditor({ params }: Pick<PageProps<"/patterns/[id]">, "params">) {
  const { id } = await params;
  if (!PatternIdSchema.safeParse(id).success) notFound();
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("patterns")
    .select("id, title, doc")
    .eq("id", id)
    .maybeSingle<PatternRow>();
  if (error) {
    console.error("Pattern load failed", { id, code: error.code });
    return <PatternLoadError />;
  }
  if (!data) notFound();

  const parsed = PatternDocSchema.safeParse(data.doc);
  if (!parsed.success) {
    // Paths only, never values: they can contain guest names.
    const paths = parsed.error.issues.map((issue) => issue.path.join("."));
    console.error("Stored pattern doc failed validation", { id, paths });
    return <PatternLoadError />;
  }
  return <EditorPage id={data.id} title={data.title} initialDoc={parsed.data} />;
}
