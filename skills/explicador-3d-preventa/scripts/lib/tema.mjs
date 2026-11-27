// -----------------------------------------------------------------------------
// tema.mjs · validación del contrato theme.json (sin dependencias).
// Devuelve { errores, avisos } para que scaffold y site-check avisen pronto.
// -----------------------------------------------------------------------------
export const TIPOS = [
  "firewall", "router", "switch", "switch_red", "internet", "nube", "servidor",
  "servidor_web", "portatil", "usuario", "endpoint", "balanceador", "punto_acceso",
  "ap", "analizador", "base_datos",
];

const ICONOS = ["entrada", "despiece", "politica", "inspeccion", "salida", "registro", "escudo", "nube", "enlace", "reloj"];

export function validarTema(tema) {
  const errores = [];
  const avisos = [];
  if (!tema || typeof tema !== "object") return { errores: ["El tema no es un objeto JSON."], avisos };

  if (!tema.meta?.titulo) errores.push("meta.titulo es obligatorio.");
  if (!Array.isArray(tema.dispositivos) || tema.dispositivos.length === 0) errores.push("dispositivos[] no puede estar vacío.");
  if (!Array.isArray(tema.etapas) || tema.etapas.length === 0) errores.push("etapas[] no puede estar vacío.");
  if (errores.length) return { errores, avisos };

  const ids = new Set();
  for (const [i, d] of tema.dispositivos.entries()) {
    const donde = `dispositivos[${i}]`;
    if (!d.id) errores.push(`${donde}: falta id.`);
    else if (ids.has(d.id)) errores.push(`${donde}: id duplicado "${d.id}".`);
    ids.add(d.id);
    if (!TIPOS.includes(d.tipo)) errores.push(`${donde} (${d.id}): tipo "${d.tipo}" no existe. Válidos: ${TIPOS.join(", ")}.`);
    for (const eje of ["x", "z"]) {
      if (typeof d[eje] !== "number" || !Number.isFinite(d[eje])) errores.push(`${donde} (${d.id}): ${eje} debe ser numérico.`);
    }
    if (!d.nombre) avisos.push(`${donde} (${d.id}): sin nombre; se usará el id.`);
  }

  const idsEnlaces = new Set();
  for (const [i, e] of (tema.enlaces || []).entries()) {
    const donde = `enlaces[${i}]`;
    if (!e.id) errores.push(`${donde}: falta id.`);
    else if (idsEnlaces.has(e.id)) errores.push(`${donde}: id duplicado "${e.id}".`);
    idsEnlaces.add(e.id);
    if (!ids.has(e.de)) errores.push(`${donde} (${e.id}): origen "${e.de}" no existe.`);
    if (!ids.has(e.a)) errores.push(`${donde} (${e.id}): destino "${e.a}" no existe.`);
    if (e.de === e.a) errores.push(`${donde} (${e.id}): un enlace no puede unir un equipo consigo mismo.`);
  }

  for (const [i, z] of (tema.zonas || []).entries()) {
    const donde = `zonas[${i}]`;
    if (![z.x0, z.z0, z.x1, z.z1].every((v) => typeof v === "number" && Number.isFinite(v))) {
      errores.push(`${donde}: x0, z0, x1 y z1 deben ser numéricos.`);
    }
    if (z.x1 <= z.x0 || z.z1 <= z.z0) errores.push(`${donde}: x1/z1 deben ser mayores que x0/z0.`);
  }

  if (tema.etapas.length < 3) avisos.push("Menos de 3 etapas: un explainer de preventa suele necesitar 3–6.");
  if (tema.etapas.length > 7) avisos.push("Más de 7 etapas: el recorrido se hace largo para una demo.");
  if (tema.dispositivos.length > 14) avisos.push("Más de 14 equipos: considera agrupar o simplificar la topología.");
  if (!tema.dispositivos.some((d) => d.despiece)) avisos.push("Ningún equipo tiene despiece: la vista explosionada no tendrá protagonista.");

  const idsEtapas = new Set();
  for (const [i, etapa] of tema.etapas.entries()) {
    const donde = `etapas[${i}]`;
    if (!etapa.titulo) errores.push(`${donde}: falta titulo.`);
    if (etapa.id && idsEtapas.has(etapa.id)) errores.push(`${donde}: id de etapa duplicado "${etapa.id}".`);
    idsEtapas.add(etapa.id || String(i));
    if (etapa.icono && !ICONOS.includes(etapa.icono)) avisos.push(`${donde}: icono "${etapa.icono}" no existe; se usará uno genérico.`);
    if (etapa.despiece != null && (etapa.despiece < 0 || etapa.despiece > 1)) errores.push(`${donde}: despiece debe estar entre 0 y 1.`);
    for (const id of etapa.enfoque || []) if (!ids.has(id)) errores.push(`${donde}: enfoque apunta a "${id}", que no existe.`);
    for (const id of etapa.flujos || []) if (!idsEnlaces.has(id)) errores.push(`${donde}: flujo "${id}" no existe en enlaces[].`);
    if (!etapa.caption && !etapa.texto) avisos.push(`${donde}: sin caption; la barra inferior quedará vacía.`);
  }

  const primera = tema.etapas[0];
  if (primera && (primera.despiece || primera.xray)) avisos.push("La primera etapa abre el despiece o los rayos X: llega mejor tras una etapa de contexto.");
  if (!tema.meta?.subtitulo) avisos.push("meta.subtitulo vacío: el encabezado pierde contexto para el cliente.");
  if (!tema.meta?.aviso) avisos.push("meta.aviso vacío: conviene declarar que el montaje es ilustrativo.");

  return { errores, avisos };
}

export function imprimirValidacion({ errores, avisos }, { salida = console } = {}) {
  for (const a of avisos) salida.warn(`aviso  ${a}`);
  for (const e of errores) salida.error(`error  ${e}`);
}
