/**
 * servidor.mjs — servidor estático nativo (sin dependencias) para verificar un explainer local.
 *
 * Uso: import { servir } from "./servidor.mjs";
 *      const s = await servir("ruta/a/carpeta");       // puerto efímero
 *      console.log(s.url);                              // http://127.0.0.1:53211
 *      await s.cerrar();                                // cierra y libera sockets
 *
 * Escucha solo en 127.0.0.1, envía Cache-Control: no-store, soporta Range (206) y bloquea path traversal.
 */

import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, isAbsolute, join, relative, resolve } from "node:path";

const TIPOS = {
  ".html": "text/html; charset=utf-8",
  ".htm": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".avif": "image/avif",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".wasm": "application/wasm",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".wav": "audio/wav",
  ".glb": "model/gltf-binary",
  ".gltf": "model/gltf+json",
  ".hdr": "application/octet-stream",
  ".exr": "application/octet-stream",
  ".ktx2": "application/octet-stream",
};

function cabecerasBase(extra = {}) {
  return {
    "Cache-Control": "no-store, no-cache, must-revalidate",
    Pragma: "no-cache",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "*",
    "X-Content-Type-Options": "nosniff",
    ...extra,
  };
}

function responderTexto(res, estado, texto, extra = {}) {
  const cuerpo = Buffer.from(texto, "utf8");
  res.writeHead(
    estado,
    cabecerasBase({
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Length": String(cuerpo.length),
      ...extra,
    }),
  );
  res.end(cuerpo);
}

/**
 * Traduce "bytes=a-b" a un rango concreto. Si no es válido devuelve null.
 * @returns {{inicio:number, fin:number}|"invalido"|null}
 */
function interpretarRango(cabecera, tamano) {
  if (!cabecera || !/^bytes=/.test(cabecera)) return null;
  const valor = cabecera.slice(6).trim();
  if (valor.includes(",")) return null; // multi-rango: se sirve el archivo entero
  const [ini, fin] = valor.split("-");
  let inicio;
  let final;
  if (ini === "") {
    const sufijo = Number(fin);
    if (!Number.isFinite(sufijo) || sufijo <= 0) return "invalido";
    inicio = Math.max(0, tamano - sufijo);
    final = tamano - 1;
  } else {
    inicio = Number(ini);
    final = fin === "" || fin === undefined ? tamano - 1 : Number(fin);
  }
  if (!Number.isFinite(inicio) || !Number.isFinite(final) || inicio < 0 || inicio >= tamano || final < inicio) {
    return "invalido";
  }
  return { inicio, fin: Math.min(final, tamano - 1) };
}

/**
 * Arranca un servidor estático para `carpeta`.
 * @param {string} carpeta directorio raíz a servir
 * @param {{puerto?:number, host?:string}} opciones
 * @returns {Promise<{url:string, puerto:number, host:string, raiz:string, cerrar:()=>Promise<void>, incidencias:string[]}>}
 */
export async function servir(carpeta, { puerto = 0, host = "127.0.0.1" } = {}) {
  const raiz = resolve(carpeta);
  const info = await stat(raiz).catch(() => null);
  if (!info || !info.isDirectory()) {
    throw new Error(`No existe la carpeta a servir: ${raiz}`);
  }

  const sockets = new Set();
  const incidencias = [];

  const servidor = createServer(async (req, res) => {
    const metodo = (req.method || "GET").toUpperCase();
    if (metodo !== "GET" && metodo !== "HEAD" && metodo !== "OPTIONS") {
      responderTexto(res, 405, "Método no permitido", { Allow: "GET, HEAD, OPTIONS" });
      return;
    }
    if (metodo === "OPTIONS") {
      res.writeHead(204, cabecerasBase());
      res.end();
      return;
    }

    let ruta;
    try {
      const url = new URL(req.url || "/", `http://${host}`);
      ruta = decodeURIComponent(url.pathname);
    } catch {
      responderTexto(res, 400, "URL malformada");
      return;
    }
    if (ruta.includes("\0")) {
      responderTexto(res, 400, "URL malformada");
      return;
    }

    // Protección contra path traversal: la ruta resuelta debe quedar dentro de la raíz.
    let absoluta = resolve(join(raiz, ruta.replace(/^\/+/, "")));
    const rel = relative(raiz, absoluta);
    if (rel.startsWith("..") || isAbsolute(rel)) {
      responderTexto(res, 403, "Acceso denegado");
      return;
    }

    let datos = await stat(absoluta).catch(() => null);
    if (datos?.isDirectory()) {
      absoluta = join(absoluta, "index.html");
      datos = await stat(absoluta).catch(() => null);
    }
    if (!datos && !extname(absoluta)) {
      // Fallback tipo SPA: rutas sin extensión caen en index.html (permite /?etapa=2 y /etapa/2)
      const indice = join(raiz, "index.html");
      const datosIndice = await stat(indice).catch(() => null);
      if (datosIndice?.isFile()) {
        absoluta = indice;
        datos = datosIndice;
      }
    }
    if (!datos || !datos.isFile()) {
      responderTexto(res, 404, `No encontrado: ${ruta}`);
      return;
    }

    const tipo = TIPOS[extname(absoluta).toLowerCase()] || "application/octet-stream";
    const tamano = datos.size;
    const rango = interpretarRango(req.headers.range, tamano);

    if (rango === "invalido") {
      res.writeHead(416, cabecerasBase({ "Content-Range": `bytes */${tamano}` }));
      res.end();
      return;
    }

    if (rango) {
      res.writeHead(
        206,
        cabecerasBase({
          "Content-Type": tipo,
          "Content-Length": String(rango.fin - rango.inicio + 1),
          "Content-Range": `bytes ${rango.inicio}-${rango.fin}/${tamano}`,
          "Accept-Ranges": "bytes",
          "Last-Modified": datos.mtime.toUTCString(),
        }),
      );
      if (metodo === "HEAD") return res.end();
      createReadStream(absoluta, { start: rango.inicio, end: rango.fin })
        .on("error", () => res.destroy())
        .pipe(res);
      return;
    }

    res.writeHead(
      200,
      cabecerasBase({
        "Content-Type": tipo,
        "Content-Length": String(tamano),
        "Accept-Ranges": "bytes",
        "Last-Modified": datos.mtime.toUTCString(),
      }),
    );
    if (metodo === "HEAD") return res.end();
    createReadStream(absoluta)
      .on("error", () => {
        incidencias.push(`error leyendo ${absoluta}`);
        res.destroy();
      })
      .pipe(res);
  });

  servidor.on("connection", (socket) => {
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
  });
  servidor.on("error", (e) => incidencias.push(`servidor: ${e.message}`));
  servidor.keepAliveTimeout = 2000;

  await new Promise((resolver, rechazar) => {
    servidor.once("error", rechazar);
    servidor.listen(puerto, host, () => {
      servidor.removeListener("error", rechazar);
      resolver();
    });
  });

  const asignado = servidor.address()?.port;
  if (!asignado) throw new Error("El servidor estático no obtuvo puerto.");

  let cerrado = false;
  async function cerrar() {
    if (cerrado) return;
    cerrado = true;
    await new Promise((listo) => {
      servidor.close(() => listo());
      setTimeout(listo, 3000);
    });
    for (const socket of sockets) {
      try {
        socket.destroy();
      } catch {
        /* ya cerrado */
      }
    }
  }

  return { url: `http://${host}:${asignado}`, puerto: asignado, host, raiz, cerrar, incidencias };
}
