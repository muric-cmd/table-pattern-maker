import { Suspense } from "react";
import { AuthErrorNotice } from "@/components/auth/AuthErrorNotice";
import { GoogleButton } from "@/components/auth/GoogleButton";
import { t } from "@/lib/i18n";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 p-6 text-center">
      <div className="flex flex-col items-center gap-3">
        <h1 className="font-heading text-3xl font-semibold">{t("app.name")}</h1>
        <p className="max-w-sm text-lg text-muted-foreground">{t("home.tagline")}</p>
      </div>
      <div className="flex w-full flex-col items-center gap-3">
        <Suspense>
          <AuthErrorNotice />
        </Suspense>
        <GoogleButton />
      </div>
    </main>
  );
}
