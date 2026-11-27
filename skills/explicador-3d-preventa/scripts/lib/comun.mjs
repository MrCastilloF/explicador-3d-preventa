/**
 * comun.mjs — utilidades sin estado compartidas por las herramientas de verificación.
 *
 * Uso: import { dormir, buscarEjecutable, buscarFfmpeg, formatearMs, sanearNombre } from "./lib/comun.mjs";
 *
 * Sin dependencias externas: solo módulos nativos de Node (>= 22).
 * `buscarEjecutable` recorre PATH a mano (sin shell) para no depender de `which`/`where`.
 */

import { execFileSync } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { delimiter, join } from "node:path";

/** Espera asíncrona en milisegundos. */
export const dormir = (ms) => new Promise((listo) => setTimeout(listo, ms));

/**
 * Busca un ejecutable en PATH probando extensiones de Windows si hace falta.
 * @param {string[]} nombres  nombres sin extensión, p. ej. ["chrome", "msedge"]
 * @returns {string|null} ruta absoluta del primer candidato existente
 */
export function buscarEjecutable(nombres) {
  const rutaPath = process.env.PATH || process.env.Path || "";
  const directorios = rutaPath.split(delimiter).filter(Boolean);
  const esWin = process.platform === "win32";
  const extensiones = esWin ? (process.env.PATHEXT || ".EXE;.CMD;.BAT;.COM").split(";").filter(Boolean) : [""];

  for (const nombre of nombres) {
    const yaTieneExtension = /\.[a-z0-9]{2,4}$/i.test(nombre);
    for (const directorio of directorios) {
      const candidatos = yaTieneExtension
        ? [join(directorio, nombre)]
        : esWin
          ? [...extensiones.map((ext) => join(directorio, nombre + ext.toLowerCase())), join(directorio, nombre)]
          : [join(directorio, nombre)];
      for (const candidato of candidatos) {
        try {
          if (existsSync(candidato) && statSync(candidato).isFile()) return candidato;
        } catch {
          /* ruta ilegible: se ignora */
        }
      }
    }
  }
  return null;
}

/**
 * Localiza ffmpeg en PATH y comprueba que responde a `-version`.
 * @returns {string|null} ruta del binario o null si no está disponible
 */
export function buscarFfmpeg() {
  const candidatos = process.platform === "win32" ? ["ffmpeg.exe", "ffmpeg"] : ["ffmpeg"];
  const ruta = buscarEjecutable(candidatos);
  if (!ruta) return null;
  try {
    execFileSync(ruta, ["-version"], { stdio: "ignore", timeout: 10000, windowsHide: true });
    return ruta;
  } catch {
    return null;
  }
}

/** Milisegundos -> "1,23 s" (coma decimal, castellano). */
export function formatearMs(ms) {
  if (ms === null || ms === undefined || Number.isNaN(ms)) return "n/d";
  return `${(ms / 1000).toFixed(2).replace(".", ",")} s`;
}

/** Número -> texto con coma decimal y `decimales` cifras. */
export function num(valor, decimales = 1) {
  if (valor === null || valor === undefined || Number.isNaN(valor)) return "n/d";
  return Number(valor).toFixed(decimales).replace(".", ",");
}

/** Deja un nombre de archivo seguro (sin espacios ni caracteres problemáticos). */
export function sanearNombre(texto, respaldo = "elemento") {
  const limpio = String(texto ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return limpio || respaldo;
}

/** ¿La URL es un favicon? (se ignora en los chequeos: el navegador lo pide solo). */
export function esFavicon(url) {
  return /favicon\.ico(\?|$)/i.test(String(url || ""));
}

/** Fecha legible en ISO local, para los reportes. */
export function fechaLocal() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}
