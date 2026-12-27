import RouteLoading from "@/components/feedback/RouteLoading";

/** Chargement global (vérification de la session, code d'une page publique) */
function PageLoader() {
  return (
    <div className="fixed inset-0 z-50 bg-background">
      <RouteLoading />
    </div>
  );
}

export default PageLoader;
