// -----------------------------------------------------------------------------
// kit.js · piezas y equipos de red construidos solo con primitivas de Three.js
//
// Cada constructor devuelve { grupo, alto, anclas }:
//   grupo  Group con la base del equipo en y = 0.
//   alto   altura aproximada en unidades de escena.
//   anclas puntos locales útiles para etiquetas y conexiones.
//
// Los equipos que se despiezan marcan sus piezas móviles con
//   pieza.userData.explode = [x, y, z]   desplazamiento a despiece completo
//   pieza.userData.stage   = n           orden de salida (0 primero)
//   pieza.userData.shell   = true        carcasa: admite rayos X
// El resto de piezas quedan fijas.
// -----------------------------------------------------------------------------
import * as THREE from "three";

export const PALETA = {
  tinta: "#182420",
  verde: "#0f5c4f",
  verdeClaro: "#2f7f6d",
  menta: "#b9d8ca",
  acento: "#df6335",
  crema: "#efe9db",
  gris: "#6c7a73",
  azul: "#37627f",
  ambar: "#d99a3d",
  rojo: "#b84a3a",
  morado: "#6b5b8e",
};

const MATERIALES = new Map();

export function material(color, opciones = {}) {
  const clave = `${color}|${opciones.rugosidad ?? 0.62}|${opciones.metal ?? 0.05}|${opciones.emissive ?? ""}`;
  if (!opciones.unico && MATERIALES.has(clave)) return MATERIALES.get(clave);
  const m = new THREE.MeshStandardMaterial({
    color: new THREE.Color(color),
    roughness: opciones.rugosidad ?? 0.62,
    metalness: opciones.metal ?? 0.05,
    emissive: opciones.emissive ? new THREE.Color(opciones.emissive) : 0x000000,
    emissiveIntensity: opciones.emissiveIntensity ?? 0,
    transparent: opciones.transparente ?? false,
    opacity: opciones.opacidad ?? 1,
    side: opciones.lados ?? THREE.FrontSide,
  });
  if (!opciones.unico) MATERIALES.set(clave, m);
  return m;
}

// Caja con esquinas redondeadas y base en y = 0, centrada en x/z.
export function cajaRedondeada(ancho, alto, fondo, radio = 0.08, bisel = 0.018) {
  const r = Math.max(0.001, Math.min(radio, ancho / 2 - bisel - 0.002, fondo / 2 - bisel - 0.002));
  const x0 = -ancho / 2 + bisel;
  const y0 = -fondo / 2 + bisel;
  const w = ancho - bisel * 2;
  const h = fondo - bisel * 2;

  const forma = new THREE.Shape();
  forma.moveTo(x0 + r, y0);
  forma.lineTo(x0 + w - r, y0);
  forma.quadraticCurveTo(x0 + w, y0, x0 + w, y0 + r);
  forma.lineTo(x0 + w, y0 + h - r);
  forma.quadraticCurveTo(x0 + w, y0 + h, x0 + w - r, y0 + h);
  forma.lineTo(x0 + r, y0 + h);
  forma.quadraticCurveTo(x0, y0 + h, x0, y0 + h - r);
  forma.lineTo(x0, y0 + r);
  forma.quadraticCurveTo(x0, y0, x0 + r, y0);

  const geo = new THREE.ExtrudeGeometry(forma, {
    depth: Math.max(0.004, alto - bisel * 2),
    bevelEnabled: true,
    bevelThickness: bisel,
    bevelSize: bisel,
    bevelSegments: 2,
    curveSegments: 6,
    steps: 1,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const altoReal = bb.max.y - bb.min.y || 1;
  geo.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2);
  geo.scale(1, alto / altoReal, 1);
  geo.computeVertexNormals();
  return geo;
}

export function mallaCaja(ancho, alto, fondo, mat, radio = 0.06) {
  const m = new THREE.Mesh(cajaRedondeada(ancho, alto, fondo, radio), mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

// Lienzo de textura con dibujo en coordenadas 0..1.
export function textura(ancho, alto, dibujar, { repeticion = null } = {}) {
  const c = document.createElement("canvas");
  c.width = ancho;
  c.height = alto;
  const ctx = c.getContext("2d");
  dibujar(ctx, ancho, alto);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeticion) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeticion[0], repeticion[1]);
  }
  return t;
}

export function panel(w, h, dibujar, { metal = 0.18, rugosidad = 0.52 } = {}) {
  const tex = textura(1024, Math.max(64, Math.round((1024 * h) / w)), dibujar);
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: rugosidad, metalness: metal });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  return m;
}

export function dibujarPuertos(ctx, ancho, alto, { puertos = 8, sfp = 2, titulo = "" } = {}) {
  ctx.fillStyle = "#1b2723";
  ctx.fillRect(0, 0, ancho, alto);
  ctx.fillStyle = "#24332e";
  ctx.fillRect(0, 0, ancho, alto * 0.2);
  const margen = ancho * 0.035;
  const zonaY = alto * 0.34;
  const altoPuerto = alto * 0.4;
  const anchoPuerto = (ancho - margen * 2) / (puertos + sfp * 0.9);
  for (let i = 0; i < puertos; i++) {
    const x = margen + i * anchoPuerto;
    ctx.fillStyle = "#0c1210";
    ctx.fillRect(x, zonaY, anchoPuerto * 0.82, altoPuerto);
    ctx.strokeStyle = "#7c8a82";
    ctx.lineWidth = Math.max(1, alto * 0.012);
    ctx.strokeRect(x + 1, zonaY + 1, anchoPuerto * 0.82 - 2, altoPuerto - 2);
    ctx.fillStyle = "#a9d3c4";
    ctx.fillRect(x + anchoPuerto * 0.18, zonaY + altoPuerto * 0.18, anchoPuerto * 0.46, altoPuerto * 0.1);
    ctx.fillStyle = "#c9d3a4";
    ctx.fillRect(x + anchoPuerto * 0.18, zonaY + altoPuerto * 0.4, anchoPuerto * 0.1, altoPuerto * 0.08);
  }
  for (let i = 0; i < sfp; i++) {
    const x = margen + (puertos + i) * anchoPuerto + anchoPuerto * 0.2;
    ctx.fillStyle = "#0c1210";
    ctx.fillRect(x, zonaY - alto * 0.01, anchoPuerto * 0.7, altoPuerto * 0.9);
    ctx.strokeStyle = "#8e9b94";
    ctx.strokeRect(x + 1, zonaY, anchoPuerto * 0.7 - 2, altoPuerto * 0.9 - 2);
  }
  if (titulo) {
    ctx.fillStyle = "#e8e3d5";
    ctx.font = `600 ${Math.round(alto * 0.13)}px "Segoe UI", sans-serif`;
    ctx.textBaseline = "middle";
    ctx.fillText(titulo, margen, alto * 0.11);
  }
  ctx.fillStyle = "#8fa89c";
  ctx.font = `500 ${Math.round(alto * 0.08)}px "Cascadia Mono", monospace`;
  ctx.textAlign = "right";
  ctx.fillText("CONSOLE  MGMT  HA", ancho - margen, alto * 0.11);
}

export function tornillo(x, y, z, radio = 0.016) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(radio, radio, 0.008, 8), material("#8d9993", { metal: 0.8, rugosidad: 0.35 }));
  m.position.set(x, y, z);
  return m;
}

export function led(x, y, z, color = "#9be3b8", escala = 1) {
  const m = new THREE.Mesh(
    new THREE.SphereGeometry(0.018 * escala, 10, 8),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(color), toneMapped: false })
  );
  m.position.set(x, y, z);
  return m;
}

function grupoBase(nombre) {
  const g = new THREE.Group();
  g.name = nombre;
  return g;
}

// -----------------------------------------------------------------------------
// Equipos
// -----------------------------------------------------------------------------

// Firewall de perímetro: carcasa abierta, tapa desmontable, PCB y módulos.
export function firewall(spec = {}) {
  const g = grupoBase("firewall");
  const color = spec.color || PALETA.verde;
  const ancho = 2.7, alto = 0.4, fondo = 1.55;
  const carcasa = material(color, { rugosidad: 0.44, metal: 0.35 });
  const metal = material("#394641", { rugosidad: 0.4, metal: 0.55 });

  const base = mallaCaja(ancho, 0.06, fondo, metal, 0.05);
  g.add(base);

  const paredes = new THREE.Group();
  paredes.userData.shell = true;
  const altoPared = 0.3;
  const paredFondo = new THREE.Mesh(new THREE.BoxGeometry(ancho, altoPared, 0.05), carcasa);
  paredFondo.position.set(0, 0.06 + altoPared / 2, -fondo / 2 + 0.025);
  const paredIzq = new THREE.Mesh(new THREE.BoxGeometry(0.05, altoPared, fondo), carcasa);
  paredIzq.position.set(-ancho / 2 + 0.025, 0.06 + altoPared / 2, 0);
  const paredDer = paredIzq.clone();
  paredDer.position.x = ancho / 2 - 0.025;
  const paredFrente = new THREE.Mesh(new THREE.BoxGeometry(ancho, altoPared, 0.05), carcasa);
  paredFrente.position.set(0, 0.06 + altoPared / 2, fondo / 2 - 0.025);
  [paredFondo, paredIzq, paredDer, paredFrente].forEach((m) => {
    m.castShadow = true;
    m.receiveShadow = true;
    paredes.add(m);
  });
  paredes.userData.explode = [0, 0.12, 0];
  paredes.userData.stage = 0;
  g.add(paredes);

  const frontal = panel(ancho - 0.12, altoPared - 0.04, (ctx, w, h) =>
    dibujarPuertos(ctx, w, h, { puertos: 8, sfp: 2, titulo: "FORTIGATE" })
  );
  frontal.position.set(0, 0.06 + altoPared / 2, fondo / 2 + 0.007);
  g.add(frontal);

  // Tapa: sube primero y deja ver el interior.
  const tapa = new THREE.Group();
  const colorTapa = "#" + new THREE.Color(color).offsetHSL(-0.01, -0.04, 0.06).getHexString();
  const plancha = mallaCaja(ancho + 0.06, 0.045, fondo + 0.06, material(colorTapa, { rugosidad: 0.32, metal: 0.42 }), 0.05);
  plancha.position.y = 0.36;
  tapa.add(plancha);
  for (let i = 0; i < 6; i++) {
    const ranura = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.006, 0.62), material("#1a2c26", { rugosidad: 0.8 }));
    ranura.position.set(-1.06 + i * 0.2, 0.407, -0.26);
    tapa.add(ranura);
  }
  const asa = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.012, 0.1), material("#243b33", { metal: 0.5 }));
  asa.position.set(0, 0.408, 0.18);
  tapa.add(asa);
  const filete = new THREE.Mesh(new THREE.BoxGeometry(ancho - 0.3, 0.01, 0.012), material(PALETA.acento, { emissive: PALETA.acento, emissiveIntensity: 0.35 }));
  filete.position.set(0, 0.402, fondo / 2 + 0.02);
  tapa.add(filete);
  const placaMarca = new THREE.Mesh(
    new THREE.PlaneGeometry(0.86, 0.1),
    new THREE.MeshBasicMaterial({
      transparent: true,
      map: textura(512, 60, (ctx, w, h) => {
        ctx.clearRect(0, 0, w, h);
        ctx.fillStyle = "#d8e6df";
        ctx.font = '600 40px "Segoe UI", sans-serif';
        ctx.textBaseline = "middle";
        ctx.fillText("F O R T I G A T E", 8, h / 2);
      }),
    })
  );
  placaMarca.rotation.x = -Math.PI / 2;
  placaMarca.position.set(0.1, 0.409, 0.48);
  tapa.add(placaMarca);
  tapa.userData.explode = [0, 1.35, -1.15];
  tapa.userData.stage = 0;
  tapa.userData.shell = true;
  g.add(tapa);

  // PCB
  const pcb = new THREE.Group();
  const placa = mallaCaja(2.34, 0.035, 1.28, material("#1d4a3f", { rugosidad: 0.7, metal: 0.1 }), 0.03);
  placa.position.y = 0.145;
  pcb.add(placa);
  const pistas = new THREE.Mesh(
    new THREE.PlaneGeometry(2.2, 1.15),
    new THREE.MeshBasicMaterial({
      map: textura(1024, 540, (ctx, w, h) => {
        ctx.fillStyle = "#1d4a3f";
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = "rgba(185,216,202,.28)";
        ctx.lineWidth = 1.2;
        for (let i = 0; i < 26; i++) {
          const y = (i / 26) * h;
          ctx.beginPath();
          ctx.moveTo(w * 0.04, y);
          ctx.lineTo(w * 0.3, y);
          ctx.lineTo(w * 0.36, y + 14);
          ctx.lineTo(w * 0.62, y + 14);
          ctx.stroke();
        }
        for (let i = 0; i < 40; i++) {
          ctx.fillStyle = "rgba(223,99,53,.5)";
          ctx.beginPath();
          ctx.arc(w * (0.06 + Math.random() * 0.88), h * (0.1 + Math.random() * 0.8), 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }),
    })
  );
  pistas.rotation.x = -Math.PI / 2;
  pistas.position.y = 0.165;
  pcb.add(pistas);
  pcb.userData.explode = [0, 0.42, 0];
  pcb.userData.stage = 1;
  g.add(pcb);

  // ASIC NP7 con disipador
  const np7 = new THREE.Group();
  const chip = mallaCaja(0.52, 0.05, 0.52, material("#26332e", { rugosidad: 0.5 }), 0.02);
  np7.add(chip);
  const disipador = material("#aeb8b2", { metal: 0.85, rugosidad: 0.28 });
  for (let i = 0; i < 6; i++) {
    const aleta = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.13, 0.035), disipador);
    aleta.position.set(0, 0.09, -0.19 + i * 0.076);
    aleta.castShadow = true;
    np7.add(aleta);
  }
  np7.position.set(-0.62, 0.19, 0.06);
  np7.userData.explode = [-0.35, 0.78, 0.35];
  np7.userData.stage = 2;
  g.add(np7);

  // CPU
  const cpu = new THREE.Group();
  const zocalo = mallaCaja(0.34, 0.03, 0.34, material("#2b3a34"), 0.02);
  const pastilla = mallaCaja(0.22, 0.04, 0.22, material("#3c4b45", { metal: 0.4 }), 0.015);
  pastilla.position.y = 0.05;
  cpu.add(zocalo, pastilla);
  cpu.position.set(0.06, 0.19, 0.2);
  cpu.userData.explode = [0.25, 0.7, 0.5];
  cpu.userData.stage = 2;
  g.add(cpu);

  // Memoria
  const ram = new THREE.Group();
  const placaRam = mallaCaja(0.5, 0.12, 0.06, material("#2d5a4d"), 0.01);
  placaRam.position.y = 0.06;
  ram.add(placaRam);
  for (let i = 0; i < 4; i++) {
    const chipRam = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.07, 0.012), material("#141c19"));
    chipRam.position.set(-0.18 + i * 0.12, 0.06, 0.036);
    ram.add(chipRam);
  }
  ram.position.set(0.7, 0.19, 0.24);
  ram.userData.explode = [0.55, 0.6, 0.7];
  ram.userData.stage = 2;
  g.add(ram);

  // Fuente redundante
  const psu = new THREE.Group();
  const cajaPsu = mallaCaja(0.5, 0.22, 0.62, material("#3a4642", { metal: 0.45, rugosidad: 0.45 }), 0.03);
  
  psu.add(cajaPsu);
  const rejilla = new THREE.Mesh(
    new THREE.CircleGeometry(0.13, 24),
    new THREE.MeshBasicMaterial({ color: new THREE.Color("#1a2420"), side: THREE.DoubleSide })
  );
  rejilla.rotation.y = Math.PI / 2;
  rejilla.position.set(0.251, 0.11, 0);
  psu.add(rejilla);
  psu.position.set(0.98, 0.06, -0.52);
  psu.userData.explode = [0.75, 0.5, -0.6];
  psu.userData.stage = 1;
  g.add(psu);

  // Ventiladores
  const ventiladores = new THREE.Group();
  for (const x of [-1.08, 1.08]) {
    const aro = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.03, 10, 24), metal);
    aro.rotation.x = Math.PI / 2;
    aro.position.set(x, 0.24, -0.5);
    const aspa = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.02, 5), material("#5a6661", { metal: 0.5 }));
    aspa.position.copy(aro.position);
    ventiladores.add(aro, aspa);
  }
  ventiladores.userData.explode = [0, 0.2, -0.7];
  ventiladores.userData.stage = 1;
  g.add(ventiladores);

  const leds = new THREE.Group();
  leds.add(led(-1.22, 0.24, fondo / 2 + 0.012, "#9be3b8"));
  leds.add(led(-1.16, 0.24, fondo / 2 + 0.012, "#dfe6a8"));
  leds.add(led(1.22, 0.24, fondo / 2 + 0.012, "#df6335"));
  g.add(leds);

  // Bus interno: se anima cuando la etapa explica el recorrido por dentro.
  const bus = new THREE.Group();
  const curva = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.2, 0.255, 0.55),
    new THREE.Vector3(-0.62, 0.26, 0.1),
    new THREE.Vector3(0.05, 0.26, 0.2),
    new THREE.Vector3(0.7, 0.26, 0.25),
    new THREE.Vector3(1.2, 0.26, -0.3),
  ]);
  const tubo = new THREE.Mesh(
    new THREE.TubeGeometry(curva, 48, 0.012, 6, false),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(PALETA.acento), transparent: true, opacity: 0.35 })
  );
  bus.add(tubo);
  const chispas = [];
  for (let i = 0; i < 5; i++) {
    const chispa = new THREE.Mesh(
      new THREE.SphereGeometry(0.026, 8, 6),
      new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffb083"), toneMapped: false })
    );
    bus.add(chispa);
    chispas.push(chispa);
  }
  bus.userData = { curva, chispas, tubo, encendido: false };
  g.add(bus);

  g.userData = {
    tipo: "firewall",
    despiezable: true,
    alto: 1.9,
    anclas: {
      equipo: new THREE.Vector3(0, 0.98, 0.3),
      np7: new THREE.Vector3(-0.62, 0.95, 0.35),
      cpu: new THREE.Vector3(0.06, 0.95, 0.7),
      psu: new THREE.Vector3(1.0, 0.8, -1.3),
      panel: new THREE.Vector3(0, 0.3, 0.82),
    },
    bus,
    anclasObjetos: { np7, cpu, psu, tapa },
  };
  return { grupo: g, alto: 1.9, anclas: g.userData.anclas };
}

export function switchRed(spec = {}) {
  const g = grupoBase("switch");
  const ancho = 1.85, alto = 0.16, fondo = 0.72;
  const cuerpo = mallaCaja(ancho, alto, fondo, material(spec.color || "#3c4a45", { metal: 0.4, rugosidad: 0.42 }), 0.04);
  g.add(cuerpo);
  const frontal = panel(ancho - 0.1, alto - 0.025, (ctx, w, h) => dibujarPuertos(ctx, w, h, { puertos: 10, sfp: 2 }));
  frontal.position.set(0, alto / 2, fondo / 2 + 0.006);
  g.add(frontal);
  for (const x of [-0.75, 0.75]) {
    const oreja = new THREE.Mesh(new THREE.BoxGeometry(0.16, alto, fondo), material("#2c3733", { metal: 0.5 }));
    oreja.position.set(x * 1.3, alto / 2, 0);
    g.add(oreja);
  }
  g.add(led(-0.8, alto + 0.005, fondo / 2 - 0.01, "#9be3b8", 1.1));
  g.add(led(-0.72, alto + 0.005, fondo / 2 - 0.01, "#dfe6a8", 1.1));
  g.userData = { tipo: "switch", alto: 0.4, anclas: { equipo: new THREE.Vector3(0, 0.3, 0) } };
  return { grupo: g, alto: 0.4, anclas: g.userData.anclas };
}

export function router(spec = {}) {
  const g = grupoBase("router");
  const ancho = 1.5, alto = 0.22, fondo = 0.92;
  const cuerpo = mallaCaja(ancho, alto, fondo, material(spec.color || "#41504a", { metal: 0.35, rugosidad: 0.48 }), 0.06);
  cuerpo.position.y = 0.04;
  g.add(cuerpo);
  const pie = mallaCaja(ancho - 0.16, 0.04, fondo - 0.14, material("#26322e"), 0.03);
  pie.position.y = 0.02;
  g.add(pie);
  const frontal = panel(ancho - 0.14, alto - 0.04, (ctx, w, h) => dibujarPuertos(ctx, w, h, { puertos: 4, sfp: 1, titulo: "" }));
  frontal.position.set(0, alto / 2 + 0.04, fondo / 2 + 0.006);
  g.add(frontal);
  const antena = material("#26322e", { rugosidad: 0.5 });
  for (const x of [-0.55, 0.55]) {
    const varilla = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.018, 0.62, 8), antena);
    varilla.position.set(x, alto + 0.33, -fondo / 2 + 0.16);
    varilla.rotation.z = x < 0 ? 0.16 : -0.16;
    varilla.castShadow = true;
    g.add(varilla);
  }
  g.userData = { tipo: "router", alto: 0.95, anclas: { equipo: new THREE.Vector3(0, 0.35, 0) } };
  return { grupo: g, alto: 0.95, anclas: g.userData.anclas };
}

export function internet(spec = {}) {
  const g = grupoBase("internet");
  const color = spec.color || PALETA.azul;
  const peana = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.7, 0.09, 32), material("#dcd5c6"));
  peana.position.y = 0.045;
  peana.receiveShadow = true;
  g.add(peana);

  const esfera = new THREE.Group();
  esfera.position.y = 1.05;
  const nucleo = new THREE.Mesh(
    new THREE.SphereGeometry(0.6, 32, 24),
    material(color, { rugosidad: 0.35, metal: 0.15, transparente: true, opacidad: 0.18 })
  );
  const malla = new THREE.Mesh(
    new THREE.SphereGeometry(0.62, 24, 16),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(color), wireframe: true, transparent: true, opacity: 0.38 })
  );
  esfera.add(nucleo, malla);
  for (let i = 0; i < 3; i++) {
    const anillo = new THREE.Mesh(
      new THREE.TorusGeometry(0.78 + i * 0.06, 0.006, 6, 64),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(i === 0 ? PALETA.acento : color), transparent: true, opacity: 0.55 })
    );
    anillo.rotation.x = Math.PI / 2 + (i - 1) * 0.28;
    anillo.rotation.y = i * 0.6;
    esfera.add(anillo);
  }
  g.add(esfera);

  const satelites = [];
  for (let i = 0; i < 4; i++) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(PALETA.acento), toneMapped: false }));
    esfera.add(s);
    satelites.push({ malla: s, fase: i * 1.6, radio: 0.78 + (i % 2) * 0.08 });
  }
  g.userData = {
    tipo: "internet",
    alto: 1.9,
    anclas: { equipo: new THREE.Vector3(0, 1.65, 0) },
    esfera,
    satelites,
  };
  return { grupo: g, alto: 1.9, anclas: g.userData.anclas };
}

export function servidor(spec = {}) {
  const g = grupoBase("servidor");
  const ancho = 0.78, alto = 1.5, fondo = 0.8;
  const cuerpo = mallaCaja(ancho, alto, fondo, material(spec.color || "#3a4742", { metal: 0.3, rugosidad: 0.5 }), 0.04);
  cuerpo.position.y = 0.04;
  g.add(cuerpo);
  const base = mallaCaja(ancho - 0.08, 0.05, fondo - 0.08, material("#232e2a"), 0.02);
  g.add(base);
  const frente = panel(ancho - 0.08, alto - 0.1, (ctx, w, h) => {
    ctx.fillStyle = "#1a2521";
    ctx.fillRect(0, 0, w, h);
    const filas = 7;
    for (let i = 0; i < filas; i++) {
      const y = h * 0.05 + i * (h * 0.125);
      ctx.fillStyle = "#26332e";
      ctx.fillRect(w * 0.06, y, w * 0.6, h * 0.1);
      ctx.fillStyle = "#0f1614";
      ctx.fillRect(w * 0.7, y, w * 0.22, h * 0.1);
      ctx.fillStyle = i % 3 === 0 ? "#9be3b8" : "#3f5a4f";
      ctx.fillRect(w * 0.075, y + h * 0.025, w * 0.02, h * 0.04);
    }
    ctx.fillStyle = "#df6335";
    ctx.fillRect(w * 0.08, h * 0.93, w * 0.08, h * 0.03);
    ctx.fillStyle = "#b9d8ca";
    ctx.fillRect(w * 0.2, h * 0.93, w * 0.05, h * 0.03);
  });
  frente.rotation.y = 0;
  frente.position.set(0, alto / 2 + 0.04, fondo / 2 + 0.006);
  g.add(frente);
  g.userData = { tipo: "servidor", alto, anclas: { equipo: new THREE.Vector3(0, alto + 0.05, 0) } };
  return { grupo: g, alto, anclas: g.userData.anclas };
}

export function portatil(spec = {}) {
  const g = grupoBase("portatil");
  const escritorio = mallaCaja(0.95, 0.05, 0.62, material("#d8d0bf"), 0.03);
  
  escritorio.receiveShadow = true;
  g.add(escritorio);
  const base = mallaCaja(0.62, 0.03, 0.42, material("#4d5a54", { metal: 0.4 }), 0.015);
  base.position.y = 0.06;
  g.add(base);
  const teclado = new THREE.Mesh(
    new THREE.PlaneGeometry(0.52, 0.3),
    new THREE.MeshBasicMaterial({
      map: textura(512, 300, (ctx, w, h) => {
        ctx.fillStyle = "#2c3833";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "#1d2723";
        for (let y = 0; y < 6; y++) for (let x = 0; x < 12; x++) ctx.fillRect(18 + x * 40, 16 + y * 44, 32, 34);
      }),
    })
  );
  teclado.rotation.x = -Math.PI / 2;
  teclado.position.y = 0.081;
  g.add(teclado);
  const pantalla = new THREE.Group();
  const marco = mallaCaja(0.64, 0.004, 0.42, material("#38453f", { metal: 0.4 }), 0.02);
  const cristal = panel(0.56, 0.34, (ctx, w, h) => {
    ctx.fillStyle = "#0f1b17";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "rgba(185,216,202,.35)";
    ctx.lineWidth = 1;
    for (let i = 1; i < 6; i++) {
      ctx.beginPath(); ctx.moveTo((i / 6) * w, 0); ctx.lineTo((i / 6) * w, h); ctx.stroke();
    }
    ctx.strokeStyle = "#7fd3b4";
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i <= 24; i++) {
      const x = (i / 24) * w;
      const y = h * (0.62 - Math.sin(i * 0.5) * 0.16);
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.stroke();
    ctx.fillStyle = "#df6335";
    ctx.fillRect(w * 0.08, h * 0.82, w * 0.28, 3);
  });
  cristal.position.y = 0.0025;
  pantalla.add(marco, cristal);
  pantalla.rotation.x = -Math.PI / 2 + 1.32;
  pantalla.position.set(0, 0.09, -0.16);
  g.add(pantalla);
  g.userData = { tipo: "portatil", alto: 0.5, anclas: { equipo: new THREE.Vector3(0, 0.32, 0) } };
  return { grupo: g, alto: 0.5, anclas: g.userData.anclas };
}

export function balanceador(spec = {}) {
  const g = grupoBase("balanceador");
  const cuerpo = new THREE.Mesh(
    new THREE.CylinderGeometry(0.66, 0.72, 0.26, 6),
    material(spec.color || PALETA.morado, { metal: 0.2, rugosidad: 0.5 })
  );
  cuerpo.position.y = 0.13;
  cuerpo.castShadow = true;
  cuerpo.receiveShadow = true;
  g.add(cuerpo);
  const tapa = new THREE.Mesh(
    new THREE.CircleGeometry(0.56, 6),
    new THREE.MeshBasicMaterial({
      map: textura(512, 512, (ctx, w, h) => {
        ctx.fillStyle = "#2a2338";
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = "#b9a8d8";
        ctx.lineWidth = 10;
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.moveTo(w * 0.2, h * (0.3 + i * 0.2));
          ctx.lineTo(w * 0.5, h * 0.5);
          ctx.lineTo(w * 0.8, h * (0.3 + i * 0.2));
          ctx.stroke();
        }
      }),
    })
  );
  tapa.rotation.x = -Math.PI / 2;
  tapa.rotation.z = Math.PI / 6;
  tapa.position.y = 0.262;
  g.add(tapa);
  g.userData = { tipo: "balanceador", alto: 0.3, anclas: { equipo: new THREE.Vector3(0, 0.35, 0) } };
  return { grupo: g, alto: 0.3, anclas: g.userData.anclas };
}

export function puntoAcceso(spec = {}) {
  const g = grupoBase("punto-acceso");
  const poste = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 8), material("#4b5852", { metal: 0.5 }));
  poste.position.y = 0.45;
  g.add(poste);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.05, 24), material("#3a4742"));
  base.position.y = 0.025;
  g.add(base);
  const domo = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    material(spec.color || "#e6e1d4", { rugosidad: 0.45, metal: 0.1 })
  );
  domo.position.y = 0.9;
  domo.castShadow = true;
  g.add(domo);
  g.userData = { tipo: "punto-acceso", alto: 1.15, anclas: { equipo: new THREE.Vector3(0, 1.05, 0) } };
  return { grupo: g, alto: 1.15, anclas: g.userData.anclas };
}

export function analizador(spec = {}) {
  const g = grupoBase("analizador");
  const cuerpo = mallaCaja(0.95, 0.9, 0.5, material(spec.color || "#333f3a", { metal: 0.35 }), 0.04);
  g.add(cuerpo);
  const pantalla = panel(0.8, 0.55, (ctx, w, h) => {
    ctx.fillStyle = "#10201c";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#6fd0ad";
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i <= 20; i++) {
      const x = (i / 20) * w;
      const y = h * (0.65 - Math.sin(i * 0.7) * 0.18 - (i % 4) * 0.03);
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.stroke();
    ctx.fillStyle = "#df6335";
    ctx.fillRect(0, h * 0.85, w * 0.35, 4);
  });
  pantalla.position.set(0, 0.55, 0.256);
  g.add(pantalla);
  g.userData = { tipo: "analizador", alto: 0.95, anclas: { equipo: new THREE.Vector3(0, 1.0, 0) } };
  return { grupo: g, alto: 0.95, anclas: g.userData.anclas };
}

export function baseDatos(spec = {}) {
  const g = grupoBase("base-datos");
  const mat = material(spec.color || "#3f5a6b", { metal: 0.25, rugosidad: 0.5 });
  for (let i = 0; i < 3; i++) {
    const disco = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.24, 28), mat);
    disco.position.y = 0.16 + i * 0.34;
    disco.castShadow = true;
    g.add(disco);
    const aro = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.012, 6, 32),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(PALETA.menta), transparent: true, opacity: 0.6 })
    );
    aro.rotation.x = Math.PI / 2;
    aro.position.y = disco.position.y + 0.12;
    g.add(aro);
  }
  g.userData = { tipo: "base-datos", alto: 1.2, anclas: { equipo: new THREE.Vector3(0, 1.25, 0) } };
  return { grupo: g, alto: 1.2, anclas: g.userData.anclas };
}

// Registro de tipos: amplía aquí para nuevos equipos.
export const CONSTRUCTORES = {
  firewall,
  router,
  switch: switchRed,
  switch_red: switchRed,
  internet,
  nube: internet,
  servidor,
  servidor_web: servidor,
  portatil,
  usuario: portatil,
  endpoint: portatil,
  balanceador,
  punto_acceso: puntoAcceso,
  ap: puntoAcceso,
  analizador,
  base_datos: baseDatos,
};

export const NOMBRES_TIPO = {
  firewall: "Firewall",
  router: "Router",
  switch: "Switch",
  internet: "Internet",
  nube: "Nube",
  servidor: "Servidor",
  servidor_web: "Servidor web",
  portatil: "Puesto de trabajo",
  usuario: "Usuario",
  endpoint: "Endpoint",
  balanceador: "Balanceador",
  punto_acceso: "Punto de acceso",
  ap: "Punto de acceso",
  analizador: "Analizador",
  base_datos: "Base de datos",
};

export function construirEquipo(spec, escalaGlobal = 1) {
  const fn = CONSTRUCTORES[spec.tipo];
  if (!fn) throw new Error(`Tipo de equipo desconocido: ${spec.tipo}. Tipos: ${Object.keys(CONSTRUCTORES).join(", ")}`);
  const construido = fn(spec);
  const g = construido.grupo;
  g.position.set(spec.x ?? 0, spec.y ?? 0, spec.z ?? 0);
  if (spec.rot) g.rotation.y = spec.rot;
  const escala = (spec.escala ?? 1) * escalaGlobal;
  if (escala !== 1) g.scale.setScalar(escala);
  g.userData.spec = spec;
  g.userData.alto = construido.alto;
  g.userData.anclas = construido.anclas;
  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = o.castShadow !== false;
      o.receiveShadow = true;
    }
  });
  return construido;
}

// Punto de conexión: borde de la caja del equipo en dirección al otro extremo.
const _caja = new THREE.Box3();
const _centro = new THREE.Vector3();
export function puntoConexion(objeto, hacia, altura = 0.3) {
  _caja.setFromObject(objeto);
  _caja.getCenter(_centro);
  const dx = hacia.x - _centro.x;
  const dz = hacia.z - _centro.z;
  const largo = Math.hypot(dx, dz) || 1;
  const mitadX = Math.max(0.12, (_caja.max.x - _caja.min.x) / 2);
  const mitadZ = Math.max(0.12, (_caja.max.z - _caja.min.z) / 2);
  const t = Math.min(mitadX / Math.abs(dx || 1e-6), mitadZ / Math.abs(dz || 1e-6));
  return new THREE.Vector3(_centro.x + dx * t * 1.08, _caja.min.y + altura, _centro.z + dz * t * 1.08);
}
