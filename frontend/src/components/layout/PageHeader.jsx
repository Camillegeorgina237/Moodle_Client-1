/**
 * En-tête commun des pages de l'application : titre, sous-titre et actions à droite.
 * Volontairement sobre (encre sur la surface de la page) : l'orange est réservé
 * aux actions et aux repères, pas aux décors.
 */
export default function PageHeader({ title, subtitle, actions, children, width = "max-w-5xl" }) {
  return (
    <header className="border-b border-border bg-card">
      <div className={`${width} mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 pb-5 sm:pb-6`}>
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
