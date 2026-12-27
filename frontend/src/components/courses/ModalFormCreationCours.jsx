import { useState } from "react";
import { toast } from "sonner";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { X } from "lucide-react";
import { FileUploadZone } from "@/components/upload/FileUploadZone";
import { createLocalCourse } from "@/services/courses.service";
import { notifyError } from "@/utils/errors";

const CATEGORIES = ["Catégorie 1", "Catégorie 2", "Catégorie 3", "Mathématiques", "Informatique"];
const VISIBILITE = ["Afficher", "Masquer"];

// Abréviations attendues par le service de création de cours.
const MOIS = ["jan", "fév", "mar", "avr", "mai", "juin", "juil", "août", "sep", "oct", "nov", "déc"];
const pad = (n) => String(n).padStart(2, "0");

/** { jour, mois, annee, hh, mm } → "2026-12-26T08:00" */
function toInputValue(d) {
  return `${d.annee}-${pad(MOIS.indexOf(d.mois) + 1)}-${pad(d.jour)}T${pad(d.hh)}:${pad(d.mm)}`;
}

/** "2026-12-26T08:00" → { jour, mois, annee, hh, mm } */
function fromInputValue(value) {
  const [date, time] = value.split("T");
  const [annee, mois, jour] = date.split("-");
  const [hh, mm] = time.split(":");
  return { jour, mois: MOIS[Number(mois) - 1], annee, hh, mm };
}

/** Aujourd'hui à minuit, décalé d'un nombre de mois. */
function dateDans(nbMois) {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth() + nbMois, now.getDate());
  return { jour: pad(d.getDate()), mois: MOIS[d.getMonth()], annee: String(d.getFullYear()), hh: "00", mm: "00" };
}

const INITIAL_FORM = {
  nomComplet: "",
  nomAbrege: "",
  categories: ["Catégorie 1"],
  visibilite: "Afficher",
  dateDebut: dateDans(0),
  dateFin: { actif: true, ...dateDans(6) },
  numeroId: "",
  resume: "",
  image: null,
  nombreDeSection: "1",
};

// Largeur de la modal : `sm:max-w-*` sur DialogContent (le préfixe sm: est
// nécessaire pour remplacer le sm:max-w-lg par défaut du composant Dialog).

export default function CreateCourseModal({ open, onOpenChange, onCourseCreated }) {
  const [form, setForm] = useState(INITIAL_FORM);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const set = (key, val) => setForm((f) => ({ ...f, [key]: val }));

  const handleSubmit = async () => {
    if (!form.nomComplet.trim()) {
      toast.error("Le nom complet du cours est requis");
      return;
    }

    try {
      setIsSubmitting(true);
      const result = await createLocalCourse(form);

      // Ajouter le cours à la liste
      if (onCourseCreated && result.course) {
        onCourseCreated(result.course);
      }

      // Fermer la modal et réinitialiser le formulaire
      onOpenChange(false);
      setForm(INITIAL_FORM);
      toast.success("Cours créé avec succès");
    } catch (error) {
      // Plus de « création simulée » en cas de 404/405 : la route POST /courses
      // existe, et un faux cours non enregistré induisait l'utilisateur en erreur.
      console.error("Erreur lors de la création du cours:", error);
      notifyError(error, "Le cours n'a pas pu être créé");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto p-0">
        <DialogHeader className="sticky top-0 z-10 bg-card px-6 pt-6 pb-4 border-b">
          <DialogTitle className="text-lg font-semibold">Créer un nouveau cours</DialogTitle>
        </DialogHeader>

        <div className="px-6 py-5 space-y-6">

          {/* Informations générales */}
          <section>
            <h3 className="text-base font-semibold text-foreground mb-4">
              Informations générales
            </h3>
            <div className="space-y-4">

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-start">
                <Label htmlFor="cours-nom" className="sm:pt-2 text-sm font-medium">
                  Nom complet du cours <span className="text-destructive">*</span>
                </Label>
                <div className="sm:col-span-2">
                  <Input
                    id="cours-nom"
                    value={form.nomComplet}
                    onChange={(e) => set("nomComplet", e.target.value)}
                    placeholder="Ex. : Introduction à l'algèbre"
                    className="w-full"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-start">
                <Label htmlFor="cours-abrege" className="sm:pt-2 text-sm font-medium">Nom abrégé du cours</Label>
                <div className="sm:col-span-2">
                  <Input
                    id="cours-abrege"
                    value={form.nomAbrege}
                    onChange={(e) => set("nomAbrege", e.target.value)}
                    placeholder="Ex. : ALGO101"
                    className="w-full"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-start">
                <Label htmlFor="cours-sections" className="sm:pt-2 text-sm font-medium">Nombre de sections</Label>
                <div className="sm:col-span-2">
                  <Input
                    type="number"
                    min="1"
                    id="cours-sections"
                    value={form.nombreDeSection}
                    onChange={(e) => set("nombreDeSection", e.target.value)}
                    placeholder="Ex. : 5"
                    className="w-full"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
                <Label htmlFor="cours-debut" className="text-sm font-medium">Date de début du cours</Label>
                <div className="sm:col-span-2">
                  <Input
                    id="cours-debut"
                    type="datetime-local"
                    value={toInputValue(form.dateDebut)}
                    onChange={(e) => e.target.value && set("dateDebut", fromInputValue(e.target.value))}
                    className="w-full sm:w-60"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
                <Label htmlFor="cours-fin" className="text-sm font-medium">Date de fin du cours</Label>
                <div className="sm:col-span-2 flex flex-wrap gap-3 items-center">
                  <Input
                    id="cours-fin"
                    type="datetime-local"
                    value={toInputValue(form.dateFin)}
                    disabled={!form.dateFin.actif}
                    onChange={(e) => e.target.value && set("dateFin", { ...form.dateFin, ...fromInputValue(e.target.value) })}
                    className="w-full sm:w-60"
                  />
                  <div className="flex items-center gap-2">
                    <Switch
                      id="cours-fin-active"
                      checked={form.dateFin.actif}
                      onCheckedChange={(v) => set("dateFin", { ...form.dateFin, actif: v })}
                    />
                    <Label htmlFor="cours-fin-active" className="text-sm text-muted-foreground">Date de fin</Label>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Description */}
          <section>
            <h3 className="text-base font-semibold text-foreground mb-4">
              Description
            </h3>
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-start">
                <Label htmlFor="cours-resume" className="sm:pt-2 text-sm font-medium">Résumé du cours</Label>
                <div className="sm:col-span-2">
                  <Textarea
                    id="cours-resume"
                    value={form.resume}
                    onChange={(e) => set("resume", e.target.value)}
                    placeholder="Décrivez brièvement ce cours..."
                    rows={4}
                    className="w-full resize-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-start">
                <Label className="sm:pt-2 text-sm font-medium">Image de cours</Label>
                <div className="sm:col-span-2">
                  <FileUploadZone
                    // Mêmes règles que le backend (middlewares/upload.ts) : pas de SVG (fichier actif)
                    accept=".jpg,.jpeg,.png,.gif,.webp,.avif"
                    maxFileSize={5 * 1024 * 1024}
                    title={form.image ? form.image.name : "Glissez une image ou cliquez pour en choisir une"}
                    hint="JPG, PNG, GIF, WebP ou AVIF · 5 Mo maximum"
                    className="h-28"
                    onFilesSelected={(files) => set("image", files[0] ?? null)}
                  />
                </div>
              </div>
            </div>
          </section>
        </div>

        <DialogFooter className="sticky bottom-0 z-10 bg-card px-6 py-4 border-t flex flex-col sm:flex-row gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} className="w-full sm:w-auto" disabled={isSubmitting}>
            Annuler
          </Button>
          <Button onClick={handleSubmit} disabled={isSubmitting} className="w-full sm:w-auto">
            {isSubmitting ? "Création..." : "Créer le cours"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
