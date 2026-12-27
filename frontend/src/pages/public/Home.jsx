import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowRight, CalendarClock, Check, CheckCircle2, CloudDownload, FileText, PenLine, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import MainLogo from "@/components/custom/MainLogo";
import ThemePicker from "@/components/simple/ThemePicker";
import LanguagePicker from "@/components/simple/LanguagePicker";
import StudentDesk from "@/components/illustrations/StudentDesk";

const WHY = [
  { key: "c1", Icon: CloudDownload },
  { key: "c2", Icon: PenLine },
  { key: "c3", Icon: RefreshCw },
];

// Bloc deux colonnes : visuel d'un côté, texte + liste cochée + bouton de l'autre
function Feature({ section, visual, reverse = false }) {
  const { t } = useTranslation();
  return (
    <section className="max-w-6xl mx-auto px-5 sm:px-8 pt-16 sm:pt-20">
      <div className="grid items-center gap-10 md:grid-cols-2 md:gap-16">
        <div className={reverse ? "md:order-2" : ""}>{visual}</div>
        <div>
          <span className="inline-flex rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-foreground ring-1 ring-primary/15">
            {t(`home.${section}.badge`)}
          </span>
          <h2 className="mt-4 text-2xl sm:text-3xl font-black tracking-tight text-balance">{t(`home.${section}.title`)}</h2>
          <p className="mt-4 text-muted-foreground leading-relaxed">{t(`home.${section}.desc`)}</p>
          <ul className="mt-6 space-y-3">
            {["f1", "f2", "f3"].map((f) => (
              <li key={f} className="flex items-center gap-3 text-sm">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                {t(`home.${section}.${f}`)}
              </li>
            ))}
          </ul>
          <Button size="lg" className="mt-8 h-11 px-6 rounded-full font-semibold gap-2" asChild>
            <Link to="/login">
              {t("home.ctaStart")}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
}

// Petits visuels d'interface (dessinés en HTML, pas des captures)
function MockFrame({ children }) {
  return (
    <div className="relative rounded-[2rem] bg-accent/70 p-6 sm:p-10">
      <div className="rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-xl">{children}</div>
    </div>
  );
}

function AssignmentMock({ t }) {
  return (
    <MockFrame>
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground">
          <FileText className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="font-bold leading-snug">{t("home.mock.assignment")}</p>
          <p className="text-xs text-muted-foreground">{t("home.mock.course")}</p>
        </div>
      </div>
      <div className="mt-5 flex flex-wrap gap-2 text-xs font-semibold">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-2.5 py-1 text-amber-800 dark:text-amber-300">
          <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
          {t("home.mock.due")}
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-1 text-emerald-800 dark:text-emerald-300">
          <Check className="h-3.5 w-3.5" aria-hidden="true" />
          {t("home.mock.draft")}
        </span>
      </div>
      <div className="mt-5 space-y-2" aria-hidden="true">
        <span className="block h-2.5 w-full rounded-full bg-muted" />
        <span className="block h-2.5 w-11/12 rounded-full bg-muted" />
        <span className="block h-2.5 w-4/5 rounded-full bg-muted" />
        <span className="block h-2.5 w-2/5 rounded-full bg-muted" />
      </div>
      <div className="mt-6">
        <div className="flex justify-between text-xs text-muted-foreground">
          <span>{t("home.mock.progress")}</span>
          <span>60 %</span>
        </div>
        <div className="mt-1.5 h-1.5 rounded-full bg-muted overflow-hidden">
          <div className="h-full w-[60%] rounded-full bg-primary" />
        </div>
      </div>
    </MockFrame>
  );
}

function GradebookMock({ t }) {
  const rows = [
    { name: "Amina T.", grade: "16,5", ok: true },
    { name: "Brice N.", grade: "14", ok: true },
    { name: "Léa N.", grade: "—", ok: false },
    { name: "Yannick M.", grade: "12", ok: true },
  ];
  return (
    <MockFrame>
      <p className="font-bold">{t("home.mock.gradebook")}</p>
      <p className="text-xs text-muted-foreground">{t("home.mock.assignment")}</p>
      <table className="mt-4 w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-muted-foreground">
            <th className="pb-2 font-medium">{t("home.mock.student")}</th>
            <th className="pb-2 font-medium" />
            <th className="pb-2 font-medium text-right">{t("home.mock.grade")}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((r) => (
            <tr key={r.name}>
              <td className="py-2.5 font-medium">{r.name}</td>
              <td className="py-2.5">
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${r.ok ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300" : "bg-muted text-muted-foreground"}`}>
                  {r.ok ? t("home.mock.submitted") : t("home.mock.waiting")}
                </span>
              </td>
              <td className="py-2.5 text-right font-semibold tabular-nums">{r.grade}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </MockFrame>
  );
}

function Home() {
  const { t } = useTranslation();

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Bandeau orange : texte d'un côté, illustration de l'autre */}
      <header className="orange-banner banner-glow rounded-b-[2rem] sm:rounded-b-[3rem]">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between">
          <div className="rounded-xl bg-card px-2 py-1.5">
            <MainLogo size={24} />
          </div>
          <div className="flex items-center gap-1">
            <ThemePicker />
            <LanguagePicker />
          </div>
        </div>

        <div className="max-w-6xl mx-auto px-5 sm:px-8 pt-6 sm:pt-10 pb-10 sm:pb-14 grid items-center gap-8 lg:gap-12 lg:grid-cols-2">
          <div>
            <h1 className="text-4xl sm:text-5xl lg:text-[3.5rem] font-black leading-[1.05] tracking-tight text-balance">
              {t("home.title")}
            </h1>
            <p className="mt-5 max-w-xl text-base sm:text-lg leading-relaxed text-pretty">{t("home.subtitle")}</p>
            <Button size="lg" className="mt-8 h-12 px-8 rounded-full font-semibold bg-card text-foreground shadow-md hover:bg-muted" asChild>
              <Link to="/login">{t("home.ctaStart")}</Link>
            </Button>
          </div>
          <StudentDesk className="w-full max-w-xl mx-auto h-auto drop-shadow-[0_18px_30px_rgba(80,30,0,0.18)]" />
        </div>
      </header>

      <main>
        {/* Pourquoi : trois cartes centrées, comme sur la première version de l'accueil */}
        <section className="max-w-6xl mx-auto px-5 sm:px-8 pt-16 sm:pt-20">
          <div className="text-center max-w-2xl mx-auto">
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight">{t("home.whyTitle")}</h2>
            <p className="mt-3 text-muted-foreground">{t("home.whySubtitle")}</p>
          </div>
          <div className="mt-12 grid gap-5 md:grid-cols-3">
            {WHY.map(({ key, Icon }) => (
              <div key={key} className="rounded-2xl border border-border bg-card px-7 py-8 text-center shadow-sm transition-shadow hover:shadow-md">
                <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-accent text-accent-foreground ring-1 ring-primary/15">
                  <Icon className="h-6 w-6" aria-hidden="true" />
                </span>
                <h3 className="mt-5 font-bold">{t(`home.why.${key}Title`)}</h3>
                <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{t(`home.why.${key}Desc`)}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Étudiants puis enseignants : visuel et texte, en alternance */}
        <Feature section="students" visual={<AssignmentMock t={t} />} />
        <Feature section="teachers" visual={<GradebookMock t={t} />} reverse />

        {/* Dernier appel */}
        <section className="max-w-6xl mx-auto px-5 sm:px-8 py-16 sm:py-20">
          <div className="orange-banner rounded-[2rem] px-6 py-10 sm:px-12 sm:py-12 flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div className="max-w-xl">
              <h2 className="text-2xl sm:text-3xl font-black tracking-tight">{t("home.ctaTitle")}</h2>
              <p className="mt-2 leading-relaxed">{t("home.ctaDesc")}</p>
            </div>
            <Button size="lg" className="h-12 px-8 rounded-full font-semibold bg-card text-foreground shadow-md hover:bg-muted shrink-0" asChild>
              <Link to="/login">{t("home.ctaStart")}</Link>
            </Button>
          </div>
        </section>
      </main>
    </div>
  );
}

export default Home;
