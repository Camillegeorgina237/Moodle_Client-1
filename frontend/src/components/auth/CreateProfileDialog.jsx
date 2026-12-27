import { useMemo, useState } from "react";
import { AlertCircle, Eye, EyeOff, Info, Loader2, CheckCircle2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/AuthContext";
import { errorText } from "@/utils/errors";

const INITIAL_FORM = {
  username: "",
  email: "",
  moodlePassword: "",
  localPassword: "",
  confirmLocalPassword: "",
};

export default function CreateProfileDialog({ open, onOpenChange, onSuccess }) {
  const { createProfile } = useAuth();
  const { t } = useTranslation();
  const [form, setForm] = useState(INITIAL_FORM);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [showServerPassword, setShowServerPassword] = useState(false);
  const [showLocalPassword, setShowLocalPassword] = useState(false);

  // Réinitialise le formulaire à chaque ouverture (pattern React « ajuster
  // l'état quand une prop change », sans effet ni rendu en cascade).
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setForm(INITIAL_FORM);
      setError("");
      setSuccess(false);
      setShowServerPassword(false);
      setShowLocalPassword(false);
    }
  }

  const passwordsMatch = form.localPassword === form.confirmLocalPassword;

  const canSubmit = useMemo(() => {
    return (
      form.username.trim() &&
      form.email.trim() &&
      form.moodlePassword.trim() &&
      form.localPassword.trim().length >= 8 &&
      passwordsMatch
    );
  }, [form, passwordsMatch]);

  const update = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (error) setError("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!canSubmit) {
      setError(t("createProfile.incomplete"));
      return;
    }

    setIsLoading(true);
    try {
      await createProfile({
        username: form.username,
        email: form.email,
        moodlePassword: form.moodlePassword,
        localPassword: form.localPassword,
        confirmLocalPassword: form.confirmLocalPassword,
      });

      setIsLoading(false);
      setSuccess(true);
      setTimeout(() => {
        onSuccess?.();
      }, 1000);
    } catch (err) {
      setIsLoading(false);
      setError(err?.status === 409 ? t("createProfile.exists") : errorText(err));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("createProfile.title")}</DialogTitle>
          <DialogDescription>{t("createProfile.description")}</DialogDescription>
        </DialogHeader>

        {/* {!isOnline && (
          <div className="flex items-start gap-3 rounded-lg border border-warning/30 bg-warning/10 p-3 text-sm">
            <WifiOff className="mt-0.5 h-4 w-4 text-warning" />
            <div className="text-warning">
              Creation impossible hors ligne. Reconnectez-vous a internet.
            </div>
          </div>
        )} */}

        {success ? (
          <div className="flex flex-col items-center gap-3 py-8 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-success/15 text-success">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <h3 className="text-lg font-semibold">{t("createProfile.success")}</h3>
            <p className="text-sm text-muted-foreground">{t("createProfile.successHint")}</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-3 rounded-xl border border-border bg-muted/40 p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <Info className="h-4 w-4" />
                <span>{t("createProfile.moodleAccount")}</span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="username">{t("register.fields.username")}</Label>
                  <Input
                    id="username"
                    value={form.username}
                    onChange={(e) => update("username", e.target.value)}
                    placeholder={t("createProfile.usernamePlaceholder")}
                    disabled={isLoading}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="email">{t("createProfile.email")}</Label>
                  <Input
                    id="email"
                    type="email"
                    value={form.email}
                    onChange={(e) => update("email", e.target.value)}
                    placeholder={t("createProfile.emailPlaceholder")}
                    disabled={isLoading}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="moodlePassword">{t("createProfile.moodlePassword")}</Label>
                <div className="relative">
                  <Input
                    id="moodlePassword"
                    type={showServerPassword ? "text" : "password"}
                    value={form.moodlePassword}
                    onChange={(e) => update("moodlePassword", e.target.value)}
                    placeholder={t("register.fields.holderMoodle")}
                    className="pr-10"
                    disabled={isLoading}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="absolute right-1 top-1/2 h-8 w-8 -translate-y-1/2 p-0"
                    aria-label={t(showServerPassword ? "common.hidePassword" : "common.showPassword")} onClick={() => setShowServerPassword((prev) => !prev)}
                    disabled={isLoading}
                  >
                    {showServerPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </Button>
                </div>
              </div>
            </div>

            <div className="space-y-3 rounded-xl border border-border bg-muted/40 p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <Info className="h-4 w-4" />
                <span>{t("createProfile.localSecurity")}</span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="localPassword">{t("createProfile.localPassword")}</Label>
                  <div className="relative">
                    <Input
                      id="localPassword"
                      type={showLocalPassword ? "text" : "password"}
                      value={form.localPassword}
                      onChange={(e) => update("localPassword", e.target.value)}
                      placeholder={t("createProfile.minChars")}
                      className="pr-10"
                      disabled={isLoading}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="absolute right-1 top-1/2 h-8 w-8 -translate-y-1/2 p-0"
                      aria-label={t(showLocalPassword ? "common.hidePassword" : "common.showPassword")} onClick={() => setShowLocalPassword((prev) => !prev)}
                      disabled={isLoading}
                    >
                      {showLocalPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </Button>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="confirmLocalPassword">{t("createProfile.confirm")}</Label>
                  <Input
                    id="confirmLocalPassword"
                    type={showLocalPassword ? "text" : "password"}
                    value={form.confirmLocalPassword}
                    onChange={(e) => update("confirmLocalPassword", e.target.value)}
                    placeholder={t("createProfile.confirmPlaceholder")}
                    className={!passwordsMatch && form.confirmLocalPassword ? "border-destructive focus-visible:ring-destructive" : ""}
                    disabled={isLoading}
                  />
                  {!passwordsMatch && form.confirmLocalPassword && (
                    <p className="text-xs text-destructive">{t("createProfile.mismatch")}</p>
                  )}
                </div>
              </div>
            </div>

            {error && (
              <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
                <AlertCircle className="h-4 w-4" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <Button type="button" variant="outline" className="sm:flex-1" onClick={() => onOpenChange(false)} disabled={isLoading}>
                {t("common.cancel")}
              </Button>
              <Button type="submit" className="sm:flex-1" disabled={isLoading || !canSubmit}>
                {isLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {t("createProfile.creating")}
                  </>
                ) : (
                  t("createProfile.submit")
                )}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
