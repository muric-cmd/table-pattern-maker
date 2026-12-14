import { Suspense } from "react";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import { NewPatternBar } from "@/components/dashboard/NewPatternBar";
import { PatternList } from "@/components/dashboard/PatternList";
import { t } from "@/lib/i18n";

export default function PatternsPage() {
  return (
    <>
      <DashboardHeader />
      {/* Bottom padding keeps the last card clear of the sticky New pattern bar. */}
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 px-4 pt-6 pb-[calc(7rem+env(safe-area-inset-bottom))]">
        <h1 className="font-heading text-2xl font-semibold">{t("dashboard.heading")}</h1>
        <Suspense fallback={<p className="text-muted-foreground">{t("common.loading")}</p>}>
          <PatternList />
        </Suspense>
      </main>
      <NewPatternBar />
    </>
  );
}
