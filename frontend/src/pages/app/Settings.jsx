import { Languages, Palette } from "lucide-react";
import { useTranslation } from "react-i18next";
import ThemePicker from "@/components/simple/ThemePicker";
import LanguagePicker from "@/components/simple/LanguagePicker";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import PageHeader from "@/components/layout/PageHeader";

function Settings() {
  const { t } = useTranslation();

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-background">
      <PageHeader variant="banner" title={t("settings.title")} subtitle={t("settings.subtitle")} />

      <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 -mt-12 pb-8 grid gap-4 sm:gap-6">
        <Card className="border-border bg-card shadow-lg rounded-2xl">
          <CardHeader className="border-b border-border/70 bg-muted/30">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                <Palette className="h-5 w-5" />
              </div>
              <div>
                <CardTitle className="text-foreground">{t("settings.appearance")}</CardTitle>
                <CardDescription>{t("settings.appearanceDesc")}</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="py-5 flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-foreground">{t("settings.theme")}</p>
              <p className="text-sm text-muted-foreground">{t("theme.options.system")} / {t("theme.options.light")} / {t("theme.options.dark")}</p>
            </div>
            <ThemePicker />
          </CardContent>
        </Card>

        <Card className="border-border bg-card shadow-lg rounded-2xl">
          <CardHeader className="border-b border-border/70 bg-muted/30">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-info/10 text-info flex items-center justify-center">
                <Languages className="h-5 w-5" />
              </div>
              <div>
                <CardTitle className="text-foreground">{t("settings.language")}</CardTitle>
                <CardDescription>{t("settings.languageDesc")}</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="py-5 flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-foreground">{t("settings.interfaceLanguage")}</p>
              <p className="text-sm text-muted-foreground">Français / English</p>
            </div>
            <LanguagePicker />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default Settings;
