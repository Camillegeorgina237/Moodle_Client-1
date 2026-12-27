import { useTranslation } from "react-i18next";

/**
 * Chargement d'une page (code de la page pas encore téléchargé, session en cours de
 * vérification) : une fine barre en haut plutôt qu'un spinner plein écran. Rien ne
 * clignote quand le chargement est rapide (la barre n'apparaît qu'après 150 ms).
 */
export default function RouteLoading() {
  const { t } = useTranslation();
  return (
    <div role="status" className="fixed inset-x-0 top-0 z-[60] h-0.5 overflow-hidden">
      <div className="route-loading-bar h-full w-1/3 bg-primary" />
      <span className="sr-only">{t("pageLoader.text")}</span>
    </div>
  );
}
