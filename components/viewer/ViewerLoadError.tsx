import { t, type MessageKey } from "@/lib/i18n";

type Props = { message?: Extract<MessageKey, "viewer.loadError" | "viewer.notFound"> };

/** FR-18: a plain message for viewers, with no sign-in button and no link into the app. */
export function ViewerLoadError({ message = "viewer.loadError" }: Props) {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-start gap-2 p-6">
      <p role="alert" className="text-lg">
        {t(message)}
      </p>
      {message === "viewer.notFound" && <p className="text-base text-muted-foreground">{t("viewer.notFoundHint")}</p>}
    </main>
  );
}
