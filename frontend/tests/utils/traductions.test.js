import { describe, expect, it } from "vitest";
import en from "@/i18n/locales/en.json";
import fr from "@/i18n/locales/fr.json";

/** { a: { b: "x" } } → Map { "a.b" → "x" } */
const aplatir = (objet, prefixe = "") =>
  new Map(Object.entries(objet).flatMap(([cle, valeur]) =>
    typeof valeur === "object" ? [...aplatir(valeur, `${prefixe}${cle}.`)] : [[prefixe + cle, valeur]]));

const FR = aplatir(fr);
const EN = aplatir(en);
const sources = import.meta.glob("/src/**/*.{js,jsx}", { query: "?raw", import: "default", eager: true });

describe("Traductions", () => {
  it("le français et l'anglais ont les mêmes clés, sans texte vide", () => {
    expect([...FR.keys()].filter((k) => !EN.has(k))).toEqual([]);
    expect([...EN.keys()].filter((k) => !FR.has(k))).toEqual([]);
    expect([...FR, ...EN].filter(([, texte]) => !String(texte).trim())).toEqual([]);
  });

  it("les deux langues utilisent les mêmes variables {{...}}", () => {
    const variables = (texte) => (String(texte).match(/{{\s*\w+/g) ?? []).map((v) => v.replace(/\W/g, "")).sort();
    const differentes = [...FR.keys()].filter((k) => String(variables(FR.get(k))) !== String(variables(EN.get(k))));
    expect(differentes).toEqual([]);
  });

  it("chaque clé utilisée dans le code existe", () => {
    expect(Object.keys(sources).length).toBeGreaterThan(50);
    const manquantes = [];
    for (const [fichier, code] of Object.entries(sources)) {
      // Seulement t("cle.complete"). Ignorées : les clés construites (t(`x.${y}`)) et
      // celles qui donnent un texte de secours (defaultValue).
      for (const [, cle] of code.matchAll(/\bt\(\s*["']([\w.-]+)["'](?!\s*,\s*{\s*defaultValue)/g)) {
        // Texte simple, pluriel (cle_one, cle_other) ou liste (cle.0, cle.1...)
        const existe = [cle, `${cle}_one`, `${cle}_other`, `${cle}.0`].some((k) => FR.has(k));
        if (!existe) manquantes.push(`${fichier} : ${cle}`);
      }
    }
    expect(manquantes).toEqual([]);
  });
});
