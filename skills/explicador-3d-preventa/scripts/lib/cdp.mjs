/**
 * cdp.mjs — lanzador de navegador headless y cliente mínimo de Chrome DevTools Protocol.
 *
 * Uso típico:
 *   import { lanzarNavegador, nuevaPagina } from "./cdp.mjs";
 *   const nav = await lanzarNavegador({ ancho: 1440, alto: 900, gpu: true });
 *   const pagina = await nuevaPagina(nav.puerto);
 *   await pagina.ir("http://127.0.0.1:8080/"); await pagina.viewport(1440, 900);
 *   const png = await pagina.captura({ fullPage: true }); await pagina.cerrar(); await nav.cerrar();
 *
 * Solo módulos nativos (node:http, node:fs, node:child_process) y el WebSocket global de Node >= 22.
 * Nada de dependencias npm. Todos los comandos CDP tienen timeout (30 s por defecto).
 */

import { spawn, execFile } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { buscarEjecutable, dormir } from "./comun.mjs";

export { dormir };

/** Timeout por comando CDP, en milisegundos. */
const TIMEOUT_COMANDO = 30_000;
/** Timeout para tareas lentas (capturas grandes, fullPage). */
const TIMEOUT_LARGO = 90_000;

/* ------------------------------------------------------------------ */
/* Búsqueda del navegador                                              */
/* ------------------------------------------------------------------ */

const NOMBRES_POSIX = ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "chrome", "microsoft-edge", "msedge", "brave-browser"];
const NOMBRES_WIN = ["chrome.exe", "msedge.exe", "chromium.exe", "brave.exe"];

function rutasTipicas() {
  const salida = [];
  if (process.platform === "win32") {
    const raices = [
      process.env["ProgramFiles(x86)"],
      process.env.ProgramFiles,
      process.env.LOCALAPPDATA,
      "C:\\Program Files (x86)",
      "C:\\Program Files",
    ].filter(Boolean);
    const relativas = [
      ["Microsoft", "Edge", "Application", "msedge.exe"],
      ["Google", "Chrome", "Application", "chrome.exe"],
      ["Chromium", "Application", "chrome.exe"],
      ["BraveSoftware", "Brave-Browser", "Application", "brave.exe"],
    ];
    for (const raiz of raices) for (const rel of relativas) salida.push(join(raiz, ...rel));
  } else if (process.platform === "darwin") {
    const bases = ["/Applications", join(process.env.HOME || "", "Applications")];
    const apps = [
      ["Google Chrome.app", "Contents", "MacOS", "Google Chrome"],
      ["Chromium.app", "Contents", "MacOS", "Chromium"],
      ["Microsoft Edge.app", "Contents", "MacOS", "Microsoft Edge"],
      ["Brave Browser.app", "Contents", "MacOS", "Brave Browser"],
    ];
    for (const base of bases) for (const app of apps) salida.push(join(base, ...app));
  } else {
    salida.push(
      "/usr/bin/google-chrome",
      "/usr/bin/google-chrome-stable",
      "/opt/google/chrome/chrome",
      "/usr/bin/chromium",
      "/usr/bin/chromium-browser",
      "/snap/bin/chromium",
      "/usr/bin/microsoft-edge",
      "/usr/bin/microsoft-edge-stable",
    );
  }
  return salida;
}

/**
 * Devuelve la ruta del navegador Chromium/Chrome/Edge disponible.
 * Orden: CHROME_PATH -> rutas típicas de la plataforma -> PATH.
 * @returns {string} ruta absoluta del ejecutable
 * @throws {Error} si no encuentra ninguno (mensaje accionable en español)
 */
export function buscarNavegador() {
  const intentos = [];

  const desdeEnv = (process.env.CHROME_PATH || "").trim();
  if (desdeEnv) {
    const candidato = desdeEnv.replace(/^"|"$/g, "");
    if (existsSync(candidato)) return candidato;
    intentos.push(`${candidato} (CHROME_PATH)`);
  }

  for (const ruta of rutasTipicas()) {
    if (existsSync(ruta)) return ruta;
    intentos.push(ruta);
  }

  const enPath = buscarEjecutable(process.platform === "win32" ? NOMBRES_WIN : NOMBRES_POSIX);
  if (enPath) return enPath;

  throw new Error(
    [
      "No se encontró ningún navegador Chrome, Chromium o Edge.",
      "Define CHROME_PATH con la ruta del ejecutable, por ejemplo:",
      '  PowerShell: $env:CHROME_PATH = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"',
      '  bash/zsh:   export CHROME_PATH="/usr/bin/google-chrome"',
      "Rutas ya probadas:",
      ...intentos.slice(0, 12).map((r) => `  - ${r}`),
    ].join("\n"),
  );
}

/* ------------------------------------------------------------------ */
/* Lanzamiento                                                         */
/* ------------------------------------------------------------------ */

function argumentosLanzamiento({ ancho, alto, dpr, gpu, userDataDir }) {
  const args = [
    "--headless=new",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-extensions",
    "--disable-component-extensions-with-background-pages",
    "--disable-background-networking",
    "--disable-background-timer-throttling",
    "--disable-backgrounding-occluded-windows",
    "--disable-renderer-backgrounding",
    "--disable-hang-monitor",
    "--disable-popup-blocking",
    "--disable-prompt-on-repost",
    "--disable-sync",
    "--disable-default-apps",
    "--disable-dev-shm-usage",
    "--metrics-recording-only",
    "--mute-audio",
    "--hide-scrollbars",
    "--no-service-autorun",
    "--password-store=basic",
    "--use-mock-keychain",
    "--allow-file-access-from-files",
    "--enable-unsafe-swiftshader",
    `--force-device-scale-factor=${dpr}`,
    `--window-size=${ancho},${alto}`,
    `--user-data-dir=${userDataDir}`,
    // puerto 0: el sistema elige uno libre y queda escrito en <user-data-dir>/DevToolsActivePort
    "--remote-debugging-port=0",
  ];

  if (gpu) {
    if (process.platform === "win32") args.push("--use-angle=d3d11");
    // macOS y Linux usan el backend por defecto de ANGLE (Metal / GL): no se fuerza.
  } else {
    args.push("--use-angle=swiftshader");
  }
  if (process.platform === "linux") args.push("--no-sandbox");

  args.push("about:blank");
  return args;
}

async function matarProceso(proceso) {
  if (!proceso || proceso.exitCode !== null || proceso.signalCode) return;
  const terminado = new Promise((listo) => {
    if (proceso.exitCode !== null) return listo();
    proceso.once("exit", () => listo());
    setTimeout(listo, 4000);
  });
  try {
    if (process.platform === "win32") {
      // taskkill /T mata también renderers y utility processes que retienen el perfil
      await new Promise((listo) => {
        execFile("taskkill", ["/PID", String(proceso.pid), "/T", "/F"], { windowsHide: true }, () => listo());
      });
    } else {
      proceso.kill("SIGTERM");
      await dormir(200);
      if (proceso.exitCode === null) proceso.kill("SIGKILL");
    }
  } catch {
    /* el proceso ya no existe */
  }
  await terminado;
}

async function borrarPerfil(dir, intentos = 20) {
  for (let i = 0; i < intentos; i++) {
    try {
      rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
      if (!existsSync(dir)) return true;
    } catch {
      /* bloqueado por un proceso hijo que aún cierra */
    }
    await dormir(150);
  }
  return !existsSync(dir);
}

async function confirmarPuerto(puerto, limiteMs = 8000) {
  const fin = Date.now() + limiteMs;
  while (Date.now() < fin) {
    try {
      const r = await fetch(`http://127.0.0.1:${puerto}/json/version`, { cache: "no-store" });
      if (r.ok) return await r.json();
    } catch {
      /* aún no escucha */
    }
    await dormir(100);
  }
  return null;
}

/**
 * Lanza un navegador headless con depuración remota y espera a que el puerto responda.
 * @param {{ancho?:number, alto?:number, dpr?:number, gpu?:boolean, silencioso?:boolean}} opciones
 * @returns {Promise<{puerto:number, proceso:import("node:child_process").ChildProcess, ejecutable:string, version:any, userDataDir:string, cerrar:()=>Promise<void>}>}
 */
export async function lanzarNavegador({ ancho = 1440, alto = 900, dpr = 1, gpu = true, silencioso = true } = {}) {
  const ejecutable = buscarNavegador();
  const userDataDir = mkdtempSync(join(tmpdir(), "verif-cdp-"));
  const args = argumentosLanzamiento({ ancho, alto, dpr, gpu, userDataDir });

  let falloArranque = null;
  const proceso = spawn(ejecutable, args, {
    stdio: silencioso ? "ignore" : "inherit",
    windowsHide: true,
    detached: false,
  });
  proceso.on("error", (e) => {
    falloArranque = e;
  });

  let puerto = 0;
  let motivo = "";
  const fin = Date.now() + 25_000;
  const archivoPuerto = join(userDataDir, "DevToolsActivePort");

  while (Date.now() < fin) {
    if (falloArranque) {
      motivo = `no se pudo ejecutar ${ejecutable}: ${falloArranque.message}`;
      break;
    }
    if (proceso.exitCode !== null) {
      motivo = `el navegador terminó con código ${proceso.exitCode} antes de abrir el puerto`;
      break;
    }
    if (existsSync(archivoPuerto)) {
      try {
        const primera = readFileSync(archivoPuerto, "utf8").split(/\r?\n/)[0].trim();
        if (/^\d+$/.test(primera)) {
          puerto = Number(primera);
          break;
        }
      } catch {
        /* archivo a medio escribir */
      }
    }
    await dormir(100);
  }

  if (!puerto) {
    await matarProceso(proceso);
    await borrarPerfil(userDataDir);
    throw new Error(
      `No se pudo abrir el puerto de depuración del navegador${motivo ? ` (${motivo})` : ""}.\n` +
        `  Ejecutable: ${ejecutable}\n` +
        "  Prueba a lanzarlo a mano con --headless=new y comprueba que escribe DevToolsActivePort en el user-data-dir.",
    );
  }

  const version = await confirmarPuerto(puerto);
  if (!version) {
    await matarProceso(proceso);
    await borrarPerfil(userDataDir);
    throw new Error(`El navegador abrió el puerto ${puerto} pero /json/version no respondió en 8 s.`);
  }

  let cerrado = false;
  async function cerrar() {
    if (cerrado) return;
    cerrado = true;
    await matarProceso(proceso);
    const limpio = await borrarPerfil(userDataDir);
    if (!limpio) {
      console.warn(`[aviso] No se pudo borrar el perfil temporal: ${userDataDir}`);
    }
  }

  return { puerto, proceso, ejecutable, version, userDataDir, cerrar };
}

/* ------------------------------------------------------------------ */
/* Página                                                              */
/* ------------------------------------------------------------------ */

function formatearExcepcion(detalle, expresion) {
  const ex = detalle.exception || {};
  const texto = ex.description || (ex.value !== undefined ? String(ex.value) : detalle.text || "excepción desconocida");
  const donde = detalle.lineNumber !== undefined ? ` (línea ${detalle.lineNumber}:${detalle.columnNumber ?? 0})` : "";
  const recorte = expresion.length > 160 ? `${expresion.slice(0, 160)}…` : expresion;
  return `${texto}${donde} al evaluar: ${recorte}`;
}

function textoDeArgumentos(args = []) {
  return args
    .map((a) => {
      if (a.type === "string") return a.value;
      if (a.type === "undefined") return "undefined";
      if ("value" in a) return typeof a.value === "string" ? a.value : JSON.stringify(a.value);
      return a.description || a.type;
    })
    .join(" ");
}

async function obtenerObjetivoPagina(puerto) {
  const listar = async () => {
    const r = await fetch(`http://127.0.0.1:${puerto}/json/list`, { cache: "no-store" });
    if (!r.ok) throw new Error(`/json/list respondió ${r.status}`);
    return r.json();
  };

  let lista = await listar();
  let objetivo = lista.find((t) => t.type === "page");
  if (!objetivo) {
    // Los Chrome modernos exigen PUT para crear targets.
    try {
      await fetch(`http://127.0.0.1:${puerto}/json/new?about:blank`, { method: "PUT" });
    } catch {
      try {
        await fetch(`http://127.0.0.1:${puerto}/json/new?about:blank`);
      } catch {
        /* se reintenta listando */
      }
    }
    await dormir(200);
    lista = await listar();
    objetivo = lista.find((t) => t.type === "page");
  }
  if (!objetivo || !objetivo.webSocketDebuggerUrl) {
    throw new Error("El navegador no expuso ningún target de tipo 'page' con webSocketDebuggerUrl.");
  }
  return objetivo;
}

/**
 * Abre una sesión CDP sobre el primer target `page` del navegador.
 * @param {number} puerto puerto devuelto por lanzarNavegador()
 * @returns {Promise<object>} objeto Pagina
 */
export async function nuevaPagina(puerto) {
  if (typeof WebSocket !== "function") {
    throw new Error("Este Node no expone `WebSocket` global. Se requiere Node 22 o superior para hablar CDP sin dependencias.");
  }

  const objetivo = await obtenerObjetivoPagina(puerto);
  const ws = new WebSocket(objetivo.webSocketDebuggerUrl);
  await new Promise((resolver, rechazar) => {
    const temporizador = setTimeout(() => rechazar(new Error(`No se pudo conectar al WebSocket CDP en 15 s (${objetivo.webSocketDebuggerUrl})`)), 15_000);
    ws.onopen = () => {
      clearTimeout(temporizador);
      resolver();
    };
    ws.onerror = (e) => {
      clearTimeout(temporizador);
      rechazar(new Error(`Error de conexión WebSocket CDP: ${e?.message || "desconocido"}`));
    };
  });

  /* --- estado interno --- */
  let siguienteId = 0;
  let abierto = true;
  const pendientes = new Map();
  const escuchas = new Map(); // metodo -> Set(fn)
  const urlsPorPeticion = new Map();

  const erroresConsola = [];
  const excepciones = [];
  const peticionesFallidas = [];
  const respuestasHttp = [];

  function rechazarTodo(motivo) {
    for (const [id, p] of pendientes) {
      clearTimeout(p.temporizador);
      p.rechazar(new Error(`${motivo} (comando pendiente: ${p.metodo})`));
      pendientes.delete(id);
    }
  }

  ws.onclose = () => {
    abierto = false;
    rechazarTodo("Se cerró la conexión CDP: ¿el navegador terminó?");
  };
  ws.onerror = () => {
    abierto = false;
    rechazarTodo("Error en la conexión CDP");
  };

  function emitir(metodo, params) {
    const conjunto = escuchas.get(metodo);
    if (!conjunto) return;
    for (const fn of [...conjunto]) {
      try {
        fn(params);
      } catch (e) {
        console.error(`[aviso] listener de ${metodo} falló: ${e.message}`);
      }
    }
  }

  function recolectar(metodo, p) {
    switch (metodo) {
      case "Runtime.consoleAPICalled": {
        if (p.type !== "error" && p.type !== "assert") break;
        erroresConsola.push({
          tipo: p.type,
          texto: textoDeArgumentos(p.args),
          origen: p.stackTrace?.callFrames?.[0]?.url || "",
          ms: Math.round(p.timestamp || 0),
        });
        break;
      }
      case "Log.entryAdded": {
        const e = p.entry || {};
        // Los fallos de red ya se cuentan en respuestasHttp/peticionesFallidas: aquí solo JS.
        if (e.source === "network") break;
        if (e.level !== "error") break;
        erroresConsola.push({ tipo: "log", texto: e.text || "", origen: e.url || "", ms: Math.round(e.timestamp || 0) });
        break;
      }
      case "Runtime.exceptionThrown": {
        const d = p.exceptionDetails || {};
        excepciones.push({
          texto: d.exception?.description || d.text || "excepción sin descripción",
          url: d.url || "",
          linea: d.lineNumber,
          ms: Math.round(p.timestamp || 0),
        });
        break;
      }
      case "Network.requestWillBeSent": {
        urlsPorPeticion.set(p.requestId, p.request?.url || "");
        break;
      }
      case "Network.loadingFailed": {
        if (p.canceled) break;
        peticionesFallidas.push({
          url: urlsPorPeticion.get(p.requestId) || "(desconocida)",
          error: p.errorText || p.blockedReason || "fallo de red",
          tipo: p.type || "",
        });
        break;
      }
      case "Network.responseReceived": {
        const r = p.response || {};
        if ((r.status || 0) >= 400) {
          respuestasHttp.push({ url: r.url || "", estado: r.status, tipo: p.type || "" });
        }
        break;
      }
      default:
        break;
    }
  }

  ws.onmessage = (evento) => {
    let mensaje;
    try {
      mensaje = JSON.parse(evento.data);
    } catch {
      return;
    }
    if (mensaje.id) {
      const p = pendientes.get(mensaje.id);
      if (!p) return;
      clearTimeout(p.temporizador);
      pendientes.delete(mensaje.id);
      if (mensaje.error) p.rechazar(new Error(`${p.metodo}: ${mensaje.error.message || JSON.stringify(mensaje.error)}`));
      else p.resolver(mensaje.result);
      return;
    }
    if (mensaje.method) {
      recolectar(mensaje.method, mensaje.params || {});
      emitir(mensaje.method, mensaje.params || {});
    }
  };

  /* --- primitivas --- */
  function enviar(metodo, params = {}, { timeout = TIMEOUT_COMANDO } = {}) {
    return new Promise((resolver, rechazar) => {
      if (!abierto) {
        rechazar(new Error(`CDP cerrado: no se puede enviar ${metodo}`));
        return;
      }
      const id = ++siguienteId;
      const temporizador = setTimeout(() => {
        pendientes.delete(id);
        rechazar(new Error(`Timeout de ${timeout} ms esperando la respuesta de ${metodo}`));
      }, timeout);
      pendientes.set(id, { resolver, rechazar, temporizador, metodo });
      try {
        ws.send(JSON.stringify({ id, method: metodo, params }));
      } catch (e) {
        clearTimeout(temporizador);
        pendientes.delete(id);
        rechazar(new Error(`No se pudo enviar ${metodo}: ${e.message}`));
      }
    });
  }

  function alEvento(metodo, fn) {
    if (!escuchas.has(metodo)) escuchas.set(metodo, new Set());
    escuchas.get(metodo).add(fn);
    return () => escuchas.get(metodo)?.delete(fn);
  }

  function unaVez(metodo, timeout = TIMEOUT_COMANDO) {
    return new Promise((resolver) => {
      const quitar = alEvento(metodo, (params) => {
        clearTimeout(temporizador);
        quitar();
        resolver(params);
      });
      const temporizador = setTimeout(() => {
        quitar();
        resolver(null);
      }, timeout);
    });
  }

  async function evaluar(expresion, { awaitPromise = false, returnByValue = true } = {}) {
    const codigo = typeof expresion === "function" ? `(${expresion.toString()})()` : expresion;
    const r = await enviar("Runtime.evaluate", {
      expression: codigo,
      awaitPromise,
      returnByValue,
      userGesture: true,
      includeCommandLineAPI: true,
      allowUnsafeEvalBlockedByCSP: true,
    });
    if (r.exceptionDetails) throw new Error(formatearExcepcion(r.exceptionDetails, codigo));
    return returnByValue ? r.result?.value : r.result;
  }

  async function evaluarSeguro(expresion) {
    try {
      return { ok: true, valor: await evaluar(expresion) };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  }

  async function esperar(expresion, { timeout = 15_000, intervalo = 100 } = {}) {
    const inicio = Date.now();
    let ultimoError = "";
    while (Date.now() - inicio < timeout) {
      const r = await evaluarSeguro(expresion);
      if (r.ok && r.valor) return (Date.now() - inicio) / 1000;
      if (!r.ok) ultimoError = r.error;
      await dormir(intervalo);
    }
    const codigo = typeof expresion === "function" ? expresion.toString() : expresion;
    throw new Error(
      `Timeout de ${timeout} ms esperando la condición: ${codigo.slice(0, 200)}${ultimoError ? `\n  último error: ${ultimoError}` : ""}`,
    );
  }

  async function ir(url, { timeout = 25_000 } = {}) {
    const carga = unaVez("Page.loadEventFired", timeout);
    await enviar("Page.navigate", { url });
    await carga;
    try {
      await esperar("document.readyState === 'complete'", { timeout: 5000, intervalo: 50 });
    } catch {
      /* SPA sin load: se deja pasar y que el llamador espere su propio listo */
    }
    return url;
  }

  async function viewport(ancho, alto, { dpr = 1, mobil = false } = {}) {
    await enviar("Emulation.setDeviceMetricsOverride", {
      width: Math.round(ancho),
      height: Math.round(alto),
      deviceScaleFactor: dpr,
      mobile: !!mobil,
      screenWidth: Math.round(ancho),
      screenHeight: Math.round(alto),
      screenOrientation: { angle: 0, type: alto >= ancho ? "portraitPrimary" : "landscapePrimary" },
    });
    try {
      await enviar("Emulation.setTouchEmulationEnabled", { enabled: !!mobil, maxTouchPoints: mobil ? 5 : 1 });
    } catch {
      /* opcional */
    }
  }

  async function captura({ fullPage = false, formato = "png", calidad } = {}) {
    const params = { format: formato, fromSurface: true, captureBeyondViewport: !!fullPage };
    if (formato === "jpeg" && calidad) params.quality = calidad;
    if (fullPage) {
      const metricas = await enviar("Page.getLayoutMetrics");
      const caja = metricas.cssContentSize || metricas.contentSize || { width: 1440, height: 900 };
      const ancho = Math.max(1, Math.ceil(caja.width));
      const alto = Math.max(1, Math.min(Math.ceil(caja.height), 20_000));
      params.clip = { x: 0, y: 0, width: ancho, height: alto, scale: 1 };
    }
    const r = await enviar("Page.captureScreenshot", params, { timeout: TIMEOUT_LARGO });
    return Buffer.from(r.data, "base64");
  }

  async function clic(x, y, { boton = "left", clicks = 1 } = {}) {
    const buttons = boton === "left" ? 1 : 2;
    await enviar("Input.dispatchMouseEvent", { type: "mouseMoved", x, y, button: "none", buttons: 0 });
    await dormir(20);
    await enviar("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: boton, clickCount: clicks, buttons });
    await dormir(35);
    await enviar("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: boton, clickCount: clicks, buttons: 0 });
    await dormir(20);
  }

  const CLAVES = {
    Enter: { key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: "\r" },
    Tab: { key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 },
    Escape: { key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 },
    Backspace: { key: "Backspace", code: "Backspace", windowsVirtualKeyCode: 8 },
    Delete: { key: "Delete", code: "Delete", windowsVirtualKeyCode: 46 },
    ArrowRight: { key: "ArrowRight", code: "ArrowRight", windowsVirtualKeyCode: 39 },
    ArrowLeft: { key: "ArrowLeft", code: "ArrowLeft", windowsVirtualKeyCode: 37 },
    ArrowUp: { key: "ArrowUp", code: "ArrowUp", windowsVirtualKeyCode: 38 },
    ArrowDown: { key: "ArrowDown", code: "ArrowDown", windowsVirtualKeyCode: 40 },
    " ": { key: " ", code: "Space", windowsVirtualKeyCode: 32, text: " " },
  };

  async function tecla(nombre, { shift = false } = {}) {
    const def = CLAVES[nombre] || { key: nombre, code: nombre, text: nombre };
    const base = { key: def.key, code: def.code, windowsVirtualKeyCode: def.windowsVirtualKeyCode, modifiers: shift ? 8 : 0 };
    await enviar("Input.dispatchKeyEvent", { type: def.text ? "keyDown" : "rawKeyDown", ...base, text: def.text });
    await enviar("Input.dispatchKeyEvent", { type: "keyUp", ...base });
    await dormir(15);
  }

  async function teclas(...nombres) {
    for (const n of nombres) await tecla(n);
  }

  async function escribir(texto) {
    await enviar("Input.insertText", { text: texto });
  }

  async function esperarListo(expresion = "window.__listo === true", timeout = 20_000) {
    return esperar(expresion, { timeout, intervalo: 100 });
  }

  async function cerrar() {
    abierto = false;
    rechazarTodo("Página cerrada por el script");
    try {
      ws.close();
    } catch {
      /* ya cerrado */
    }
  }

  // Habilitación de dominios al crear (obligatorio para recolectar eventos).
  for (const dominio of ["Page", "Runtime", "Log", "Network"]) {
    try {
      await enviar(`${dominio}.enable`, dominio === "Log" ? { maxTotalBufferSize: 1_000_000 } : {});
    } catch (e) {
      if (dominio === "Page") throw new Error(`No se pudo habilitar el dominio CDP ${dominio}: ${e.message}`);
    }
  }

  return {
    // --- API del contrato ---
    enviar,
    ir,
    evaluar,
    evaluarSeguro,
    esperar,
    viewport,
    captura,
    clic,
    teclas,
    tecla,
    escribir,
    cerrar,
    alEvento,
    unaVez,
    esperarListo,
    // --- datos ---
    puerto,
    objetivo,
    erroresConsola,
    excepciones,
    peticionesFallidas,
    respuestasHttp,
  };
}
