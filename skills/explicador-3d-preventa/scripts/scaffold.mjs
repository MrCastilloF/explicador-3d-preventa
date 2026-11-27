#!/usr/bin/env node
// -----------------------------------------------------------------------------
// scaffold.mjs · crea un explainer nuevo copiando las plantillas y el tema.
//
//   node scripts/scaffold.mjs --tema mi-tema.json --out ../demo-cliente
//   node scripts/scaffold.mjs --tema mi-tema.json --out ../demo --forzar
//
// Valida theme.json antes de copiar. No instala dependencias.
// -----------------------------------------------------------------------------
import { cp, mkdir, readFile, writeFile, readdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join, resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { validarTema, imprimirValidacion } from "./lib/tema.mjs";

const aqui = dirname(fileURLToPath(import.meta.url));
const plantillas = join(aqui, "..", "templates");

function leerArgs(argv) {
  const args = { forzar: false, abrir: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--tema") args.tema = argv[++i];
    else if (a === "--out") args.out = argv[++i];
    else if (a === "--forzar") args.forzar = true;
    else if (a === "--abrir") args.abrir = true;
    else if (a === "--ayuda" || a === "-h") args.ayuda = true;
    else if (a.startsWith("-")) { console.error(`Opción desconocida: ${a}`); process.exit(2); }
    else args.tema = args.tema || a;
  }
  return args;
}

const args = leerArgs(process.argv.slice(2));
if (args.ayuda || !args.tema || !args.out) {
  console.log(`Uso: node scripts/scaffold.mjs --tema <theme.json> --out <carpeta> [--forzar] [--abrir]

Copia index.html, styles.css, src/ y vendor/ al destino y escribe theme.json.
Luego:  node scripts/serve.mjs <carpeta>`);
  process.exit(args.ayuda ? 0 : 2);
}

const rutaTema = resolve(args.tema);
const salida = resolve(args.out);

let tema;
try {
  tema = JSON.parse(await readFile(rutaTema, "utf8"));
} catch (error) {
  console.error(`No se pudo leer ${rutaTema}: ${error.message}`);
  process.exit(1);
}

const validacion = validarTema(tema);
imprimirValidacion(validacion);
if (validacion.errores.length) {
  console.error(`\n${validacion.errores.length} error(es). No se generó el proyecto.`);
  process.exit(1);
}

if (existsSync(salida)) {
  const contenido = await readdir(salida);
  const soloTema = contenido.every((n) => n === "theme.json" || n === ".gitkeep");
  if (contenido.length && !soloTema && !args.forzar) {
    console.error(`El destino ${salida} ya tiene contenido. Usa --forzar para sobrescribir las plantillas.`);
    process.exit(1);
  }
}
await mkdir(salida, { recursive: true });

for (const nombre of ["index.html", "styles.css", "src", "vendor"]) {
  const origen = join(plantillas, nombre);
  if (!existsSync(origen)) throw new Error(`Falta la plantilla ${origen}`);
  await cp(origen, join(salida, nombre), { recursive: true, force: true });
}
await writeFile(join(salida, "theme.json"), JSON.stringify(tema, null, 2) + "\n", "utf8");

const rel = relative(process.cwd(), salida) || ".";
console.log(`\nProyecto creado en ${rel}`);
console.log(`  ${tema.etapas.length} etapas · ${tema.dispositivos.length} equipos · ${(tema.enlaces || []).length} enlaces`);
console.log(`\nSiguiente paso:\n  node ${join(aqui, "serve.mjs")} ${rel}\n`);
if (args.abrir) {
  const { spawn } = await import("node:child_process");
  spawn(process.execPath, [join(aqui, "serve.mjs"), rel], { stdio: "inherit" });
}
