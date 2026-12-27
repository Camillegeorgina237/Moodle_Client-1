import { ArrowLeft } from "lucide-react";

/**
 * En-tête commun des pages de l'application : titre, sous-titre et actions à droite,
 * avec un lien de retour optionnel au-dessus (back = { label, onClick }).
 * Volontairement sobre (encre sur la surface de la page) : l'orange est réservé
 * aux actions et aux repères, pas aux décors.
 */
export default function PageHeader({ title, subtitle, actions, back, children, width = "max-w-5xl" }) {
  return (
    <header className="border-b border-border bg-card">
      <div className={`${width} mx-auto px-4 sm:px-6 lg:px-8 ${back ? "pt-4 sm:pt-5" : "pt-6 sm:pt-8"} pb-5 sm:pb-6`}>
        {back && (
          <button
            type="button"
            onClick={back.onClick}
            className="-ml-1 mb-3 inline-flex items-center gap-1.5 rounded-md px-1 py-0.5 text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            {back.label}
          </button>
        )}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <h1 className="text-[1.75rem] leading-tight sm:text-4xl font-bold tracking-tight text-foreground text-balance">
              {title}
            </h1>
            {subtitle && (
              <p className="mt-1.5 max-w-2xl text-sm sm:text-base text-muted-foreground text-pretty">{subtitle}</p>
            )}
          </div>
          {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
        </div>
        {children}
      </div>
    </header>
  );
}
