"use client";

import { GoogleIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/client";

export function GoogleButton() {
  const [opening, setOpening] = useState(false);

  async function signIn() {
    setOpening(true);
    const { error } = await createClient().auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${location.origin}/auth/callback`,
        queryParams: { prompt: "select_account" },
      },
    });
    if (error) {
      toast.error(t("auth.error"));
      setOpening(false);
    }
  }

  return (
    <Button
      size="lg"
      className="h-12 w-full max-w-sm gap-2 text-base"
      disabled={opening}
      onClick={signIn}
    >
      <HugeiconsIcon icon={GoogleIcon} strokeWidth={2} className="size-5" aria-hidden />
      {opening ? t("auth.opening") : t("auth.continueWithGoogle")}
    </Button>
  );
}
