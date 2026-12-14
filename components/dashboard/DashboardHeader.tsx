import { Logout01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";

export function DashboardHeader() {
  return (
    <header className="border-b">
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-4 py-2">
        <span className="min-w-0 truncate font-heading text-lg font-semibold">{t("app.name")}</span>
        <form action="/auth/signout" method="post">
          <Button type="submit" variant="outline" className="h-11 shrink-0 gap-2 px-4 text-base">
            <HugeiconsIcon icon={Logout01Icon} strokeWidth={2} className="size-5" aria-hidden />
            {t("auth.signOut")}
          </Button>
        </form>
      </div>
    </header>
  );
}
