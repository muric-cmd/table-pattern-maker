"use client";

import { ArrowLeft01Icon } from "@hugeicons/core-free-icons";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { PendingIcon } from "@/components/dashboard/PendingIcon";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";

type Props = { saved: boolean; flush: () => Promise<boolean> };

/** 006 D3: saves any pending change first, then opens the dashboard; stays on the page if that save fails. */
export function BackButton({ saved, flush }: Props) {
  const router = useRouter();
  const [waiting, setWaiting] = useState(false);

  async function goBack() {
    if (!saved) {
      setWaiting(true);
      const ok = await flush();
      if (!ok) {
        setWaiting(false);
        return;
      }
    }
    router.push("/patterns");
  }

  return (
    <Button
      type="button"
      variant="outline"
      disabled={waiting}
      onClick={() => void goBack()}
      className="h-11 shrink-0 gap-2 px-3 text-base"
    >
      <PendingIcon pending={waiting} icon={ArrowLeft01Icon} />
      {t("editor.page.back")}
    </Button>
  );
}
