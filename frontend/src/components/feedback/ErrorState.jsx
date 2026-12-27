import { useTranslation } from "react-i18next";
import { AlertTriangle, CloudOff, Lock, RefreshCw, SearchX, ServerOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { describeError } from "@/utils/errors";

const ICONS = {
  serverDown: ServerOff,
  moodleUnreachable: CloudOff,
  timeout: CloudOff,
  sessionExpired: Lock,
  forbidden: Lock,
  moodleToken: Lock,
  notFound: SearchX,
};

/**
 * Erreur affichée à la place du contenu d'une page ou d'un bloc.
 * title : ce qui n'a pas pu se faire (« Les cours n'ont pas pu être chargés »).
 * La cause et l'action à faire viennent de describeError(error).
 */
export default function ErrorState({ error, title, onRetry, compact = false, className = "" }) {
  const { t } = useTranslation();
  const { kind, reason, hint } = describeError(error);
  const Icon = ICONS[kind] ?? AlertTriangle;

  return (
    <div
      role="alert"
      className={`mx-auto flex max-w-md flex-col items-center text-center ${compact ? "py-8" : "py-16 sm:py-20"} px-4 ${className}`}
    >
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-destructive/25 bg-destructive/10 text-destructive">
        <Icon className="h-6 w-6" aria-hidden="true" />
      </div>
      <h2 className="text-lg font-semibold text-foreground text-balance">{title ?? reason}</h2>
      <p className="mt-1.5 text-sm text-muted-foreground text-pretty">
        {title ? (hint ? `${reason}. ${hint}` : `${reason}.`) : hint}
      </p>
      {onRetry && (
        <Button variant="outline" onClick={onRetry} className="mt-5 gap-2">
          <RefreshCw className="h-4 w-4" />
          {t("common.retry")}
        </Button>
      )}
    </div>
  );
}
