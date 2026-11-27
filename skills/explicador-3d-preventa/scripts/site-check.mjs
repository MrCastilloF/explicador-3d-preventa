#!/usr/bin/env node
/**
 * site-check.mjs — verificación automática de una app explainer 3D que expone window.__app.
 *
 * Uso: node scripts/site-check.mjs <carpeta|url> [--out shots] [--widths 1440,768,390]
 *        [--etapas todas|0,2] [--sin-gpu] [--json] [--verbose]
 * Ejemplo: node scripts/site-check.mjs _tmp/verificacion --out _tmp/verificacion/shots --verbose
 *
 * Comprueba arranque (__listo), canvas no vacío, etapas, clic real en canvas, controles,
 * viewports responsivos y rendimiento; deja report.json + capturas + hoja-contacto.png.
 * Código de salida 1 si falla cualquier chequeo duro. Solo habla con 127.0.0.1.
 */

import { existsSync } from "node:fs";
import { mkdir, stat, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";

import { lanzarNavegador, nuevaPagina, dormir } from "./lib/cdp.mjs";
import { esFavicon, fechaLocal, num } from "./lib/comun.mjs";
import { capturarHoja } from "./lib/hoja.mjs";
import { servir } from "./lib/servidor.mjs";

const AYUDA = `site-check — verifica una app explainer 3D (contrato window.__app)

  node scripts/site-check.mjs <carpeta|url> [opciones]

  <carpeta|url>        carpeta con index.html o URL http(s) ya servida
  --out <dir>          carpeta de salida para capturas y report.json (por defecto: shots)
  --widths <lista>     anchos a probar, separados por comas (por defecto: 1440,768,390)
  --etapas <sel>       "todas" o índices separados por comas, p. ej. 0,2 (por defecto: todas)
  --sin-gpu            fuerza SwiftShader (software); más lento, útil sin GPU
  --json               imprime solo el JSON del reporte
  --verbose            detalle adicional de cada paso
  --ayuda              esta ayuda
`;

/* ------------------------------------------------------------------ */
/* Argumentos                                                          */
/* ------------------------------------------------------------------ */

function parsearArgs(argv) {
  const opciones = {
    objetivo: null,
    out: "shots",
    widths: [1440, 768, 390],
    etapas: "todas",
    gpu: true,
    json: false,
    verbose: false,
    ancho: 1440,
    alto: 900,
  };

  const listaWidths = (texto) =>
    texto
      .split(",")
      .map((n) => Number(n.trim()))
      .filter((n) => Number.isFinite(n) && n >= 240 && n <= 5120);

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const conValor = (nombre) => {
      if (a.startsWith(`${nombre}=`)) return a.slice(nombre.length + 1);
      if (a === nombre) return argv[++i];
      return undefined;
    };
    let valor;
    if (a === "--ayuda" || a === "-h" || a === "--help") {
      console.log(AYUDA);
      process.exit(0);
    } else if ((valor = conValor("--out")) !== undefined) {
      opciones.out = valor;
    } else if ((valor = conValor("--widths")) !== undefined) {
      const w = listaWidths(valor);
      if (w.length) opciones.widths = w;
    } else if ((valor = conValor("--etapas")) !== undefined) {
      opciones.etapas = valor.trim();
    } else if (a === "--sin-gpu") {
      opciones.gpu = false;
    } else if (a === "--json") {
      opciones.json = true;
    } else if (a === "--verbose") {
      opciones.verbose = true;
    } else if (a.startsWith("-")) {
      throw new Error(`Opción desconocida: ${a}\n\n${AYUDA}`);
    } else if (!opciones.objetivo) {
      opciones.objetivo = a;
    } else {
      throw new Error(`Sobra un argumento: ${a}`);
    }
  }

  if (!opciones.objetivo) throw new Error(`Falta la carpeta o URL a verificar.\n\n${AYUDA}`);
  return opciones;
}

/* ------------------------------------------------------------------ */
/* Programa                                                            */
/* ------------------------------------------------------------------ */

const opciones = (() => {
  try {
    return parsearArgs(process.argv.slice(2));
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
})();

const registro = [];
function log(linea = "") {
  registro.push(linea);
  if (!opciones.json) console.log(linea);
}
function vlog(linea) {
  if (opciones.verbose) log(`    · ${linea}`);
}

const chequeos = [];
function chequear(nombre, ok, detalle, tipo = "duro") {
  const c = { nombre, ok: !!ok, detalle: String(detalle ?? ""), tipo };
  chequeos.push(c);
  const marca = c.ok ? "✓" : tipo === "duro" ? "✗" : "⚠";
  log(`${marca} ${nombre} — ${c.detalle}`);
  return c.ok;
}
const avisar = (nombre, detalle) => chequear(nombre, true, detalle, "aviso");

const capturas = [];
const metricas = {
  ready_s: null,
  ms_frame: null,
  fps: null,
  llamadas: null,
  triangulos: null,
  renderer: null,
};

let dirSalida = "";
let nav = null;
let pagina = null;
let servidorEstatico = null;
let urlFinal = "";
const inicioTotal = Date.now();

/** Devuelve expresión de page-context que lee estado() sin lanzar. */
const EXPR_ESTADO = "(window.__app && typeof window.__app.estado === 'function') ? window.__app.estado() : null";
const EXPR_ETAPA = "(window.__app && typeof window.__app.etapaActual === 'function') ? window.__app.etapaActual() : null";

const EXPR_TEXTOS = `(function () {
  var nodos = Array.prototype.slice.call(document.querySelectorAll("#inspector, [data-caption], #caption, .caption, [data-testid='caption'], #leyenda"));
  var texto = nodos.map(function (n) { return (n.innerText || n.textContent || "").trim(); }).join(" ");
  texto = texto.replace(/\\s+/g, " ").trim();
  return { existe: nodos.length > 0, texto: texto };
})()`;

async function leerEstado() {
  const r = await pagina.evaluarSeguro(EXPR_ESTADO);
  return r.ok ? r.valor : null;
}

async function etapaActual() {
  const r = await pagina.evaluarSeguro(EXPR_ETAPA);
  return r.ok ? r.valor : null;
}

async function textosVisibles() {
  const r = await pagina.evaluarSeguro(EXPR_TEXTOS);
  return r.ok ? r.valor : { existe: false, texto: "", error: r.error };
}

/** Cambia de etapa y espera a que la transición termine (con asentamiento). */
async function cambiarEtapa(i, { instantaneo = false } = {}) {
  const invocacion = instantaneo ? `window.__app.irAEtapa(${i}, { instantaneo: true })` : `window.__app.irAEtapa(${i})`;
  await pagina.evaluar(`(function () {
    if (!window.__app || typeof window.__app.irAEtapa !== "function") return false;
    try { ${invocacion}; } catch (e) { return false; }
    return true;
  })()`);
  const condicion = `(function () {
    var a = window.__app;
    if (!a || typeof a.etapaActual !== "function") return false;
    var e = (typeof a.estado === "function") ? a.estado() : null;
    var transicionando = e ? e.transicionando : false;
    return !transicionando && a.etapaActual() === ${i};
  })()`;
  await dormir(90);
  await pagina.esperar(condicion, { timeout: 20_000, intervalo: 80 });
  await dormir(130);
  await pagina.esperar(condicion, { timeout: 6_000, intervalo: 80 });
}

/** Rectángulo visible de un selector (para clics reales con Input.dispatchMouseEvent). */
async function rectDe(selector) {
  const r = await pagina.evaluarSeguro(
    `(function () {
      var el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return null;
      var b = el.getBoundingClientRect();
      if (b.width < 1 || b.height < 1) return null;
      return { x: b.left + b.width / 2, y: b.top + b.height / 2, w: b.width, h: b.height, top: b.top, left: b.left };
    })()`,
  );
  return r.ok ? r.valor : null;
}

async function medirRendimiento() {
  return pagina.evaluar(
    `new Promise(function (terminar) {
      var hecho = false;
      function acabar(datos) { if (!hecho) { hecho = true; terminar(datos); } }
      try {
        var n = 0;
        var t0 = performance.now();
        function paso() {
          n += 1;
          if (n >= 61) {
            var dt = performance.now() - t0;
            acabar({ msFrame: dt / 60, fps: 60000 / dt, frames: 60 });
          } else {
            requestAnimationFrame(paso);
          }
        }
        requestAnimationFrame(paso);
      } catch (e) {
        acabar({ error: String(e) });
      }
      setTimeout(function () { acabar({ msFrame: null, fps: null, frames: 0, nota: "rAF no avanzó en 8 s" }); }, 8000);
    })`,
    { awaitPromise: true },
  );
}

async function principal() {
  dirSalida = resolve(opciones.out);
  await mkdir(dirSalida, { recursive: true });

  /* --- 1. Origen: carpeta servida al vuelo o URL directa --- */
  const objetivo = opciones.objetivo;
  if (/^(https?|file):\/\//i.test(objetivo)) {
    urlFinal = objetivo;
    log(`Origen: URL directa ${urlFinal}`);
  } else {
    const ruta = resolve(objetivo);
    const info = await stat(ruta).catch(() => null);
    if (!info) throw new Error(`No existe la carpeta ni el archivo: ${ruta}`);
    if (info.isDirectory()) {
      servidorEstatico = await servir(ruta);
      urlFinal = `${servidorEstatico.url}/`;
    } else {
      servidorEstatico = await servir(dirname(ruta));
      urlFinal = `${servidorEstatico.url}/${encodeURIComponent(basename(ruta))}`;
    }
    log(`Origen: carpeta local ${ruta} servida en ${urlFinal}`);
  }

  /* --- 2. Navegador --- */
  nav = await lanzarNavegador({ ancho: opciones.ancho, alto: opciones.alto, dpr: 1, gpu: opciones.gpu, silencioso: true });
  chequear(
    "arranque del navegador",
    true,
    `${nav.version?.Browser || "navegador"} · ${nav.ejecutable} · puerto ${nav.puerto}${opciones.gpu ? " · GPU" : " · SwiftShader"}`,
  );

  pagina = await nuevaPagina(nav.puerto);
  await pagina.viewport(opciones.ancho, opciones.alto, { dpr: 1, mobil: false });
  log(`Viewport inicial: ${opciones.ancho}×${opciones.alto} @1x`);

  /* --- 3. Navegación y listo --- */
  const tNavegacion = Date.now();
  await pagina.ir(urlFinal);
  let readyS = null;
  try {
    await pagina.esperarListo("window.__listo === true", 20_000);
    readyS = Math.round(((Date.now() - tNavegacion) / 1000) * 100) / 100;
    chequear("window.__listo === true", true, `listo en ${num(readyS, 2)} s`);
  } catch (e) {
    readyS = Math.round(((Date.now() - tNavegacion) / 1000) * 100) / 100;
    chequear("window.__listo === true", false, `no llegó en 20 s: ${e.message.split("\n")[0]}`);
  }
  metricas.ready_s = readyS;
  await dormir(200);

  const hayApp = await pagina.evaluarSeguro("!!(window.__app && typeof window.__app === 'object')");
  chequear("window.__app expuesto", hayApp.ok && hayApp.valor === true, hayApp.valor ? "objeto disponible" : "no existe window.__app");

  /* --- 4. Salud base: errores, red, canvas, overflow, etapas --- */
  const excepciones = pagina.excepciones.filter((e) => !esFavicon(e.url));
  chequear(
    "cero excepciones de JavaScript",
    excepciones.length === 0,
    excepciones.length ? `${excepciones.length}: ${excepciones[0].texto.split("\n")[0].slice(0, 220)}` : "ninguna",
  );

  const erroresConsola = pagina.erroresConsola.filter((e) => !esFavicon(e.origen));
  chequear(
    "cero console.error",
    erroresConsola.length === 0,
    erroresConsola.length ? `${erroresConsola.length}: ${erroresConsola[0].texto.slice(0, 220)}` : "ninguno",
  );

  const fallidas = pagina.peticionesFallidas.filter((p) => !esFavicon(p.url));
  chequear(
    "cero peticiones fallidas",
    fallidas.length === 0,
    fallidas.length ? `${fallidas.length}: ${fallidas[0].url} (${fallidas[0].error})` : "ninguna",
  );

  const httpMal = pagina.respuestasHttp.filter((r) => !esFavicon(r.url));
  chequear(
    "cero respuestas HTTP >= 400",
    httpMal.length === 0,
    httpMal.length ? `${httpMal.length}: ${httpMal[0].estado} ${httpMal[0].url}` : "ninguna",
  );
  const favicons = pagina.respuestasHttp.filter((r) => esFavicon(r.url)).length;
  if (favicons) vlog(`${favicons} respuesta(s) de favicon.ico ignoradas`);

  const muestra = await pagina.evaluarSeguro("(function () { try { return window.__app.muestra(); } catch (e) { return null; } })()");
  const m = muestra.ok ? muestra.valor : null;
  chequear(
    "canvas no vacío (__app.muestra)",
    !!(m && m.noVacio === true),
    m ? `noVacio=${m.noVacio} varianza=${num(m.varianza, 1)} colores=${Array.isArray(m.colores) ? m.colores.length : "?"}` : "muestra() no devolvió datos",
  );

  const lienzo = await pagina.evaluarSeguro(
    `(function () {
      var c = document.querySelector("#lienzo") || document.querySelector("canvas");
      if (!c) return null;
      var b = c.getBoundingClientRect();
      return { w: Math.round(b.width), h: Math.round(b.height), pixeles: [c.width, c.height] };
    })()`,
  );
  chequear(
    "canvas #lienzo presente y con tamaño",
    !!(lienzo.ok && lienzo.valor && lienzo.valor.w > 0 && lienzo.valor.h > 0),
    lienzo.ok && lienzo.valor ? `${lienzo.valor.w}×${lienzo.valor.h} CSS (${lienzo.valor.pixeles[0]}×${lienzo.valor.pixeles[1]} px)` : "no se encontró #lienzo ni <canvas>",
  );

  const desbordeInicial = await pagina.evaluarSeguro(
    `(function () {
      var de = document.documentElement;
      var ancho = Math.max(de.scrollWidth, document.body ? document.body.scrollWidth : 0);
      return { ancho: ancho, cliente: de.clientWidth, interior: window.innerWidth };
    })()`,
  );
  const d0 = desbordeInicial.ok ? desbordeInicial.valor : null;
  chequear(
    `sin desbordamiento horizontal a ${opciones.ancho}px`,
    !!(d0 && d0.ancho - d0.cliente <= 1),
    d0 ? `contenido ${d0.ancho}px / viewport ${d0.cliente}px` : "no se pudo medir",
  );

  const etapasApp = await pagina.evaluarSeguro("(window.__app && Array.isArray(window.__app.etapas)) ? window.__app.etapas : null");
  const etapas = Array.isArray(etapasApp.valor) ? etapasApp.valor : [];
  chequear("al menos 1 etapa declarada", etapas.length >= 1, etapas.length ? `${etapas.length}: ${etapas.map((e) => e.id ?? e.titulo).slice(0, 8).join(", ")}` : "window.__app.etapas vacío o inválido");

  const textosBase = await textosVisibles();
  chequear(
    "inspector/leyenda presente en el DOM",
    !!(textosBase.existe === true),
    textosBase.existe ? "#inspector o [data-caption] encontrados" : "no hay #inspector, [data-caption] ni #caption",
  );

  const capturaEtapa = async (archivo) => {
    const png = await pagina.captura();
    await writeFile(join(dirSalida, archivo), png);
    return png.length;
  };

  /* --- 5. Recorrido de etapas --- */
  let indices = etapas.map((_, i) => i);
  if (opciones.etapas && opciones.etapas.toLowerCase() !== "todas") {
    const pedidos = opciones.etapas
      .split(",")
      .map((n) => Number(n.trim()))
      .filter((n) => Number.isInteger(n) && n >= 0 && n < Math.max(etapas.length, 1));
    if (pedidos.length) indices = pedidos;
    vlog(`etapas seleccionadas a mano: ${indices.join(", ")}`);
  }
  if (!indices.length) indices = [0];

  for (const i of indices) {
    const info = etapas[i] || {};
    const etiqueta = info.titulo || info.id || `etapa ${i + 1}`;
    let ok = true;
    let detalle = "";
    try {
      await cambiarEtapa(i);
    } catch (e) {
      ok = false;
      detalle = e.message.split("\n")[0];
    }
    if (ok) {
      const actual = await etapaActual();
      ok = actual === i;
      detalle = ok ? `etapa ${i + 1}/${etapas.length} · "${etiqueta}"` : `etapaActual()=${JSON.stringify(actual)}, se esperaba ${i}`;
    }
    const textos = await textosVisibles();
    const textoOk = textos.texto && textos.texto.length > 0;
    const archivo = `etapa-${String(i + 1).padStart(2, "0")}.png`;
    let bytes = 0;
    try {
      bytes = await capturaEtapa(archivo);
      capturas.push({ archivo, titulo: `Etapa ${i + 1}${info.titulo ? ` · ${info.titulo}` : ""}`, bytes });
    } catch (e) {
      ok = false;
      detalle = `${detalle} | captura falló: ${e.message}`;
    }
    chequear(`etapa ${i + 1} alcanzada`, ok, detalle);
    chequear(
      `etapa ${i + 1} con texto en inspector/leyenda`,
      !!textoOk,
      textoOk ? `"${textos.texto.slice(0, 90)}"` : textos.existe ? "el panel está vacío" : "sin panel de texto",
    );
    vlog(`captura ${archivo} (${Math.round(bytes / 1024)} KB)`);
  }

  /* --- 6. Clic real en botón de etapa --- */
  if (etapas.length > 1) {
    const destino = 0;
    const rect = await rectDe(`[data-etapa="${destino}"]`);
    if (!rect) {
      chequear(`clic real en [data-etapa="${destino}"]`, false, "no se encontró el botón o no es visible");
    } else {
      await pagina.clic(rect.x, rect.y);
      await dormir(150);
      let ok = true;
      try {
        await pagina.esperar(
          `(function () { var a = window.__app; if (!a) return false; var e = (typeof a.estado === "function") ? a.estado() : null; return !(e && e.transicionando) && a.etapaActual() === ${destino}; })()`,
          { timeout: 20_000, intervalo: 80 },
        );
      } catch (e) {
        ok = false;
      }
      const actual = await etapaActual();
      chequear(
        `clic real en [data-etapa="${destino}"]`,
        ok && actual === destino,
        ok && actual === destino ? `etapaActual()=${actual}` : `etapaActual()=${JSON.stringify(actual)} tras el clic en (${Math.round(rect.x)}, ${Math.round(rect.y)})`,
      );
    }
  }

  /* --- 7. Clic real en un dispositivo del canvas --- */
  const idsApp = await pagina.evaluarSeguro("(window.__app && typeof window.__app.dispositivoIds === 'function') ? window.__app.dispositivoIds() : []");
  const dispositivos = Array.isArray(idsApp.valor) ? idsApp.valor : [];
  if (!dispositivos.length) {
    avisar("clic real en dispositivo", "la app no declara dispositivos (dispositivoIds() vacío): se omite la prueba");
  } else {
    const id = dispositivos[0];
    const posApp = await pagina.evaluarSeguro(
      `(function () { try { return window.__app.posicionEnPantalla(${JSON.stringify(id)}); } catch (e) { return null; } })()`,
    );
    const pos = posApp.ok ? posApp.valor : null;
    const dentro = pos && Number.isFinite(pos.x) && Number.isFinite(pos.y) && pos.x >= 0 && pos.y >= 0 && pos.x <= opciones.ancho && pos.y <= opciones.alto;
    if (!pos) {
      chequear("posicionEnPantalla(id)", false, `devolvió ${JSON.stringify(pos)} para "${id}"`);
    } else if (!dentro) {
      avisar("clic real en dispositivo", `posicionEnPantalla("${id}") = (${Math.round(pos.x)}, ${Math.round(pos.y)}) cae fuera del viewport ${opciones.ancho}×${opciones.alto}`);
    } else {
      await pagina.clic(pos.x, pos.y);
      await dormir(220);
      const selApp = await pagina.evaluarSeguro("(window.__app && typeof window.__app.seleccionActual === 'function') ? window.__app.seleccionActual() : null");
      const seleccion = selApp.ok ? selApp.valor : null;
      const ok = seleccion === id;
      const archivo = `seleccion-${String(id).replace(/[^a-zA-Z0-9._-]+/g, "-").slice(0, 40) || "dispositivo"}.png`;
      let bytes = 0;
      try {
        bytes = await capturaEtapa(archivo);
        capturas.push({ archivo, titulo: `Selección · ${id}`, bytes });
      } catch (e) {
        vlog(`captura de selección falló: ${e.message}`);
      }
      chequear(
        "clic real en canvas selecciona el dispositivo",
        ok,
        ok ? `seleccionActual()="${seleccion}" en (${Math.round(pos.x)}, ${Math.round(pos.y)})` : `seleccionActual()=${JSON.stringify(seleccion)}, se esperaba "${id}"`,
      );
      const textosSel = await textosVisibles();
      if (ok) {
        chequear(
          "el inspector reacciona a la selección",
          !!(textosSel.texto && textosSel.texto.length > 0),
          textosSel.texto ? `"${textosSel.texto.slice(0, 90)}"` : "el inspector sigue vacío",
        );
      }
    }
  }

  /* --- 8. Controles de la UI --- */
  const estadoXray = await leerEstado();
  const botonXray = await pagina.evaluarSeguro(`(function () { var b = document.querySelector('[data-control="xray"]'); if (!b) return false; b.click(); return true; })()`);
  if (!botonXray.ok || botonXray.valor !== true) {
    chequear("botón [data-control=xray]", false, "no existe o no se pudo pulsar");
  } else {
    await dormir(280);
    const despues = await leerEstado();
    const ok = !!(despues && typeof despues.xray === "boolean" && despues.xray !== estadoXray?.xray);
    chequear("xray alterna estado().xray", ok, ok ? `xray: ${estadoXray?.xray} → ${despues.xray}` : `xray sigue en ${JSON.stringify(despues?.xray)}`);
  }

  const slider = await pagina.evaluarSeguro(
    `(function () {
      var s = document.querySelector('input[data-control="despiece"]');
      if (!s) return false;
      s.value = s.max || "100";
      s.dispatchEvent(new Event("input", { bubbles: true }));
      s.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    })()`,
  );
  if (!slider.ok || slider.valor !== true) {
    chequear("slider [data-control=despiece]", false, "no existe input[type=range][data-control=despiece]");
  } else {
    let e = null;
    for (let intento = 0; intento < 25; intento++) {
      await dormir(100);
      e = await leerEstado();
      if (e && typeof e.despiece === "number" && e.despiece > 0.95) break;
    }
    const ok = !!(e && typeof e.despiece === "number" && e.despiece > 0.9);
    chequear("despiece llega a 1 con evento input", ok, `estado().despiece = ${JSON.stringify(e?.despiece)}`);
  }

  const etapaAntes = await etapaActual();
  const botonPlay = await pagina.evaluarSeguro(
    `(function () { var b = document.querySelector('[data-control="reproducir"]'); if (!b) return false; b.click(); return true; })()`,
  );
  if (!botonPlay.ok || botonPlay.valor !== true) {
    chequear("botón [data-control=reproducir]", false, "no existe o no se pudo pulsar");
  } else {
    await dormir(300);
    const aria = await pagina.evaluarSeguro(
      `(function () { var b = document.querySelector('[data-control="reproducir"]'); return b ? b.getAttribute("aria-pressed") : null; })()`,
    );
    let ok = false;
    let detalle = "";
    if (aria.ok && aria.valor === "true") {
      ok = true;
      detalle = "aria-pressed=true";
    } else {
      await dormir(1700);
      const ahora = await etapaActual();
      if (ahora !== etapaAntes) {
        ok = true;
        detalle = `la etapa avanzó de ${etapaAntes} a ${ahora}`;
      } else {
        const e = await leerEstado();
        const marca = e && (e.reproduciendo === true || e.reproducir === true || e.autoAvance === true || e.autoplay === true);
        if (marca) {
          ok = true;
          detalle = "estado() marca la reproducción";
        } else {
          detalle = `no se pudo confirmar: aria-pressed=${JSON.stringify(aria.valor)}, etapa ${etapaAntes} sin cambios`;
        }
      }
    }
    chequear("reproducir arranca la reproducción", ok, detalle);
    await pagina.evaluarSeguro(
      `(function () {
        try { if (window.__app && window.__app.pausar) window.__app.pausar(); } catch (e) {}
        var b = document.querySelector('[data-control="reproducir"]');
        if (b && b.getAttribute("aria-pressed") === "true") b.click();
        return true;
      })()`,
    );
    await dormir(200);
  }

  /* --- 9. Viewports --- */
  // Se recarga el estado inicial para que las capturas responsivas no hereden
  // el despiece o los rayos X de las pruebas de interacción.
  try {
    await pagina.ir(urlFinal);
    await pagina.esperarListo("window.__listo === true", 15000);
    await dormir(500);
  } catch (e) {
    vlog(`no se pudo reiniciar el estado antes de los viewports: ${e.message}`);
  }

  for (const ancho of opciones.widths) {
    const mobil = ancho < 600;
    const alto = mobil ? Math.round(ancho * 2.16) : opciones.alto;
    const dpr = mobil ? 2 : 1;
    await pagina.viewport(ancho, alto, { dpr, mobil });
    await dormir(420);
    const medida = await pagina.evaluarSeguro(
      `(function () {
        var de = document.documentElement;
        var c = document.querySelector("#lienzo") || document.querySelector("canvas");
        var b = c ? c.getBoundingClientRect() : null;
        return {
          cliente: de.clientWidth,
          contenido: Math.max(de.scrollWidth, document.body ? document.body.scrollWidth : 0),
          interior: window.innerWidth,
          canvas: b ? { w: Math.round(b.width), h: Math.round(b.height), px: [c.width, c.height] } : null
        };
      })()`,
    );
    const v = medida.ok ? medida.valor : null;
    const desborde = v ? v.contenido - v.cliente : 999;
    chequear(
      `sin desbordamiento horizontal a ${ancho}px${mobil ? " (móvil)" : ""}`,
      Math.abs(desborde) <= 1,
      v ? `contenido ${v.contenido}px / viewport ${v.cliente}px` : "no se pudo medir",
    );
    chequear(
      `canvas con tamaño a ${ancho}px`,
      !!(v && v.canvas && v.canvas.w > 0 && v.canvas.h > 0),
      v?.canvas ? `${v.canvas.w}×${v.canvas.h} CSS (${v.canvas.px[0]}×${v.canvas.px[1]} px)` : "sin canvas",
    );
    const archivo = `ancho-${ancho}.png`;
    try {
      const png = await pagina.captura();
      await writeFile(join(dirSalida, archivo), png);
      capturas.push({ archivo, titulo: `Viewport ${ancho}px${mobil ? " móvil" : ""}`, bytes: png.length });
      vlog(`captura ${archivo} (${ancho}×${alto} @${dpr}x)`);
    } catch (e) {
      chequear(`captura a ${ancho}px`, false, e.message);
    }
  }

  /* --- 10. Rendimiento a 1440×900 --- */
  await pagina.viewport(opciones.ancho, opciones.alto, { dpr: 1, mobil: false });
  await dormir(350);
  let perf = { msFrame: null, fps: null };
  try {
    perf = (await medirRendimiento()) || perf;
  } catch (e) {
    vlog(`medición de frames falló: ${e.message}`);
  }
  const est = await leerEstado();
  metricas.ms_frame = perf.msFrame ?? null;
  metricas.fps = perf.fps ?? (est?.fps ?? null);
  metricas.llamadas = est?.llamadas ?? null;
  metricas.triangulos = est?.triangulos ?? null;
  metricas.renderer = est?.renderer ?? null;

  if (metricas.renderer === null) {
    const gl = await pagina.evaluarSeguro(
      `(function () {
        var c = document.querySelector("canvas");
        if (!c) return null;
        var gl = c.getContext("webgl2") || c.getContext("webgl");
        if (!gl) return null;
        var d = gl.getExtension("WEBGL_debug_renderer_info");
        return d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : "WebGL sin WEBGL_debug_renderer_info";
      })()`,
    );
    metricas.renderer = gl.ok ? gl.valor : null;
  }

  chequear(
    "60 frames medidos con rAF",
    typeof metricas.ms_frame === "number" && metricas.ms_frame > 0,
    typeof metricas.ms_frame === "number" ? `${num(metricas.ms_frame, 1)} ms/frame · ${num(metricas.fps, 1)} fps` : "no se pudo medir (rAF sin avance)",
  );

  const rendererTexto = String(metricas.renderer || "");
  if (/swiftshader|software|llvmpipe/i.test(rendererTexto)) {
    avisar("renderer en software", `"${rendererTexto}": los ms/frame no son representativos de una GPU real`);
  } else {
    vlog(`renderer: ${rendererTexto || "n/d"}`);
  }

  /* --- 11. Hoja de contacto --- */
  if (capturas.length) {
    try {
      const res = await capturarHoja({
        pagina,
        carpeta: dirSalida,
        entradas: capturas.map((c) => ({ archivo: c.archivo, titulo: c.titulo })),
        salida: join(dirSalida, "hoja-contacto.png"),
        ancho: 1440,
        columnas: 3,
        titulo: "site-check · hoja de contacto",
        pie: `${urlFinal} · ${fechaLocal()} · ${nav.version?.Browser || ""}`,
      });
      chequear("hoja de contacto generada", true, `hoja-contacto.png (${Math.round(res.bytes / 1024)} KB, ${capturas.length} capturas)`);
      capturas.push({ archivo: "hoja-contacto.png", titulo: "Hoja de contacto", bytes: res.bytes });
    } catch (e) {
      chequear("hoja de contacto generada", false, e.message.split("\n")[0]);
    }
  }
}

/* ------------------------------------------------------------------ */
/* Ejecución y reporte                                                 */
/* ------------------------------------------------------------------ */

const reporte = {
  url: "",
  fecha: fechaLocal(),
  navegador: "",
  ancho: opciones.ancho,
  chequeos,
  metricas,
  capturas,
  errores: [],
};

async function main() {
  try {
    await principal();
  } catch (e) {
    chequear("ejecución de site-check", false, e.message);
    reporte.errores.push(e.message);
    log("");
    log(`[error] ${e.message}`);
  } finally {
    try {
      if (pagina) await pagina.cerrar();
    } catch {}
    try {
      if (nav) await nav.cerrar();
    } catch {}
    try {
      if (servidorEstatico) await servidorEstatico.cerrar();
    } catch {}
  }

  const duros = chequeos.filter((c) => c.tipo === "duro");
  const fallidos = duros.filter((c) => !c.ok);
  const avisos = chequeos.filter((c) => c.tipo === "aviso");
  const duracion = (Date.now() - inicioTotal) / 1000;

  reporte.url = urlFinal;
  reporte.navegador = nav?.version?.Browser || nav?.ejecutable || "";
  reporte.ancho = opciones.ancho;
  reporte.duracion_s = Math.round(duracion * 100) / 100;
  reporte.ok = fallidos.length === 0;

  if (dirSalida) {
    try {
      await writeFile(join(dirSalida, "report.json"), `${JSON.stringify(reporte, null, 2)}\n`, "utf8");
    } catch (e) {
      log(`[error] No se pudo escribir report.json: ${e.message}`);
    }
  }

  if (opciones.json) {
    console.log(JSON.stringify(reporte, null, 2));
    process.exit(fallidos.length ? 1 : 0);
  }

  log("");
  log("──────────── resumen ────────────");
  log(`duración total: ${num(duracion, 1)} s · ${duros.length - fallidos.length}/${duros.length} chequeos duros OK${avisos.length ? ` · ${avisos.length} aviso(s)` : ""}`);
  const mm = metricas;
  log(
    `métricas: ready=${num(mm.ready_s, 2)} s · ${num(mm.ms_frame, 1)} ms/frame · ${num(mm.fps, 1)} fps · llamadas=${mm.llamadas ?? "n/d"} · triángulos=${mm.triangulos ?? "n/d"}`,
  );
  log(`renderer: ${mm.renderer || "n/d"}`);
  if (capturas.length) log(`capturas: ${capturas.length} en ${dirSalida}`);
  if (dirSalida) log(`reporte: ${join(dirSalida, "report.json")}`);

  if (fallidos.length) {
    log("");
    log("FALLOS:");
    for (const f of fallidos) log(`  ✗ ${f.nombre} — ${f.detalle}`);
  }
  const avisosLista = avisos.filter((a) => a.tipo === "aviso");
  if (avisosLista.length) {
    log("");
    log("AVISOS:");
    for (const a of avisosLista) log(`  ⚠ ${a.nombre} — ${a.detalle}`);
  }
  log("");
  log(fallidos.length ? "RESULTADO: FALLO" : "RESULTADO: OK");
  process.exit(fallidos.length ? 1 : 0);
}

main();
