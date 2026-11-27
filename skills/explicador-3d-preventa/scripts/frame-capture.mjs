#!/usr/bin/env node
/**
 * frame-capture.mjs — captura del recorrido de un explainer 3D: un PNG por etapa o un vídeo real.
 *
 * Uso: node scripts/frame-capture.mjs <carpeta|url> [--out frames] [--etapas todas|0,2] [--espera 1200]
 *        [--ancho 1600] [--alto 900] [--video clip.mp4] [--fps 30] [--segundos 12] [--tira] [--etapa-loop 1]
 * Ejemplo: node scripts/frame-capture.mjs _tmp/verificacion --out _tmp/verificacion/frames --tira
 *
 * Modo por defecto: fija irAEtapa(i,{instantaneo:true}), espera --espera y guarda etapa-01.png…
 * con --video graba en tiempo real con Page.startScreencast (JPEG: el PNG del navegador sólo da
 * ~1-7 fps), materializa cuadros/0001.png y codifica H.264 yuv420p con ffmpeg si está en PATH.
 */

import { mkdir, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";

import { lanzarNavegador, nuevaPagina, dormir } from "./lib/cdp.mjs";
import { buscarFfmpeg, fechaLocal, num } from "./lib/comun.mjs";
import { capturarHoja } from "./lib/hoja.mjs";
import { servir } from "./lib/servidor.mjs";

const AYUDA = `frame-capture — captura etapas o graba el recorrido de un explainer 3D

  node scripts/frame-capture.mjs <carpeta|url> [opciones]

  <carpeta|url>      carpeta con index.html o URL http(s) ya servida
  --out <dir>        carpeta de salida (por defecto: frames)
  --etapas <sel>     "todas" o índices separados por comas (por defecto: todas)
  --espera <ms>      espera tras fijar cada etapa (por defecto: 1200)
  --ancho <px>       ancho del viewport (por defecto: 1600)
  --alto <px>        alto del viewport (por defecto: 900)
  --video <archivo>  graba el recorrido y codifica MP4 H.264 (yuv420p)
  --fps <n>          fotogramas por segundo objetivo del vídeo (por defecto: 30)
  --segundos <n>     duración del vídeo (por defecto: 12)
  --tira             genera tira.png con las capturas y sus etiquetas
  --etapa-loop <i>   etapa por la que arranca y a la que vuelve el recorrido del vídeo (por defecto: 0)
  --ayuda            esta ayuda
`;

/* ------------------------------------------------------------------ */
/* Argumentos                                                          */
/* ------------------------------------------------------------------ */

function parsearArgs(argv) {
  const o = {
    objetivo: null,
    out: "frames",
    etapas: "todas",
    espera: 1200,
    ancho: 1600,
    alto: 900,
    video: null,
    fps: 30,
    segundos: 12,
    tira: false,
    etapaLoop: 0,
  };

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const valor = (nombre) => {
      if (a.startsWith(`${nombre}=`)) return a.slice(nombre.length + 1);
      if (a === nombre) return argv[++i];
      return undefined;
    };
    let v;
    if (a === "--ayuda" || a === "-h" || a === "--help") {
      console.log(AYUDA);
      process.exit(0);
    } else if ((v = valor("--out")) !== undefined) o.out = v;
    else if ((v = valor("--etapas")) !== undefined) o.etapas = v.trim();
    else if ((v = valor("--espera")) !== undefined) o.espera = Math.max(0, Number(v) || 0);
    else if ((v = valor("--ancho")) !== undefined) o.ancho = Math.max(320, Number(v) || 1600);
    else if ((v = valor("--alto")) !== undefined) o.alto = Math.max(240, Number(v) || 900);
    else if ((v = valor("--video")) !== undefined) o.video = v;
    else if ((v = valor("--fps")) !== undefined) o.fps = Math.min(120, Math.max(1, Number(v) || 30));
    else if ((v = valor("--segundos")) !== undefined) o.segundos = Math.max(1, Number(v) || 12);
    else if ((v = valor("--etapa-loop")) !== undefined) o.etapaLoop = Math.max(0, Number(v) || 0);
    else if (a === "--tira") o.tira = true;
    else if (a.startsWith("-")) throw new Error(`Opción desconocida: ${a}\n\n${AYUDA}`);
    else if (!o.objetivo) o.objetivo = a;
    else throw new Error(`Sobra un argumento: ${a}`);
  }

  if (!o.objetivo) throw new Error(`Falta la carpeta o URL a capturar.\n\n${AYUDA}`);
  return o;
}

const opciones = (() => {
  try {
    return parsearArgs(process.argv.slice(2));
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
})();

const aprox = (n, d = 1) => num(n, d);

/* ------------------------------------------------------------------ */
/* Utilidades de captura                                               */
/* ------------------------------------------------------------------ */

/** Cambia de etapa esperando a que termine la transición. */
async function cambiarEtapa(pagina, i, { instantaneo = false } = {}) {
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
    return !(e && e.transicionando) && a.etapaActual() === ${i};
  })()`;
  await dormir(90);
  await pagina.esperar(condicion, { timeout: 20_000, intervalo: 80 });
  await dormir(120);
}

/**
 * Reduce los cuadros crudos a la cadencia pedida: elige, para cada instante k/fps, el cuadro más
 * próximo sin reutilizar ninguno. Nunca duplica: si no hay suficiente material, devuelve menos.
 */
function ajustarCadencia(crudos, fps, segundos) {
  if (crudos.length <= 1) return crudos;
  const t0 = crudos[0].ts;
  const dt = 1 / fps;
  const maximo = Math.max(1, Math.min(crudos.length, Math.round(segundos * fps)));
  const elegidos = [];
  let cursor = 0;
  for (let k = 0; k < maximo; k++) {
    const objetivo = t0 + k * dt;
    // Avanza hasta el primer cuadro aún no usado cuyo instante alcance el objetivo.
    while (cursor < crudos.length && crudos[cursor].ts < objetivo - dt * 0.5) cursor++;
    if (cursor >= crudos.length) break;
    elegidos.push(crudos[cursor]);
    cursor++;
  }
  return elegidos.length ? elegidos : [crudos[0]];
}

/* ------------------------------------------------------------------ */
/* Programa                                                            */
/* ------------------------------------------------------------------ */

async function main() {
  const inicio = Date.now();
  const dirSalida = resolve(opciones.out);
  await mkdir(dirSalida, { recursive: true });

  let nav = null;
  let pagina = null;
  let servidor = null;
  let url = "";
  const frames = [];
  let infoVideo = null;
  let tira = null;
  let etapasTitulos = [];

  try {
    /* --- origen --- */
    if (/^(https?|file):\/\//i.test(opciones.objetivo)) {
      url = opciones.objetivo;
      console.log(`Origen: URL directa ${url}`);
    } else {
      const ruta = resolve(opciones.objetivo);
      const info = await stat(ruta).catch(() => null);
      if (!info) throw new Error(`No existe la carpeta ni el archivo: ${ruta}`);
      servidor = await servir(info.isDirectory() ? ruta : dirname(ruta));
      url = info.isDirectory() ? `${servidor.url}/` : `${servidor.url}/${encodeURIComponent(ruta.split(/[\\/]/).pop())}`;
      console.log(`Origen: ${ruta} servido en ${url}`);
    }

    /* --- navegador --- */
    nav = await lanzarNavegador({ ancho: opciones.ancho, alto: opciones.alto, dpr: 1, gpu: true, silencioso: true });
    console.log(`Navegador: ${nav.version?.Browser || nav.ejecutable} (puerto ${nav.puerto})`);
    pagina = await nuevaPagina(nav.puerto);
    await pagina.viewport(opciones.ancho, opciones.alto, { dpr: 1, mobil: false });
    await pagina.ir(url);
    await pagina.esperarListo("window.__listo === true", 20_000).catch(() => {
      console.warn("[aviso] window.__listo no llegó a true en 20 s: se continúa igualmente");
    });
    await dormir(250);

    const etapasApp = await pagina.evaluarSeguro("(window.__app && Array.isArray(window.__app.etapas)) ? window.__app.etapas : []");
    const etapas = Array.isArray(etapasApp.valor) ? etapasApp.valor : [];
    etapasTitulos = etapas.map((e, i) => e?.titulo || e?.id || `Etapa ${i + 1}`);

    let indices = etapas.map((_, i) => i);
    if (opciones.etapas.toLowerCase() !== "todas") {
      const pedidos = opciones.etapas
        .split(",")
        .map((n) => Number(n.trim()))
        .filter((n) => Number.isInteger(n) && n >= 0 && n < Math.max(etapas.length, 1));
      if (pedidos.length) indices = pedidos;
    }
    if (!indices.length) indices = [0];
    console.log(`Etapas: ${etapas.length} declaradas · se capturan ${indices.length} (${indices.join(", ")})`);

    /* --- modo vídeo --- */
    if (opciones.video) {
      infoVideo = await grabarVideo({ pagina, dirSalida, indices, etapas, etapasTitulos });
    }

    /* --- modo por defecto: un PNG por etapa --- */
    if (!opciones.video) {
      for (let k = 0; k < indices.length; k++) {
        const i = indices[k];
        const archivo = `etapa-${String(k + 1).padStart(2, "0")}.png`;
        const titulo = etapasTitulos[i] || `Etapa ${i + 1}`;
        try {
          await cambiarEtapa(pagina, i, { instantaneo: true });
          if (opciones.espera > 0) await dormir(opciones.espera);
          const t = Date.now() - inicio;
          const estado = await pagina.evaluarSeguro("(window.__app && typeof window.__app.estado === 'function') ? window.__app.estado() : null");
          const png = await pagina.captura();
          await writeFile(join(dirSalida, archivo), png);
          const e = estado.ok ? estado.valor : null;
          frames.push({
            indice: k,
            etapa: i,
            etapaId: etapas[i]?.id ?? null,
            titulo,
            archivo,
            t_ms: t,
            bytes: png.length,
            fps: e?.fps ?? null,
            llamadas: e?.llamadas ?? null,
            triangulos: e?.triangulos ?? null,
            renderer: e?.renderer ?? null,
          });
          console.log(`  ✓ ${archivo} · etapa ${i + 1} "${titulo}" · ${Math.round(png.length / 1024)} KB · ${t} ms`);
        } catch (e) {
          console.log(`  ✗ ${archivo} · etapa ${i + 1} falló: ${e.message.split("\n")[0]}`);
        }
      }
    }

    /* --- tira de contacto --- */
    if (opciones.tira) {
      const entradas = frames.length
        ? frames.map((f) => ({ archivo: f.archivo, titulo: `Etapa ${f.etapa + 1}`, pie: f.titulo }))
        : (infoVideo?.muestras ?? []).map((m) => ({ archivo: m.archivo, titulo: m.titulo, pie: m.pie }));
      if (!entradas.length) {
        console.warn("[aviso] --tira sin capturas: no se genera tira.png");
      } else {
        const columnas = entradas.length <= 6 ? entradas.length : 3;
        const anchoTira = Math.min(2560, Math.max(1200, columnas * 520 + 52));
        try {
          const res = await capturarHoja({
            pagina,
            carpeta: dirSalida,
            entradas,
            salida: join(dirSalida, "tira.png"),
            ancho: anchoTira,
            columnas,
            titulo: "Tira de cuadros",
            pie: `${url} · ${fechaLocal()}`,
            separacion: 12,
            tamanoTitulo: 13,
          });
          tira = { archivo: "tira.png", bytes: res.bytes, columnas };
          console.log(`  ✓ tira.png · ${entradas.length} cuadro(s) · ${columnas} columna(s) · ${Math.round(res.bytes / 1024)} KB`);
        } catch (e) {
          console.log(`  ✗ tira.png falló: ${e.message.split("\n")[0]}`);
        }
      }
    }
  } catch (e) {
    console.error(`[error] ${e.message}`);
  } finally {
    try {
      if (pagina) await pagina.cerrar();
    } catch {}
    try {
      if (nav) await nav.cerrar();
    } catch {}
    try {
      if (servidor) await servidor.cerrar();
    } catch {}
  }

  /* --- frames.json --- */
  const duracion = (Date.now() - inicio) / 1000;
  const resumen = {
    url,
    fecha: fechaLocal(),
    navegador: nav?.version?.Browser || nav?.ejecutable || "",
    ancho: opciones.ancho,
    alto: opciones.alto,
    espera_ms: opciones.espera,
    etapas: etapasTitulos,
    etapa_loop: opciones.etapaLoop,
    frames,
    video: infoVideo,
    tira,
    duracion_s: Math.round(duracion * 100) / 100,
  };
  try {
    await writeFile(join(dirSalida, "frames.json"), `${JSON.stringify(resumen, null, 2)}\n`, "utf8");
  } catch (e) {
    console.error(`[aviso] no se pudo escribir frames.json: ${e.message}`);
  }

  /* --- resumen final --- */
  console.log("");
  console.log("──────────── resumen ────────────");
  if (frames.length) {
    console.log(`etapas capturadas: ${frames.length} en ${dirSalida}`);
    console.log(`tamaño: ${opciones.ancho}×${opciones.alto} @1x · espera ${opciones.espera} ms por etapa`);
  }
  if (infoVideo) {
    console.log(
      `vídeo: ${infoVideo.archivo || "(sin codificar)"} · ${infoVideo.cuadros} cuadro(s) · ${aprox(infoVideo.segundosReales, 2)} s reales · ` +
        `fps pedido ${infoVideo.fpsPedido} / fps real ${aprox(infoVideo.fpsReal, 1)}`,
    );
    if (infoVideo.aviso) console.log(`  ⚠ ${infoVideo.aviso}`);
  }
  if (tira) console.log(`tira: ${tira.archivo} (${Math.round(tira.bytes / 1024)} KB)`);
  console.log(`frames.json: ${join(dirSalida, "frames.json")}`);
  console.log(`duración total: ${aprox(duracion, 1)} s`);

  const algo = frames.length > 0 || (infoVideo && infoVideo.cuadros > 0);
  console.log("");
  console.log(algo ? "RESULTADO: OK" : "RESULTADO: FALLO (no se capturó nada)");
  process.exit(algo ? 0 : 1);
}

/* ------------------------------------------------------------------ */
/* Modo vídeo                                                          */
/* ------------------------------------------------------------------ */

async function grabarVideo({ pagina, dirSalida, indices, etapas, etapasTitulos }) {
  const dirCuadros = join(dirSalida, "cuadros");
  const dirCrudos = join(dirCuadros, "_crudos");
  const dirSel = join(dirCuadros, "_seleccion");
  await mkdir(dirCrudos, { recursive: true });
  await mkdir(dirSel, { recursive: true });

  const totalMs = opciones.segundos * 1000;
  const orden = (() => {
    const n = indices.length;
    const pos = indices.includes(opciones.etapaLoop) ? indices.indexOf(opciones.etapaLoop) : Math.min(opciones.etapaLoop, n - 1);
    return [...indices.slice(pos), ...indices.slice(0, pos)];
  })();

  console.log(
    `Vídeo: ${opciones.segundos} s a ${opciones.fps} fps · recorrido ${orden.map((i) => i + 1).join("→")} · arranque en la etapa ${orden[0] + 1}`,
  );

  // Pausa un autoplay previo: el recorrido lo dirige este script.
  await pagina.evaluarSeguro("(function () { try { if (window.__app && window.__app.pausar) window.__app.pausar(); } catch (e) {} return true; })()");

  const crudos = [];
  let contador = 0;
  const inicioVideo = Date.now();

  const recorrido = () =>
    (async () => {
      const porEtapa = Math.max(500, totalMs / Math.max(1, orden.length));
      for (const i of orden) {
        if (Date.now() - inicioVideo >= totalMs) break;
        try {
          await cambiarEtapa(pagina, i, { instantaneo: false });
        } catch (e) {
          console.warn(`  [aviso] no se pudo cambiar a la etapa ${i + 1}: ${e.message.split("\n")[0]}`);
        }
        await dormir(Math.max(0, Math.min(porEtapa, totalMs - (Date.now() - inicioVideo))));
      }
    })();

  const visor = recorrido();

  const quitar = pagina.alEvento("Page.screencastFrame", (p) => {
    contador += 1;
    const nombre = `${String(contador).padStart(4, "0")}.jpg`;
    const ts = Number(p.metadata?.timestamp) || (Date.now() - inicioVideo) / 1000;
    crudos.push({ nombre, ext: "jpg", ts, bytes: p.data.length });
    // 1) se confirma el cuadro para que el navegador siga emitiendo; 2) se escribe sin bloquear.
    pagina.enviar("Page.screencastFrameAck", { sessionId: p.sessionId }).catch(() => {});
    writeFile(join(dirCrudos, nombre), Buffer.from(p.data, "base64")).catch(() => {});
  });

  // JPEG, no PNG: codificar PNG en el navegador limita el screencast a ~1-7 fps;
  // JPEG llega a ~20-27 fps a 1600×900 (medido). Los PNG de cuadros/ se materializan luego.
  let usarScreencast = true;
  const tScreencast = Date.now();
  try {
    await pagina.enviar("Page.startScreencast", {
      format: "jpeg",
      quality: 92,
      maxWidth: Math.round(opciones.ancho),
      maxHeight: Math.round(opciones.alto),
      everyNthFrame: 1,
    });
  } catch (e) {
    usarScreencast = false;
    console.warn(`  [aviso] Page.startScreencast no disponible (${e.message.split("\n")[0]}): se captura con captureScreenshot`);
  }

  await Promise.all([visor, dormir(totalMs)]);
  if (usarScreencast) {
    try {
      await pagina.enviar("Page.stopScreencast");
    } catch {}
  }
  quitar();
  console.log(`  · screencast: ${crudos.length} cuadro(s) en ${aprox((Date.now() - tScreencast) / 1000, 1)} s`);

  // Si el screencast no emitió nada, se cae a Page.captureScreenshot en bucle (más lento y en PNG).
  if (crudos.length < 2) {
    console.warn(`  [aviso] el screencast emitió ${crudos.length} cuadro(s): se reintenta con captureScreenshot`);
    for (const f of await readdir(dirCrudos).catch(() => [])) await rm(join(dirCrudos, f), { force: true }).catch(() => {});
    crudos.length = 0;
    contador = 0;
    const visor2 = recorrido();
    const t0 = Date.now();
    while (Date.now() - t0 < totalMs) {
      const nombre = `${String(crudos.length + 1).padStart(4, "0")}.png`;
      try {
        const png = await pagina.captura();
        await writeFile(join(dirCrudos, nombre), png);
        crudos.push({ nombre, ext: "png", ts: (Date.now() - t0) / 1000, bytes: png.length });
      } catch (e) {
        console.warn(`  [aviso] captura falló: ${e.message.split("\n")[0]}`);
        break;
      }
    }
    await Promise.race([visor2, dormir(3000)]);
    console.log(`  · captureScreenshot: ${crudos.length} cuadro(s) (más lento, se reporta)`);
  }

  /* --- selección y cadencia --- */
  const elegidos = ajustarCadencia(crudos, opciones.fps, opciones.segundos);
  const ext = elegidos[0]?.ext || "jpg";

  for (const dir of [dirCuadros, dirSel]) {
    for (const f of await readdir(dir).catch(() => [])) {
      if (/^\d{4}\.(png|jpg)$/.test(f)) await rm(join(dir, f), { force: true }).catch(() => {});
    }
  }
  for (let i = 0; i < elegidos.length; i++) {
    await rename(join(dirCrudos, elegidos[i].nombre), join(dirSel, `${String(i + 1).padStart(4, "0")}.${ext}`)).catch(() => {});
  }

  const t0 = elegidos[0]?.ts ?? 0;
  const t1 = elegidos[elegidos.length - 1]?.ts ?? 0;
  const segundosReales = elegidos.length > 1 ? Math.max(0.001, t1 - t0) : elegidos.length / opciones.fps;
  const fpsReal = elegidos.length > 1 ? (elegidos.length - 1) / segundosReales : opciones.fps;
  const fpsEntrada = Math.max(1, Math.round(fpsReal * 1000) / 1000);

  const info = {
    archivo: null,
    cuadros: elegidos.length,
    crudos: crudos.length,
    descartados: Math.max(0, crudos.length - elegidos.length),
    fpsPedido: opciones.fps,
    fpsReal: Math.round(fpsReal * 10) / 10,
    segundosReales: Math.round(segundosReales * 100) / 100,
    formatoCuadros: ext,
    aviso: null,
    muestras: [],
  };

  if (elDescarteEsPerdida(fpsReal, opciones.fps, crudos.length)) {
    info.aviso =
      `la captura real quedó en ${aprox(fpsReal, 1)} fps frente a los ${opciones.fps} fps pedidos ` +
      `(${elegidos.length} cuadros en ${aprox(segundosReales, 2)} s). No se duplicaron cuadros: el vídeo conserva el tiempo real.`;
  }

  const ffmpeg = buscarFfmpeg();
  const rutaSalida = resolve(opciones.video);

  /* --- materializar cuadros/0001.png --- */
  const patronSel = join(dirSel, `%04d.${ext}`);
  let formatoFinal = ext;
  const tConversion = Date.now();
  if (ffmpeg && ext !== "png") {
    try {
      const { execFileSync } = await import("node:child_process");
      // compression_level 1: PNG sin pérdida pero rápido (~40 ms/cuadro frente a ~120 ms en nivel 3).
      execFileSync(
        ffmpeg,
        ["-y", "-loglevel", "error", "-framerate", String(fpsEntrada), "-i", patronSel, "-compression_level", "1", join(dirCuadros, "%04d.png")],
        { stdio: "pipe", timeout: 600_000, windowsHide: true },
      );
      formatoFinal = "png";
    } catch (e) {
      const salida = e.stderr ? String(e.stderr).slice(-300) : e.message;
      console.warn(`  [aviso] no se pudieron convertir los cuadros a PNG: ${salida.trim()}`);
    }
  }
  if (formatoFinal !== "png") {
    // Sin ffmpeg no hay decodificador JPEG nativo: se conservan los .jpg tal cual.
    for (let i = 0; i < elegidos.length; i++) {
      const nombre = `${String(i + 1).padStart(4, "0")}.${ext}`;
      await rename(join(dirSel, nombre), join(dirCuadros, nombre)).catch(() => {});
    }
    console.warn(`  [aviso] los cuadros quedan como .${ext} en cuadros/ (sin ffmpeg no se pueden convertir a PNG)`);
  } else {
    const n = (await readdir(dirCuadros).catch(() => [])).filter((f) => /^\d{4}\.png$/.test(f)).length;
    console.log(`  ✓ cuadros: ${n} PNG en ${dirCuadros} (${aprox((Date.now() - tConversion) / 1000, 1)} s)`);
  }
  info.formatoCuadros = formatoFinal;

  /* --- muestras para la tira --- */
  if (elegidos.length) {
    const usados = new Set();
    info.muestras = [0, 0.25, 0.5, 0.75, 1]
      .map((f) => Math.min(elegidos.length - 1, Math.round(f * (elegidos.length - 1))))
      .filter((i) => (usados.has(i) ? false : (usados.add(i), true)))
      .map((i) => ({
        archivo: `cuadros/${String(i + 1).padStart(4, "0")}.${formatoFinal}`,
        titulo: `Cuadro ${i + 1}`,
        pie: `t=${aprox(elegidos[i].ts - t0, 2)} s`,
      }));
  }

  await rm(dirCrudos, { recursive: true, force: true }).catch(() => {});

  /* --- codificación del vídeo --- */
  if (!ffmpeg) {
    console.warn("  [aviso] ffmpeg no está en PATH: no se genera el vídeo, se conservan los cuadros.");
    info.aviso = [info.aviso, "ffmpeg no disponible: quedan los cuadros y no hay MP4"].filter(Boolean).join(" · ");
    await rm(dirSel, { recursive: true, force: true }).catch(() => {});
    return info;
  }
  if (!elegidos.length) {
    console.warn("  [aviso] no hay cuadros para codificar.");
    await rm(dirSel, { recursive: true, force: true }).catch(() => {});
    return info;
  }

  await mkdir(dirname(rutaSalida), { recursive: true });
  // Se codifica desde los PNG materializados: con entrada JPEG el codificador marca yuvj420p
  // (rango completo) en vez del yuv420p estándar que se quiere entregar.
  const patronVideo = join(dirCuadros, `%04d.${formatoFinal}`);
  const args = [
    "-y",
    "-loglevel",
    "error",
    "-framerate",
    String(fpsEntrada),
    "-i",
    patronVideo,
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-crf",
    "20",
    "-pix_fmt",
    "yuv420p",
    "-color_range",
    "tv",
    // libx264 exige dimensiones pares con yuv420p
    "-vf",
    "scale=trunc(iw/2)*2:trunc(ih/2)*2",
    rutaSalida,
  ];
  try {
    const { execFileSync } = await import("node:child_process");
    execFileSync(ffmpeg, args, { stdio: "pipe", timeout: 600_000, windowsHide: true });
    const infoSalida = await stat(rutaSalida);
    info.archivo = rutaSalida;
    info.bytes = infoSalida.size;
    console.log(`  ✓ ${rutaSalida} · ${Math.round(infoSalida.size / 1024)} KB · H.264 yuv420p · ${aprox(fpsEntrada, 2)} fps de entrada`);
  } catch (e) {
    const salida = e.stderr ? String(e.stderr).slice(-400) : e.message;
    console.warn(`  [aviso] ffmpeg falló: ${salida.trim()}`);
    info.aviso = [info.aviso, "ffmpeg falló: se conservan los cuadros"].filter(Boolean).join(" · ");
  }
  await rm(dirSel, { recursive: true, force: true }).catch(() => {});
  return info;
}

/** ¿Se capturó de verdad menos fps de los pedidos? */
function elDescarteEsPerdida(fpsReal, fpsPedido, crudos) {
  if (crudos < 2) return true;
  return fpsReal < fpsPedido * 0.9;
}

main();
