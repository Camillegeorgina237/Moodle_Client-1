import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { CheckCircle2, ClipboardList, CloudDownload, CloudOff, PenLine, RefreshCw } from "lucide-react";
import MainLogo from "@/components/custom/MainLogo";
import ThemePicker from "@/components/simple/ThemePicker";
import LanguagePicker from "@/components/simple/LanguagePicker";

const FEATURES = [
  { key: "c1", Icon: ClipboardList },
  { key: "c2", Icon: CloudDownload },
  { key: "c3", Icon: RefreshCw },
];

const STEPS = ["s1", "s2", "s3"];

// Aperçu de l'application, dessiné en HTML/CSS (rien à télécharger) :
// le moment propre à ce produit, travailler hors ligne avec des changements en attente.
function AppPreview({ t }) {
  const courses = [
    { code: "MATH-301", hue: "bg-sky-500/15 text-sky-700 dark:text-sky-300", offline: true },
    { code: "RES-302", hue: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300", offline: true },
    { code: "BD-303", hue: "bg-violet-500/15 text-violet-700 dark:text-violet-300", offline: false },
  ];
  return (
    <div className="relative mx-auto w-full max-w-md" aria-hidden="true">
      <div className="rounded-2xl bg-card text-foreground shadow-2xl ring-1 ring-black/5 dark:ring-white/10 overflow-hidden">
        {/* barre de fenêtre */}
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 h-11">
          <div className="flex gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-muted-foreground/25" />
            <span className="h-2.5 w-2.5 rounded-full bg-muted-foreground/25" />
            <span className="h-2.5 w-2.5 rounded-full bg-muted-foreground/25" />
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
            <CloudOff className="h-3.5 w-3.5" />
            {t("home.previewOffline")}
          </span>
        </div>

        <div className="p-4 space-y-3">
          <p className="text-sm font-bold">{t("home.previewCourses")}</p>
          {courses.map((c) => (
            <div key={c.code} className="flex items-center gap-3 rounded-xl border border-border p-2.5">
              <span className={`flex h-10 w-[4.75rem] shrink-0 items-center justify-center whitespace-nowrap rounded-lg text-[11px] font-black ${c.hue}`}>{c.code}</span>
              <div className="min-w-0 flex-1 space-y-1.5">
                <span className="block h-2 w-3/4 rounded-full bg-muted-foreground/20" />
                <span className="block h-2 w-1/2 rounded-full bg-muted-foreground/12" />
              </div>
              {c.offline && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />}
            </div>
          ))}
          <div className="flex items-center gap-3 rounded-xl bg-accent p-2.5 text-accent-foreground">
            <PenLine className="h-4 w-4 shrink-0" />
            <span className="text-xs font-semibold">{t("home.previewDraft")}</span>
          </div>
        </div>
      </div>

      {/* pastille flottante : la synchro en attente */}
      <div className="absolute -bottom-5 -left-3 sm:-left-8 flex items-center gap-2 rounded-xl bg-card px-3.5 py-2.5 text-xs font-semibold text-foreground shadow-xl ring-1 ring-black/5 dark:ring-white/10">
        <RefreshCw className="h-4 w-4 text-primary" />
        {t("home.previewPending")}
      </div>
    </div>
  );
}

function Home() {
  const { t } = useTranslation();

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Bandeau orange : même identité que l'écran de connexion et les pages de l'application */}
      <header className="orange-banner banner-glow rounded-b-[2rem] sm:rounded-b-[3rem]">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between">
          <div className="rounded-xl bg-card px-2 py-1.5 shadow-sm">
            <MainLogo size={24} />
          </div>
          <div className="flex items-center gap-1 rounded-full bg-white/20 px-1.5 py-1">
            <ThemePicker />
            <LanguagePicker />
          </div>
        </div>

        <section className="max-w-6xl mx-auto px-5 sm:px-8 pt-10 sm:pt-14 pb-28 sm:pb-32 grid items-center gap-14 lg:grid-cols-[1.1fr_1fr]">
          <div>
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black leading-[1.05] tracking-tight text-balance">
              {t("home.title")}
            </h1>
            <p className="mt-5 text-base sm:text-lg leading-relaxed max-w-xl opacity-90 text-pretty">{t("home.subtitle")}</p>
            <div className="mt-8 flex flex-col sm:flex-row gap-3">
              <Button size="lg" className="h-12 px-7 rounded-full font-semibold bg-card text-foreground shadow-md hover:bg-muted" asChild>
                <Link to="/login">{t("home.ctaStart")}</Link>
              </Button>
              <Button size="lg" variant="ghost" className="h-12 px-7 rounded-full font-semibold bg-white/20 text-inherit hover:bg-white/30 hover:text-inherit" asChild>
                <a href="#etapes">{t("home.ctaHow")}</a>
              </Button>
            </div>
          </div>
          <AppPreview t={t} />
        </section>
      </header>

      <main>
        {/* Points forts : cartes qui chevauchent le bandeau, comme dans l'application */}
        <section className="relative z-10 max-w-6xl mx-auto px-5 sm:px-8 -mt-16">
          <div className="grid gap-4 md:grid-cols-3">
            {FEATURES.map(({ key, Icon }) => (
              <div key={key} className="rounded-2xl border border-border bg-card p-6 shadow-lg">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent text-accent-foreground">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <h2 className="mt-4 text-lg font-bold">{t(`home.cards.${key}Title`)}</h2>
                <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed">{t(`home.cards.${key}Desc`)}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Étapes : c'est une vraie séquence, d'où la numérotation */}
        <section id="etapes" className="max-w-6xl mx-auto px-5 sm:px-8 py-20 sm:py-24 scroll-mt-6">
          <h2 className="text-2xl sm:text-3xl font-black tracking-tight">{t("home.stepsTitle")}</h2>
          <ol className="mt-10 grid gap-8 md:grid-cols-3">
            {STEPS.map((key, i) => (
              <li key={key} className="relative">
                <div className="flex items-center gap-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground font-black">{i + 1}</span>
                  {i < STEPS.length - 1 && <span className="hidden md:block h-px flex-1 bg-border" aria-hidden="true" />}
                </div>
                <h3 className="mt-4 font-bold">{t(`home.steps.${key}Title`)}</h3>
                <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed max-w-xs">{t(`home.steps.${key}Desc`)}</p>
              </li>
            ))}
          </ol>
          <Button size="lg" className="mt-12 h-12 px-7 rounded-full font-semibold" asChild>
            <Link to="/login">{t("home.ctaStart")}</Link>
          </Button>
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-6 text-sm text-muted-foreground">{t("home.footer")}</div>
      </footer>
    </div>
  );
}

export default Home;
