import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "dotenv";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
let root: string;

const run = (...args: string[]) =>
  spawnSync(process.execPath, [path.join(root, "launcher/adresse.mjs"), ...args], { encoding: "utf8" });
const envOf = (part: "backend" | "frontend") => parse(fs.readFileSync(path.join(root, part, ".env")));

// Copie du script dans un faux projet : les vrais .env ne sont jamais touchés
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "moodle-client-adresse-"));
  for (const f of ["launcher/adresse.mjs", "backend/.env.example", "frontend/.env.example"]) {
    fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true });
    fs.copyFileSync(path.join(REPO, f), path.join(root, f));
  }
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

describe("launcher/adresse.mjs", () => {
  it("change les adresses et garde les clés de chiffrement", () => {
    expect(run("--client", "192.168.1.20", "--moodle", "192.168.1.10/moodle/").status).toBe(0);
    const first = envOf("backend");
    expect(first.MOODLE_URL).toBe("http://192.168.1.10/moodle");
    expect(first.CORS_ORIGIN).toBe("http://192.168.1.20:5173,http://localhost:5173,http://127.0.0.1:5173");
    expect(first.HOST).toBe("false");
    expect(Buffer.from(first.ENCRYPTION_KEYS!.slice(3), "base64")).toHaveLength(32);

    expect(run("--client", "pc-prof.local:8080").status).toBe(0);
    const second = envOf("backend");
    // l'ancienne adresse n'est plus autorisée
    expect(second.CORS_ORIGIN).toBe("http://pc-prof.local:8080,http://localhost:8080,http://127.0.0.1:8080");
    expect({ ...second, CORS_ORIGIN: "" }).toEqual({ ...first, CORS_ORIGIN: "" });
    expect(envOf("frontend").CLIENT_ADDRESS).toBe("http://pc-prof.local:8080");
  });

  it("répare un ancien .env : doublons et adresse d'API fixe", () => {
    fs.writeFileSync(path.join(root, "backend/.env"), "MOODLE_URL=http://a\r\nCLIENT_PORT=5001\r\nMOODLE_URL=http://b\r\nCORS_ORIGIN=http://localhost,http://autre:3000");
    fs.writeFileSync(path.join(root, "frontend/.env"), "VITE_API_URL=http://127.0.0.1:5000/api/v1");
    expect(run("--client", "local", "--moodle", "http://c").status).toBe(0);
    const text = fs.readFileSync(path.join(root, "backend/.env"), "utf8");
    expect(text.match(/MOODLE_URL/g)).toHaveLength(1);
    expect(envOf("backend").CORS_ORIGIN).toBe("http://localhost:5173,http://127.0.0.1:5173,http://autre:3000");
    expect(envOf("frontend")).toMatchObject({ VITE_API_URL: "", API_TARGET: "http://127.0.0.1:5001" });
  });

  it("parle des profils à recréer seulement s'il y en a", () => {
    expect(run("--moodle", "http://a").stdout).not.toContain("recréer les profils");
    fs.mkdirSync(path.join(root, "backend/data"));
    fs.writeFileSync(path.join(root, "backend/data/master.db"), "");
    expect(run("--moodle", "http://b").stdout).not.toContain("recréer les profils");
    fs.writeFileSync(path.join(root, "backend/data/eleve_example_com_12345678.db"), "");
    expect(run("--moodle", "http://c").stdout).toContain("recréer les profils");
    expect(run("--moodle", "http://c").stdout).not.toContain("recréer les profils");
  });

  it("accepte une adresse écrite à la main sans port", () => {
    fs.writeFileSync(path.join(root, "frontend/.env"), "CLIENT_ADDRESS=http://192.168.1.20/");
    expect(run("--client", "192.168.1.21").status).toBe(0);
    expect(envOf("frontend").CLIENT_ADDRESS).toBe("http://192.168.1.21:80");
    expect(envOf("backend").CORS_ORIGIN).toBe("http://192.168.1.21,http://localhost,http://127.0.0.1");
  });

  it.each(["0.0.0.0", "300.1.1.1", "https://a", "a b", "192.168.1.2:5000", "x:99999"])("refuse l'adresse %s sans rien écrire", (address) => {
    expect(run("--client", address).status).toBe(1);
    expect(fs.existsSync(path.join(root, "backend/.env"))).toBe(false);
  });

  it("change wwwroot dans le config.php de Moodle, et rien d'autre", () => {
    const config = path.join(root, "config.php");
    const php = (url: string) => `<?php\n$CFG->dbpass = 'a$1b';\n$CFG->wwwroot   = '${url}';\n$CFG->dataroot = '/d';\n`;
    fs.writeFileSync(config, php("http://localhost"));
    expect(run("--moodle", "http://192.168.1.10", "--moodle-config", config).status).toBe(0);
    expect(fs.readFileSync(config, "utf8")).toBe(php("http://192.168.1.10"));
    expect(fs.existsSync(path.join(root, "backend/.env"))).toBe(false);
  });
});
