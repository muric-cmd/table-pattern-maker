import { ArrowLeft01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { t, type MessageKey } from "@/lib/i18n";

type Props = { message?: Extract<MessageKey, "editor.page.loadError" | "editor.page.notFound"> };

/** 006 D6/D9: a message and a way back, with no editor (so nothing can overwrite the stored doc). */
export function PatternLoadError({ message = "editor.page.loadError" }: Props) {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-start gap-6 p-6">
      <p role="alert" className="text-lg">
        {t(message)}
      </p>
      <Link href="/patterns" className={buttonVariants({ variant: "outline", className: "h-11 gap-2 px-4 text-base" })}>
        <HugeiconsIcon icon={ArrowLeft01Icon} strokeWidth={2} className="size-5" aria-hidden />
        {t("editor.page.backToVenues")}
      </Link>
    </main>
  );
}
