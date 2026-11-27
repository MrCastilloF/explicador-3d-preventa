/**
 * hoja.mjs — hoja de contacto / tira de cuadros compartida por site-check y frame-capture.
 *
 * Uso: import { capturarHoja } from "./hoja.mjs";
 *      await capturarHoja({ pagina, carpeta: dirSalida, entradas, salida: join(dirSalida, "hoja-contacto.png") });
 *
 * Escribe un HTML temporal en `carpeta`, lo sirve con el servidor interno, lo abre con el mismo
 * navegador CDP, espera a que carguen las imágenes y hace una captura fullPage. Borra el HTML al final.
 */

import { rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { dormir } from "./comun.mjs";
import { servir } from "./servidor.mjs";

function escapar(texto) {
  return String(texto ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function generarHtml({ entradas, ancho, columnas, titulo, pie, separacion, tamanoTitulo }) {
  const figuras = entradas
    .map(
      (e, i) => `    <figure>
      <img src="${encodeURI(e.archivo)}" alt="${escapar(e.titulo)}">
      <figcaption><b>${escapar(e.titulo)}</b>${e.pie ? `<span>${escapar(e.pie)}</span>` : ""}</figcaption>
    </figure>`,
    )
    .join("\n");

  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<title>${escapar(titulo)}</title>
<style>
  :root { color-scheme: dark; }
  html, body { margin: 0; padding: 0; background: #0b1020; }
  body {
    width: ${ancho}px;
    box-sizing: border-box;
    padding: 26px 26px 30px;
    color: #e8ecf5;
    font: 14px/1.45 "Segoe UI", system-ui, -apple-system, sans-serif;
  }
  h1 { font-size: 19px; font-weight: 600; margin: 0 0 4px; letter-spacing: .01em; }
  .sub { font-size: 12px; color: #8fa2c4; margin: 0 0 20px; }
  .rejilla { display: grid; grid-template-columns: repeat(${columnas}, minmax(0, 1fr)); gap: ${separacion}px; }
  figure {
    margin: 0; padding: 9px 9px 10px;
    background: #121a2e; border: 1px solid #223050; border-radius: 10px;
    overflow: hidden;
  }
  figure img { display: block; width: 100%; height: auto; border-radius: 5px; background: #0b1020; }
  figcaption { margin-top: 8px; font-size: ${tamanoTitulo}px; color: #a7b8d6; display: flex; flex-direction: column; gap: 2px; }
  figcaption b { color: #e8ecf5; font-weight: 600; font-size: ${tamanoTitulo}px; }
  figcaption span { color: #7f92b4; }
  .pie { margin-top: 16px; font-size: 11px; color: #5f738f; }
</style>
</head>
<body>
  <h1>${escapar(titulo)}</h1>
  ${pie ? `<p class="sub">${escapar(pie)}</p>` : ""}
  <div class="rejilla">
${figuras}
  </div>
</body>
<script>
  window.__hojaLista = false;
  (function comprobar(intentos) {
    var imgs = Array.prototype.slice.call(document.images);
    var listas = imgs.length > 0 && imgs.every(function (i) { return i.complete && i.naturalWidth > 0; });
    if (listas || intentos <= 0) { window.__hojaLista = true; return; }
    setTimeout(function () { comprobar(intentos - 1); }, 80);
  })(150);
</script>
</html>
`;
}

/**
 * Construye la hoja de contacto con las capturas indicadas y la guarda como PNG.
 * @param {{pagina:object, carpeta:string, entradas:Array<{archivo:string,titulo:string,pie?:string}>, salida:string,
 *          ancho?:number, columnas?:number, titulo?:string, pie?:string, separacion?:number, tamanoTitulo?:number}} opciones
 * @returns {Promise<{salida:string, bytes:number}>}
 */
export async function capturarHoja({
  pagina,
  carpeta,
  entradas,
  salida,
  ancho = 1440,
  columnas = 3,
  titulo = "Hoja de contacto",
  pie = "",
  separacion = 14,
  tamanoTitulo = 12,
}) {
  if (!entradas.length) throw new Error("La hoja de contacto necesita al menos una captura.");

  const nombreHtml = `_hoja-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.html`;
  const rutaHtml = join(carpeta, nombreHtml);
  const html = generarHtml({ entradas, ancho, columnas, titulo, pie, separacion, tamanoTitulo });
  await writeFile(rutaHtml, html, "utf8");

  const servidor = await servir(carpeta);
  try {
    await pagina.viewport(ancho, 900, { dpr: 1 });
    await pagina.ir(`${servidor.url}/${encodeURIComponent(nombreHtml)}`);
    await pagina.esperar("window.__hojaLista === true && Array.from(document.images).every(function (i) { return i.complete && i.naturalWidth > 0; })", {
      timeout: 20_000,
      intervalo: 100,
    });
    await dormir(120);

    // Si la hoja es más baja que el viewport, se ajusta el viewport al contenido:
    // así la captura fullPage no arrastra franjas vacías (documentElement.scrollHeight
    // nunca baja del alto del viewport).
    const medida = await pagina.evaluarSeguro(
      `(function () {
        var b = document.body;
        var r = b.getBoundingClientRect();
        var e = getComputedStyle(b);
        var alto = r.height + (parseFloat(e.marginTop) || 0) + (parseFloat(e.marginBottom) || 0);
        return Math.max(120, Math.ceil(alto));
      })()`,
    );
    const altoReal = medida.ok ? Number(medida.valor) : 0;
    if (altoReal && altoReal < 900) {
      await pagina.viewport(ancho, altoReal, { dpr: 1 });
      await dormir(100);
    }

    const png = await pagina.captura({ fullPage: true });
    await writeFile(salida, png);
    return { salida, bytes: png.length };
  } finally {
    await servidor.cerrar().catch(() => {});
    await rm(rutaHtml, { force: true }).catch(() => {});
  }
}
