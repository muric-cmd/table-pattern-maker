import { Logout01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/requireUser";
import { t } from "@/lib/i18n";

// Placeholder until 003 builds the dashboard.
export default function PatternsPage() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 p-6 text-center">
      <h1 className="font-heading text-2xl font-semibold">{t("app.name")}</h1>
      <p className="text-muted-foreground">{t("patterns.placeholder")}</p>
      <Suspense fallback={<p>{t("common.loading")}</p>}>
        <SignedInAs />
      </Suspense>
    </main>
  );
}

async function SignedInAs() {
  const user = await requireUser();
  return (
    <div className="flex flex-col items-center gap-3">
      <p>{t("auth.signedInAs", { email: user.email })}</p>
      <form action="/auth/signout" method="post">
        <Button type="submit" variant="outline" size="lg" className="h-12 gap-2 px-5 text-base">
          <HugeiconsIcon icon={Logout01Icon} strokeWidth={2} className="size-5" aria-hidden />
          {t("auth.signOut")}
        </Button>
      </form>
    </div>
  );
}
