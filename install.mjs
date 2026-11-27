#!/usr/bin/env node
// -----------------------------------------------------------------------------
// install.mjs · instala el skill en las carpetas de Claude Code, Codex, DeepSeek,
// Cursor o cualquier otra. Copia la carpeta; no modifica nada fuera del destino.
//
//   node install.mjs --claude --codex --deepseek
//   node install.mjs --list
//   node install.mjs --dir ./mis-skills
//   node install.mjs --uninstall --claude
//
// Sin dependencias. Node 18+ (recomendado 22+ para las herramientas del skill).
// -----------------------------------------------------------------------------
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)));
const ORIGEN = join(RAIZ, "skills", "explicador-3d-preventa");
const NOMBRE = "explicador-3d-preventa";
const MARCA = ".instalado-por-explicador-3d";

const args = process.argv.slice(2);
const opciones = { listar: false, desinstalar: false, forzar: false, destinos: [] };
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === "--claude") opciones.destinos.push(join(homedir(), ".claude", "skills"));
  else if (a === "--codex") opciones.destinos.push(join(process.env.CODEX_HOME || join(homedir(), ".codex"), "skills"));
  else if (a === "--deepseek" || a === "--dsh") opciones.destinos.push(join(process.env.DSH_HOME || join(homedir(), ".dsh"), "skills"));
  else if (a === "--cursor") opciones.destinos.push(join(homedir(), ".cursor", "skills"));
  else if (a === "--agents") opciones.destinos.push(join(homedir(), ".agents", "skills"));
  else if (a === "--dir") opciones.destinos.push(resolve(args[++i] || "."));
  else if (a === "--list" || a === "--listar") opciones.listar = true;
  else if (a === "--uninstall") opciones.desinstalar = true;
  else if (a === "--forzar") opciones.forzar = true;
  else if (a === "-h" || a === "--ayuda") opciones.ayuda = true;
  else {
    console.error(`Opción desconocida: ${a}`);
    process.exit(2);
  }
}

if (opciones.ayuda) {
  console.log(`Uso: node install.mjs [--claude] [--codex] [--deepseek] [--cursor] [--agents] [--dir RUTA] [--forzar] [--uninstall] [--list]

Sin destinos, detecta las carpetas de agentes que ya existen.
El skill se copia a <destino>/${NOMBRE}.`);
  process.exit(0);
}

if (!existsSync(join(ORIGEN, "SKILL.md"))) {
  console.error(`No se encuentra el skill en ${ORIGEN}`);
  process.exit(1);
}

if (opciones.listar) {
  const texto = await readFile(join(ORIGEN, "SKILL.md"), "utf8");
  const nombre = /^name:\s*(.+)$/m.exec(texto)?.[1] || NOMBRE;
  console.log(`${nombre}\t${ORIGEN}`);
  process.exit(0);
}

if (!opciones.destinos.length) {
  const candidatos = [
    [join(homedir(), ".claude"), join(homedir(), ".claude", "skills")],
    [join(process.env.CODEX_HOME || join(homedir(), ".codex")), join(process.env.CODEX_HOME || join(homedir(), ".codex"), "skills")],
    [join(process.env.DSH_HOME || join(homedir(), ".dsh")), join(process.env.DSH_HOME || join(homedir(), ".dsh"), "skills")],
  ];
  for (const [base, destino] of candidatos) if (existsSync(base)) opciones.destinos.push(destino);
  if (!opciones.destinos.length) {
    console.error("No encontré carpetas de agentes. Usa --claude, --codex, --deepseek o --dir RUTA.");
    process.exit(1);
  }
}

if (opciones.desinstalar) {
  for (const destino of opciones.destinos) {
    const skill = join(destino, NOMBRE);
    if (!existsSync(skill)) continue;
    if (!existsSync(join(skill, MARCA)) && !opciones.forzar) {
      console.warn(`omitido  ${skill} (sin marca de instalación; usa --forzar para borrarlo)`);
      continue;
    }
    await rm(skill, { recursive: true, force: true });
    console.log(`borrado  ${skill}`);
  }
  process.exit(0);
}

let instalados = 0;
for (const destino of opciones.destinos) {
  await mkdir(destino, { recursive: true });
  const skill = join(destino, NOMBRE);
  if (existsSync(skill)) {
    if (!opciones.forzar && !existsSync(join(skill, MARCA))) {
      console.warn(`omitido  ${skill} (ya existe y no lo instaló este script; usa --forzar)`);
      continue;
    }
    await rm(skill, { recursive: true, force: true });
  }
  await cp(ORIGEN, skill, { recursive: true, force: true });
  await writeFile(join(skill, MARCA), `${new Date().toISOString()}\n${ORIGEN}\n`, "utf8");
  console.log(`instalado  ${skill}`);
  instalados++;
}

if (instalados) {
  console.log(`\n${instalados} instalación(es). Abre una sesión nueva del agente para que cargue el skill.`);
  console.log("Prueba rápida:");
  console.log(`  cd "${join(opciones.destinos[0], NOMBRE)}"`);
  console.log("  node scripts/serve.mjs examples/fortigate-flow --abrir");
} else {
  console.log("No se instaló nada. Usa --forzar si quieres sobrescribir una copia existente.");
}
