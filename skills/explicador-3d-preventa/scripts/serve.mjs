#!/usr/bin/env node
// -----------------------------------------------------------------------------
// serve.mjs · servidor estático mínimo para ver el explainer (ES modules lo exigen).
//
//   node scripts/serve.mjs examples/fortigate-flow
//   node scripts/serve.mjs . --puerto 8080 --abrir
//
// Sin dependencias. Responde Range (necesario para vídeo) y evita path traversal.
// -----------------------------------------------------------------------------
import http from "node:http";
import { createReadStream, statSync, existsSync } from "node:fs";
import { extname, join, normalize, resolve, sep } from "node:path";
import { exec } from "node:child_process";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".map": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
};

const argv = process.argv.slice(2);
let carpeta = ".";
let puerto = 8000;
let abrir = false;
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === "--puerto" || argv[i] === "--port") puerto = Number(argv[++i]);
  else if (argv[i] === "--abrir" || argv[i] === "--open") abrir = true;
  else if (argv[i] === "--ayuda" || argv[i] === "-h") abrir = false;
  else carpeta = argv[i];
}
const raiz = resolve(carpeta);
if (!existsSync(raiz) || !statSync(raiz).isDirectory()) {
  console.error(`No existe la carpeta: ${raiz}`);
  process.exit(1);
}

const servidor = http.createServer((req, res) => {
  try {
    const url = new URL(req.url, "http://local");
    let ruta = decodeURIComponent(url.pathname);
    if (ruta.endsWith("/")) ruta += "index.html";
    const objetivo = normalize(join(raiz, ruta));
    if (!objetivo.startsWith(raiz + sep) && objetivo !== raiz) {
      res.writeHead(403).end("Prohibido");
      return;
    }
    if (!existsSync(objetivo) || statSync(objetivo).isDirectory()) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("No encontrado: " + ruta);
      return;
    }
    const stats = statSync(objetivo);
    const tipo = MIME[extname(objetivo).toLowerCase()] || "application/octet-stream";
    const cabeceras = {
      "Content-Type": tipo,
      "Cache-Control": "no-store",
      "Accept-Ranges": "bytes",
      "Access-Control-Allow-Origin": "*",
    };
    if (req.method === "HEAD") {
      res.writeHead(200, { ...cabeceras, "Content-Length": stats.size }).end();
      return;
    }
    const rango = req.headers.range;
    if (rango) {
      const m = /^bytes=(\d*)-(\d*)$/.exec(rango.trim());
      if (m) {
        const inicio = m[1] ? Number(m[1]) : 0;
        const fin = m[2] ? Math.min(Number(m[2]), stats.size - 1) : stats.size - 1;
        if (inicio <= fin && inicio < stats.size) {
          res.writeHead(206, {
            ...cabeceras,
            "Content-Range": `bytes ${inicio}-${fin}/${stats.size}`,
            "Content-Length": fin - inicio + 1,
          });
          createReadStream(objetivo, { start: inicio, end: fin }).pipe(res);
          return;
        }
      }
      res.writeHead(416, { "Content-Range": `bytes */${stats.size}` }).end();
      return;
    }
    res.writeHead(200, { ...cabeceras, "Content-Length": stats.size });
    createReadStream(objetivo).pipe(res);
  } catch (error) {
    res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" }).end("Error interno: " + error.message);
  }
});

servidor.on("error", (error) => {
  if (error.code === "EADDRINUSE" && puerto < 65535) {
    console.warn(`Puerto ${puerto} ocupado; probando ${puerto + 1}…`);
    puerto++;
    servidor.listen(puerto, "127.0.0.1");
  } else {
    console.error(error.message);
    process.exit(1);
  }
});

servidor.listen(puerto, "127.0.0.1", () => {
  const url = `http://127.0.0.1:${puerto}/`;
  console.log(`\n  Explicador servido en ${url}`);
  console.log(`  Carpeta: ${raiz}`);
  console.log("  Ctrl+C para detener.\n");
  if (abrir) {
    const comando = process.platform === "win32" ? `start "" "${url}"` : process.platform === "darwin" ? `open "${url}"` : `xdg-open "${url}"`;
    exec(comando, () => {});
  }
});

process.on("SIGINT", () => {
  servidor.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 500);
});
