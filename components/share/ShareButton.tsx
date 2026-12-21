"use client";

import { Share08Icon } from "@hugeicons/core-free-icons";
import { useState } from "react";
import { PendingIcon } from "@/components/dashboard/PendingIcon";
import { Button } from "@/components/ui/button";
import type { AutosaveStatus } from "@/lib/hooks/useAutosave";
import { t } from "@/lib/i18n";
import type { ShareState } from "@/lib/pattern/share";
import { ShareDialog } from "./ShareDialog";

type Props = {
  id: string;
  title: string;
  share: ShareState;
  onShareChange: (state: ShareState) => void;
  status: AutosaveStatus;
  flush: () => Promise<boolean>;
};

/** D6: saves any pending change first (like Back), then opens the Share sheet; a failed save shows a warning there. */
export function ShareButton({ id, title, share, onShareChange, status, flush }: Props) {
  const [open, setOpen] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [unsaved, setUnsaved] = useState(false);

  async function openSheet() {
    let saved = true;
    if (status !== "saved") {
      setWaiting(true);
      saved = await flush();
      setWaiting(false);
    }
    setUnsaved(!saved);
    setOpen(true);
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        disabled={waiting}
        onClick={() => void openSheet()}
        className="h-11 shrink-0 gap-2 px-3 text-base sm:px-4"
      >
        <PendingIcon pending={waiting} icon={Share08Icon} />
        {t("share.button")}
      </Button>
      <ShareDialog
        id={id}
        title={title}
        share={share}
        onShareChange={onShareChange}
        unsaved={unsaved}
        open={open}
        onOpenChange={setOpen}
      />
    </>
  );
}
