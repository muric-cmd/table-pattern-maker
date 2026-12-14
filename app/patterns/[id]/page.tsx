import { ArrowLeft01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { buttonVariants } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/requireUser";
import { t } from "@/lib/i18n";
import { PatternIdSchema } from "@/lib/pattern/title";
import { createClient } from "@/lib/supabase/server";

// Placeholder until 006 builds the editor.
export default function PatternPage({ params }: PageProps<"/patterns/[id]">) {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 p-6">
      <Link
        href="/patterns"
        className={buttonVariants({ variant: "outline", className: "h-11 w-fit gap-2 px-4 text-base" })}
      >
        <HugeiconsIcon icon={ArrowLeft01Icon} strokeWidth={2} className="size-5" aria-hidden />
        {t("placeholder.back")}
      </Link>
      <Suspense fallback={<p className="text-muted-foreground">{t("common.loading")}</p>}>
        <PatternPlaceholder params={params} />
      </Suspense>
    </main>
  );
}

async function PatternPlaceholder({ params }: Pick<PageProps<"/patterns/[id]">, "params">) {
  const { id } = await params;
  if (!PatternIdSchema.safeParse(id).success) notFound();
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("patterns")
    .select("id, title")
    .eq("id", id)
    .maybeSingle<{ id: string; title: string }>();
  if (error) throw new Error(error.message);
  if (!data) notFound();

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <h1 className="font-heading text-2xl font-semibold wrap-anywhere">{data.title}</h1>
      <p className="text-muted-foreground">{t("placeholder.editorSoon")}</p>
    </div>
  );
}
