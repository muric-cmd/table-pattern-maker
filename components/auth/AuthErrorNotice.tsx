"use client";

import { useSearchParams } from "next/navigation";
import { t } from "@/lib/i18n";

// Must sit inside <Suspense> so the landing page keeps a static shell.
export function AuthErrorNotice() {
  const searchParams = useSearchParams();
  if (searchParams.get("error") !== "auth") return null;
  return (
    <p role="alert" className="max-w-sm rounded-lg bg-destructive/10 px-4 py-3 text-destructive">
      {t("auth.error")}
    </p>
  );
}
