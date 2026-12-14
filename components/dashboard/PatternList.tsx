import { requireUser } from "@/lib/auth/requireUser";
import { t } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { EmptyState } from "./EmptyState";
import { PatternCard, type PatternSummary } from "./PatternCard";

// `doc` is never selected here. RLS limits rows to the owner; the owner_id filter is defence in depth.
export async function PatternList() {
  const user = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("patterns")
    .select("id, title, updated_at, share_enabled")
    .eq("owner_id", user.id)
    .order("updated_at", { ascending: false })
    .returns<PatternSummary[]>();

  if (error) {
    return (
      <p role="alert" className="rounded-lg bg-destructive/10 px-4 py-3 text-destructive">
        {t("dashboard.error.load")}
      </p>
    );
  }
  if (data.length === 0) return <EmptyState />;

  return (
    <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {data.map((pattern) => (
        <PatternCard key={pattern.id} pattern={pattern} />
      ))}
    </ul>
  );
}
