import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { ClipboardList, CloudDownload, RefreshCw } from "lucide-react";
import MainLogo from "@/components/custom/MainLogo";
import ThemePicker from "@/components/simple/ThemePicker";
import LanguagePicker from "@/components/simple/LanguagePicker";

const FEATURES = [
  { key: "c1", Icon: ClipboardList },
  { key: "c2", Icon: CloudDownload },
  { key: "c3", Icon: RefreshCw },
];

function Home() {
  const { t } = useTranslation();

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="max-w-5xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between">
        <MainLogo size={26} />
        <div className="flex items-center gap-1">
          <ThemePicker />
          <LanguagePicker />
        </div>
      </header>

      <main>
        <section className="max-w-5xl mx-auto px-4 sm:px-8 py-16 sm:py-24">
          <h1 className="text-4xl sm:text-5xl md:text-6xl font-black leading-[1.1] tracking-tight max-w-3xl">
            {t("home.title")}
          </h1>
          <p className="mt-6 text-lg text-muted-foreground leading-relaxed max-w-xl">{t("home.subtitle")}</p>
          <Button size="lg" className="mt-10 h-12 px-8 rounded-xl font-semibold" asChild>
            <Link to="/login">{t("home.ctaStart")}</Link>
          </Button>
        </section>

        <section className="bg-card border-y border-border">
          <div className="max-w-5xl mx-auto px-4 sm:px-8 py-14 grid gap-10 md:grid-cols-3">
            {FEATURES.map((feature) => (
              <div key={feature.key}>
                <feature.Icon className="w-7 h-7 text-primary" aria-hidden="true" />
                <h2 className="mt-4 text-lg font-bold">{t(`home.cards.${feature.key}Title`)}</h2>
                <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{t(`home.cards.${feature.key}Desc`)}</p>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}

export default Home;
