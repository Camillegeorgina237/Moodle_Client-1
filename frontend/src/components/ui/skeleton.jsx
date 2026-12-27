import { cn } from "@/lib/utils";

/** Bloc gris qui a la forme du contenu en cours de chargement */
function Skeleton({ className, ...props }) {
  return <div data-slot="skeleton" aria-hidden="true" className={cn("skeleton rounded-md bg-muted", className)} {...props} />;
}

export { Skeleton };
