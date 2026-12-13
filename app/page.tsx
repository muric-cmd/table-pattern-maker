import { t } from "@/lib/i18n";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
      <h1 className="font-heading text-3xl font-semibold">{t("app.name")}</h1>
      <p className="max-w-sm text-lg text-muted-foreground">{t("home.tagline")}</p>
    </main>
  );
}
