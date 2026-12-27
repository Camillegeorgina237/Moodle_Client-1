// Traduit une erreur (de l'API ou du navigateur) en phrases pour l'utilisateur :
//   reason : ce qui s'est passé (« Le serveur local ne répond pas »)
//   hint   : ce qu'il peut faire (« Relancez Moodle Client, puis réessayez. »)
// Les écrans ajoutent le contexte (« Le fichier n'a pas pu être téléchargé »).
//
// Le message brut du backend (souvent en anglais ou technique) n'est jamais montré :
// il part dans la console pour le débogage.
import { toast } from "sonner";
import i18n from "@/i18n";

const t = (key, options) => i18n.t(key, options);

/** Type d'erreur, pour choisir le texte et l'icône */
export function errorKind(error) {
  const status = error?.status ?? null;
  const data = error?.data ?? {};
  if (status === 0) return "serverDown"; // fetch impossible : l'API locale ne répond pas
  if (status === 408) return "timeout";
  if (data.code === "PROFILE_DB_UNAVAILABLE") return "profileUnavailable";
  if (data.code === "NOT_DOWNLOADED") return "notDownloaded";
  if (data.code === "FILE_UNREADABLE") return "fileUnreadable";
  if (data.errorcode === "invalidlogin") return "moodleCredentials"; // identifiants Moodle refusés
  if (status === 401 && data.errorcode) return "moodleToken";
  if (status === 401) return "sessionExpired";
  if (status === 403) return "forbidden";
  if (status === 404) return "notFound";
  if (status === 409) return "conflict";
  if (status === 413) return "tooLarge";
  if (status === 415) return "badType";
  if (status === 429) return "tooManyAttempts";
  if (status === 502) return "moodleError";
  if (status === 503) return "moodleUnreachable";
  if (status === 400 || status === 422) return "invalid";
  if (status >= 500) return "server";
  return "unknown";
}

// Erreur levée par le front lui-même (ex. « Ajoutez au moins un fichier ») : son texte est
// déjà écrit pour l'utilisateur. Les erreurs de programmation restent génériques.
const isOwnMessage = (error) =>
  !error?.isApiError && typeof error?.message === "string" && error.message.trim() !== "" &&
  !(error instanceof TypeError || error instanceof ReferenceError || error instanceof SyntaxError);

/** { kind, reason, hint } dans la langue de l'interface */
export function describeError(error) {
  if (isOwnMessage(error)) return { kind: "custom", reason: error.message.replace(/\.$/, ""), hint: "" };
  const kind = errorKind(error);
  return {
    kind,
    reason: t(`errors.${kind}.reason`),
    hint: t(`errors.${kind}.hint`),
  };
}

/** Une seule phrase, pour un message dans un formulaire */
export function errorText(error) {
  const { reason, hint } = describeError(error);
  return hint ? `${reason}. ${hint}` : `${reason}.`;
}

/**
 * Toast d'erreur. Avec un contexte, il sert de titre et la cause passe en description :
 *   notifyError(err, "Le fichier n'a pas pu être téléchargé")
 */
export function notifyError(error, context) {
  if (error) console.error(context ?? "[erreur]", error);
  const { reason, hint } = describeError(error);
  return context
    ? toast.error(context, { description: hint ? `${reason}. ${hint}` : `${reason}.` })
    : toast.error(reason, hint ? { description: hint } : undefined);
}
