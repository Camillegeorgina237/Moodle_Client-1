import { useState, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { toast } from "sonner";
import apiClient from "@/client/apiClient";
import { ENDPOINTS } from "@/config/endpoints";
import { useAuth } from "@/hooks/useAuth";
import { notifyError } from "@/utils/errors";
import PageHeader from "@/components/layout/PageHeader";
import { avatarColorFrom } from "@/utils/avatar";

const ROLE_KEYS = { student: "nav.student", teacher: "nav.teacher", admin: "nav.admin" };

// ─── Composant : Photo de profil ─────────────────────────────────────
function PhotoProfil({ nom, photo, onPhotoChange, t }) {
  const fileRef = useRef(null);

  const initiales = nom
    .split(" ")
    .map((w) => w[0]?.toUpperCase() || "")
    .join("")
    .slice(0, 2);

  return (
    <div className="flex flex-col md:flex-row gap-4 md:gap-8">
      {/* Titre section */}
      <div className="md:w-48 md:flex-shrink-0">
        <p className="text-sm font-semibold text-foreground">{t("profilePage.photoTitle")}</p>
        <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
          {t("profilePage.photoDesc")}
        </p>
      </div>

      {/* Contenu */}
      <div className="flex items-center gap-5">
        <Avatar className="w-16 h-16 rounded-2xl">
          {photo && <AvatarImage src={photo} alt={nom} className="rounded-2xl object-cover" />}
          <AvatarFallback className={`rounded-2xl bg-linear-to-br ${avatarColorFrom(nom)} text-white text-xl font-bold`}>
            {initiales}
          </AvatarFallback>
        </Avatar>
        <div className="flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">{t("profilePage.currentPhoto")}</span>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="text-primary text-sm font-medium hover:underline text-left"
          >
            {t("profilePage.changePhoto")}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              const reader = new FileReader();
              reader.onload = (ev) => onPhotoChange(ev.target.result);
              reader.readAsDataURL(file);
            }}
          />
        </div>
      </div>
    </div>
  );
}

// ─── Composant : Informations personnelles ───────────────────────────────────
function InformationsPersonnelles({ nom, email, username, role, saving, onNomChange, onSave, t }) {
  const roleKey = ROLE_KEYS[String(role || "").toLowerCase()];

  return (
    <div className="flex flex-col md:flex-row gap-4 md:gap-8">
      {/* Titre section */}
      <div className="md:w-48 md:flex-shrink-0">
        <p className="text-sm font-semibold text-foreground">{t("profilePage.personalInfo")}</p>
        <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
          {t("profilePage.personalDesc")}
        </p>
      </div>

      {/* Formulaire */}
      <div className="flex-1 min-w-0 flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="nom" className="text-sm text-foreground/90">
            {t("profilePage.fullName")}
          </Label>
          <Input
            id="nom"
            value={nom}
            onChange={(e) => onNomChange(e.target.value)}
            className="rounded-lg border-input"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="email" className="text-sm text-foreground/90">
            {t("profilePage.email")}
          </Label>
          <Input
            id="email"
            type="email"
            value={email}
            readOnly
            disabled
            className="rounded-lg border-input bg-muted"
          />
          <span className="text-xs text-muted-foreground">
            {t("profilePage.emailHint")}
          </span>
        </div>
        <div className="flex flex-col sm:flex-row sm:flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
          <span>{t("profilePage.moodleId")} : <strong className="text-foreground">{username}</strong></span>
          <span>{t("profilePage.role")} : <strong className="text-foreground">{roleKey ? t(roleKey) : role}</strong></span>
        </div>
        <div className="flex justify-end mt-1">
          <Button
            onClick={onSave}
            disabled={saving}
            className="w-full sm:w-auto"
          >
            {t("common.save")}
          </Button>
        </div>
      </div>
    </div>
  );
}

// ─── Composant : Section Profil (photo + infos) ───────────────────────────────
function SectionProfil({ user, onSaved }) {
  const { t } = useTranslation();
  const [nom, setNom] = useState(user.name ?? "");
  const [saving, setSaving] = useState(false);
  // Photo : aperçu local uniquement (pas encore d'endpoint backend pour l'enregistrer)
  const [photo, setPhoto] = useState(null);

  async function handleSave() {
    if (!nom.trim()) {
      toast.error(t("profilePage.nameRequired"));
      return;
    }
    setSaving(true);
    try {
      await apiClient.patch(ENDPOINTS.auth.me, { body: { name: nom.trim() } });
      await onSaved();
      toast.success(t("profilePage.saved"));
    } catch (error) {
      notifyError(error, t("profilePage.saveError"));
    } finally {
      setSaving(false);
    }
  }

  function handlePhotoChange(src) {
    setPhoto(src);
    toast.info(t("profilePage.photoPreview"));
  }

  return (
    <Card className="border border-border shadow-none rounded-xl">
      <CardHeader className="pb-0 px-4 sm:px-6">
        <h2 className="text-lg font-semibold leading-none text-foreground">{t("profilePage.identity")}</h2>
      </CardHeader>
      <CardContent className="pt-4 px-4 sm:px-6">
        <Separator className="mb-6" />
        <PhotoProfil nom={nom || user.username || "?"} photo={photo} onPhotoChange={handlePhotoChange} t={t} />
        <Separator className="my-6" />
        <InformationsPersonnelles
          nom={nom}
          email={user.email ?? ""}
          username={user.username}
          role={user.role}
          saving={saving}
          onNomChange={setNom}
          onSave={handleSave}
          t={t}
        />
      </CardContent>
    </Card>
  );
}

// ─── Composant : Mot de passe ───────────────────────────────
function SectionMotDePasse() {
  const { t } = useTranslation();
  const [currentPwd, setCurrentPwd] = useState("");
  const [newPwd, setNewPwd] = useState("");
  const [confirmPwd, setConfirmPwd] = useState("");

  const [saving, setSaving] = useState(false);

  async function handleSave() {
    if (!currentPwd || !newPwd || !confirmPwd) {
      toast.error(t("profilePage.fillAll"));
      return;
    }
    if (newPwd !== confirmPwd) {
      toast.error(t("profilePage.passwordMismatch"));
      return;
    }
    if (newPwd.length < 8) {
      toast.error(t("profilePage.passwordMin"));
      return;
    }
    setSaving(true);
    try {
      await apiClient.patch(ENDPOINTS.auth.password, {
        body: { currentPassword: currentPwd, newPassword: newPwd },
      });
      setCurrentPwd("");
      setNewPwd("");
      setConfirmPwd("");
      toast.success(t("profilePage.passwordUpdated"));
    } catch (error) {
      if (error?.status === 400) toast.error(t("profilePage.currentPasswordWrong"));
      else notifyError(error, t("profilePage.passwordError"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="border border-border shadow-none rounded-xl">
      <CardHeader className="pb-0 px-4 sm:px-6">
        <CardTitle className="text-lg font-semibold text-foreground">
          {t("profilePage.updatePassword")}
        </CardTitle>
        <CardDescription className="text-sm text-muted-foreground">
          {t("profilePage.localPassword")}
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-4 px-4 sm:px-6">
        <Separator className="mb-6" />
        <div className="flex flex-col gap-4 max-w-lg">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="current-pwd" className="text-sm text-foreground/90">
              {t("profilePage.currentPassword")}
            </Label>
            <Input
              id="current-pwd"
              type="password"
              value={currentPwd}
              onChange={(e) => setCurrentPwd(e.target.value)}
              className="rounded-lg border-input"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="new-pwd" className="text-sm text-foreground/90">
              {t("profilePage.newPassword")}
            </Label>
            <Input
              id="new-pwd"
              type="password"
              value={newPwd}
              onChange={(e) => setNewPwd(e.target.value)}
              className="rounded-lg border-input"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="confirm-pwd" className="text-sm text-foreground/90">
              {t("profilePage.confirmPassword")}
            </Label>
            <Input
              id="confirm-pwd"
              type="password"
              value={confirmPwd}
              onChange={(e) => setConfirmPwd(e.target.value)}
              className="rounded-lg border-input"
            />
          </div>
          <div className="mt-1">
            <Button
              onClick={handleSave}
              disabled={saving}
              className="w-full sm:w-auto"
            >
              {t("common.save")}
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// ─── Composant : Suppression de compte ───────────────────────────────────────
function SectionSuppression() {
  const { t } = useTranslation();
  // Pas encore d'endpoint backend (DELETE /auth/me est commenté) : bouton désactivé
  // plutôt qu'un faux message de succès.
  function handleDelete() {}

  return (
    <Card className="border border-destructive/30 shadow-none rounded-xl">
      <CardHeader className="pb-0 px-4 sm:px-6">
        <CardTitle className="text-lg font-semibold text-foreground">
          {t("profilePage.deleteTitle")}
        </CardTitle>
      </CardHeader>
      <CardContent className="pt-4 px-4 sm:px-6">
        <Separator className="mb-5 bg-destructive/20" />
        <p className="text-sm text-foreground/90 leading-relaxed mb-5">
          {t("profilePage.deleteDesc")}
        </p>
        <p className="text-xs text-muted-foreground mb-3">{t("profilePage.notAvailable")}</p>
        <Button
          onClick={handleDelete}
          disabled
          variant="destructive"
          className="w-full sm:w-auto"
        >
          {t("profilePage.deleteButton")}
        </Button>
      </CardContent>
    </Card>
  );
}

// ─── Page principale ──────────────────────────────────────────────────────────
export default function ProfilePage() {
  const { t } = useTranslation();
  const { user, refreshUser } = useAuth();

  if (!user) {
    return <div className="min-h-[calc(100vh-4rem)] bg-muted/40 py-10 px-4 sm:px-6 text-sm text-muted-foreground">{t("common.loading")}</div>;
  }

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-background">
      <PageHeader variant="banner" width="max-w-3xl" title={t("profilePage.title")} subtitle={t("profilePage.intro")} />
      <div className="relative z-10 max-w-3xl mx-auto flex flex-col gap-6 px-4 sm:px-6 lg:px-8 -mt-12 pb-8">
        {/* key : réinitialise le formulaire si l'utilisateur change */}
        <SectionProfil key={user.id} user={user} onSaved={refreshUser} />
        <SectionMotDePasse />
        <SectionSuppression />
      </div>
    </div>
  );
}
