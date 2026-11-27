#!/usr/bin/env node
// -----------------------------------------------------------------------------
// validate-theme.mjs · valida un theme.json sin generar el sitio.
//
//   node scripts/validate-theme.mjs mi-tema.json
//
// Código de salida 1 si hay errores. Los avisos no bloquean.
// -----------------------------------------------------------------------------
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { validarTema } from "./lib/tema.mjs";

const ruta = process.argv[2];
if (!ruta) {
  console.error("Uso: node scripts/validate-theme.mjs <theme.json>");
  process.exit(2);
}

let tema;
try {
  tema = JSON.parse(await readFile(resolve(ruta), "utf8"));
} catch (error) {
  console.error(`No se pudo leer ${ruta}: ${error.message}`);
  process.exit(1);
}

const resultado = validarTema(tema);
for (const aviso of resultado.avisos) console.warn(`aviso  ${aviso}`);
for (const error of resultado.errores) console.error(`error  ${error}`);

if (resultado.errores.length) {
  console.error(`\n${resultado.errores.length} error(es). Corrige el tema antes de generar.`);
  process.exit(1);
}
console.log(
  `OK · ${tema.etapas.length} etapas · ${tema.dispositivos.length} equipos · ${(tema.enlaces || []).length} enlaces` +
    (resultado.avisos.length ? ` · ${resultado.avisos.length} aviso(s)` : "")
);
