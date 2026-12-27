import { useEffect, useRef, useState } from "react";
import { AlertCircle, Eye, EyeOff, Loader2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/AuthContext";
import { PATHS } from "@/router/paths";
import { avatarColorFrom, initialsFrom } from "@/utils/avatar";
import { errorText } from "@/utils/errors";


export default function LoginProfileDialog({ profile, open, onOpenChange, onSuccess }) {
  const { login, isLoading } = useAuth();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [shake, setShake] = useState(false);
  const inputRef = useRef(null);

  // Réinitialise le formulaire à chaque ouverture, sans setState dans un effet.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setPassword("");
      setError("");
      setShake(false);
      setShowPassword(false);
    }
  }

  // L'effet ne sert plus qu'à donner le focus au champ (système externe : le DOM).
  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => inputRef.current?.focus(), 60);
    return () => clearTimeout(timer);
  }, [open]);

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!password.trim()) {
      setError(t("login.empty"));
      return;
    }

    try {
      await login({ username: profile.username, password });
      onSuccess?.();
      navigate(PATHS.app.dashboard, { replace: true });
    } catch (err) {
      // 401 sans code Moodle = mauvais mot de passe local ; sinon, la vraie cause
      setError(err?.status === 401 && !err?.data?.errorcode ? t("login.wrongPassword") : errorText(err));
      setShake(true);
      setTimeout(() => setShake(false), 450);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader className="text-center sm:text-center">
          <div className="mx-auto mb-2">
            <div className={`mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-linear-to-br ${avatarColorFrom(profile?.name)} shadow-sm`}>
              <span className="text-xl font-bold text-white">{initialsFrom(profile?.name)}</span>
            </div>
          </div>
          <DialogTitle className="text-xl pr-0">{profile?.name || t("nav.profile")}</DialogTitle>
          <DialogDescription>
            {t("login.text")}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="mt-3 space-y-4">
          <div className="space-y-2">
            <div className="relative">
              <Input
                ref={inputRef}
                type={showPassword ? "text" : "password"}
                placeholder="Mot de passe local"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError("");
                }}
                disabled={isLoading}
                className={`h-11 pr-10 ${shake ? "animate-shake" : ""} ${
                  error ? "border-destructive focus-visible:ring-destructive" : ""
                }`}
                autoComplete="current-password"
              />

              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="absolute right-1 top-1/2 h-8 w-8 -translate-y-1/2 p-0"
                aria-label={t(showPassword ? "common.hidePassword" : "common.showPassword")} 
                onClick={() => setShowPassword((prev) => !prev)}
                disabled={isLoading}
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4 text-muted-foreground" />
                ) : (
                  <Eye className="h-4 w-4 text-muted-foreground" />
                )}
              </Button>
            </div>

            {error && (
              <div className="flex items-center gap-2 text-sm text-destructive">
                <AlertCircle className="h-4 w-4" />
                <span>{error}</span>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <Button type="submit" disabled={isLoading || !password.trim()} className="w-full">
              {isLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {t("pageLoader.text")}...
                </>
              ) : (
                t("login.signIn")
              )}
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isLoading}
              className="w-full"
            >
              {t("common.cancel")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
