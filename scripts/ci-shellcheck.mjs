#!/usr/bin/env node
// Analyse statique des scripts d'installation du serveur (ops/**/*.sh) avec
// shellcheck. Échoue avec un message clair si l'outil est absent du runner.
import { spawnSync } from "node:child_process";
import { readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

import { isCliEntry } from "./lib/x100-fs.mjs";

export function findShellScripts(root = "ops") {
  const found = [];
  const walk = (dir) => {
    let entries;
    try {
      entries = readdirSync(dir);
    } catch {
      return;
    }
    for (const name of entries.sort()) {
      const path = join(dir, name);
      const stats = statSync(path);
      if (stats.isDirectory()) walk(path);
      else if (name.endsWith(".sh")) found.push(relative(".", path));
    }
  };
  walk(root);
  return found;
}

export function runShellcheck({ files = findShellScripts(), command = "shellcheck", env = process.env } = {}) {
  if (files.length === 0) {
    return { ok: false, exitCode: 1, message: "SHELLCHECK_FAIL aucun script ops/**/*.sh trouvé" };
  }
  const version = spawnSync(command, ["--version"], { encoding: "utf8", env });
  if (version.error || version.status !== 0) {
    return {
      ok: false,
      exitCode: 1,
      message:
        "SHELLCHECK_FAIL shellcheck est introuvable sur cette machine. " +
        "Installez-le (Ubuntu : sudo apt-get install -y shellcheck) ; en CI, l’étape « Ensure shellcheck » l’installe si besoin.",
    };
  }
  const run = spawnSync(command, ["--external-sources", "--source-path=SCRIPTDIR/../..", ...files], {
    encoding: "utf8",
    env,
  });
  const output = `${run.stdout || ""}${run.stderr || ""}`;
  const versionLine = (version.stdout.match(/version: (\S+)/) || [])[1] || "inconnue";
  if (run.status !== 0) {
    return { ok: false, exitCode: 1, message: `${output}\nSHELLCHECK_FAIL version=${versionLine} fichiers=${files.length}` };
  }
  return { ok: true, exitCode: 0, message: `SHELLCHECK_OK version=${versionLine} fichiers=${files.length}\n${files.join("\n")}` };
}

if (isCliEntry(import.meta.url)) {
  const result = runShellcheck();
  (result.ok ? process.stdout : process.stderr).write(`${result.message}\n`);
  process.exit(result.exitCode);
}
