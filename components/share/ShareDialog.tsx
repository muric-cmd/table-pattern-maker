"use client";

import { Alert02Icon, Cancel01Icon, Copy01Icon, RefreshIcon, Share08Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useId, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { toast } from "sonner";
import {
  regenerateLink,
  setSharing,
  setShowNotes,
  type ShareError,
  type ShareResult,
} from "@/app/patterns/[id]/share-actions";
import { PendingIcon } from "@/components/dashboard/PendingIcon";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerClose, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { t, type MessageKey } from "@/lib/i18n";
import { shareUrl, type ShareState } from "@/lib/pattern/share";

type Props = {
  id: string;
  title: string;
  share: ShareState;
  onShareChange: (state: ShareState) => void;
  /** D6: the save before opening failed, so viewers won't see the latest changes. */
  unsaved: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

type Pending = "link" | "notes" | "regenerate";
type Confirm = "off" | "regenerate" | null;

const ERROR_TOAST: Record<ShareError, MessageKey> = {
  auth: "share.error.signedOut",
  notFound: "save.gone",
  invalid: "share.error.failed",
  server: "share.error.failed",
};

// Same sizing as the Export sheet: Base UI sets these through classes, inline values win.
const BOTTOM_SHEET = {
  "--drawer-inset": "0px",
  "--drawer-content-max-height": "85dvh",
} as CSSProperties;

const noSubscribe = () => () => {};

/** Whether the browser has a native share sheet. False on the server, so nothing changes at hydration. */
function useCanShare(): boolean {
  return useSyncExternalStore(
    noSubscribe,
    () => typeof navigator.share === "function",
    () => false,
  );
}

function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

type ConfirmProps = {
  open: boolean;
  title: MessageKey;
  body: MessageKey;
  confirm: MessageKey;
  onCancel: () => void;
  onConfirm: () => void;
};

/** D3: turning off and making a new link both ask first. Cancel has the default focus and changes nothing. */
function ShareConfirm({ open, title, body, confirm, onCancel, onConfirm }: ConfirmProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  return (
    <AlertDialog open={open} onOpenChange={(next) => !next && onCancel()}>
      <AlertDialogContent initialFocus={cancelRef}>
        <AlertDialogHeader>
          <AlertDialogTitle>{t(title)}</AlertDialogTitle>
          <AlertDialogDescription className="text-base">{t(body)}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel ref={cancelRef} className="h-12 gap-2 px-5 text-base">
            <HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} className="size-5" aria-hidden />
            {t("common.cancel")}
          </AlertDialogCancel>
          <Button type="button" onClick={onConfirm} className="h-12 gap-2 px-5 text-base">
            <HugeiconsIcon icon={Tick02Icon} strokeWidth={2} className="size-5" aria-hidden />
            {t(confirm)}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** FR-16/FR-17: the Share sheet. Waits for the server before showing any change (D12). */
export function ShareDialog({ id, title, share, onShareChange, unsaved, open, onOpenChange }: Props) {
  const [pending, setPending] = useState<Pending | null>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);
  // Guards a second tap that lands before the disabled state renders.
  const busy = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const canShare = useCanShare();
  const inputId = useId();
  const notesHintId = useId();
  const url = typeof window === "undefined" ? "" : shareUrl(window.location.origin, share.shareToken);
  const disabled = pending !== null;

  async function run(kind: Pending, action: () => Promise<ShareResult>, success?: MessageKey) {
    if (busy.current) return;
    busy.current = true;
    setPending(kind);
    try {
      const result = await action();
      if (result.ok) {
        onShareChange(result.state);
        if (success) toast.success(t(success));
      } else {
        toast.error(t(ERROR_TOAST[result.reason]));
      }
    } catch {
      toast.error(t("share.error.failed"));
    } finally {
      busy.current = false;
      setPending(null);
    }
  }

  function onLinkSwitch(next: boolean) {
    if (next) void run("link", () => setSharing(id, true));
    else setConfirm("off");
  }

  function selectLink() {
    inputRef.current?.focus();
    inputRef.current?.select();
  }

  async function copy() {
    try {
      if (typeof navigator.clipboard?.writeText !== "function") throw new Error("No clipboard");
      await navigator.clipboard.writeText(url);
      toast.success(t("share.copied"));
    } catch {
      selectLink();
      toast.error(t("share.copyFailed"));
    }
  }

  async function nativeShare() {
    try {
      await navigator.share({ title, url });
    } catch (error) {
      if (!isAbort(error)) toast.error(t("share.copyFailed"));
    }
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange} showSwipeHandle>
      <DrawerContent style={BOTTOM_SHEET} className="rounded-b-none sm:mx-auto sm:max-w-lg">
        <div className="flex shrink-0 items-start gap-3 px-4 pt-2">
          <div className="min-w-0 flex-1">
            <DrawerTitle className="text-lg font-semibold">{t("share.title")}</DrawerTitle>
          </div>
          <DrawerClose render={<Button type="button" variant="outline" className="h-11 gap-1.5 px-4 text-base" />}>
            <HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} className="size-5" aria-hidden />
            {t("share.close")}
          </DrawerClose>
        </div>
        <div className="flex flex-col gap-4 overflow-y-auto px-4 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
          {unsaved && (
            <p className="flex items-start gap-2 text-sm text-muted-foreground">
              <HugeiconsIcon icon={Alert02Icon} strokeWidth={2} className="size-5 shrink-0" aria-hidden />
              {t("share.unsaved")}
            </p>
          )}
          <div>
            <label className="flex min-h-11 items-center justify-between gap-3 text-base font-medium">
              {t("share.linkSwitch")}
              <span className="flex items-center gap-2">
                <PendingIcon pending={pending === "link"} />
                <Switch
                  checked={share.shareEnabled}
                  onCheckedChange={onLinkSwitch}
                  disabled={disabled}
                />
              </span>
            </label>
            {/* The sheet's description is the link hint itself. */}
            <DrawerDescription className="text-sm text-muted-foreground">{t("share.linkHint")}</DrawerDescription>
          </div>
          {share.shareEnabled && (
            <>
              <div className="flex flex-col gap-2">
                <label htmlFor={inputId} className="text-sm font-medium">
                  {t("share.linkLabel")}
                </label>
                <Input
                  ref={inputRef}
                  id={inputId}
                  readOnly
                  value={url}
                  onFocus={(event) => event.currentTarget.select()}
                  className="h-11 text-base md:text-base"
                />
                <Button
                  type="button"
                  disabled={disabled}
                  onClick={() => void copy()}
                  className="h-12 w-full gap-2 text-base"
                >
                  <HugeiconsIcon icon={Copy01Icon} strokeWidth={2} className="size-5" aria-hidden />
                  {t("share.copy")}
                </Button>
                {canShare && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={disabled}
                    onClick={() => void nativeShare()}
                    className="h-11 w-full gap-2 text-base"
                  >
                    <HugeiconsIcon icon={Share08Icon} strokeWidth={2} className="size-5" aria-hidden />
                    {t("share.native")}
                  </Button>
                )}
              </div>
              <div>
                <label className="flex min-h-11 items-center justify-between gap-3 text-base font-medium">
                  {t("share.notesSwitch")}
                  <span className="flex items-center gap-2">
                    <PendingIcon pending={pending === "notes"} />
                    <Switch
                      checked={share.showNotes}
                      onCheckedChange={(next) => void run("notes", () => setShowNotes(id, next))}
                      disabled={disabled}
                      aria-describedby={notesHintId}
                    />
                  </span>
                </label>
                <p id={notesHintId} className="text-sm text-muted-foreground">
                  {t("share.notesHint")}
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                disabled={disabled}
                onClick={() => setConfirm("regenerate")}
                className="h-11 w-full gap-2 text-base"
              >
                <PendingIcon pending={pending === "regenerate"} icon={RefreshIcon} />
                {t("share.regenerate")}
              </Button>
            </>
          )}
        </div>
        <ShareConfirm
          open={confirm === "off"}
          title="share.off.title"
          body="share.off.body"
          confirm="share.off.confirm"
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            setConfirm(null);
            void run("link", () => setSharing(id, false), "share.turnedOff");
          }}
        />
        <ShareConfirm
          open={confirm === "regenerate"}
          title="share.regenerate.title"
          body="share.regenerate.body"
          confirm="share.regenerate.confirm"
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            setConfirm(null);
            void run("regenerate", () => regenerateLink(id), "share.regenerated");
          }}
        />
      </DrawerContent>
    </Drawer>
  );
}
