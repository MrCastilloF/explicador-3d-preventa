// -----------------------------------------------------------------------------
// escena.js · construye y anima la escena 3D de un tema de arquitectura de red.
//
// Lee el contrato de `theme.json` (ver references/contrato-tema.md):
//   meta, suelo, camara, zonas[], dispositivos[], enlaces[], etapas[]
//
// API pública: aplicarEtapa, seleccionar, setDespiece, setRayosX, setEtiquetas,
// setFlujos, reiniciarVista, posicionEnPantalla, muestra, estado, destruir.
// -----------------------------------------------------------------------------
import * as THREE from "three";
import { construirEquipo, puntoConexion, NOMBRES_TIPO, PALETA, material, cajaRedondeada } from "./kit.js";
import { Despiece } from "./explosivo.js";
import { Etiquetas } from "./etiquetas.js";
import { Orbita } from "./orbita.js";
import { Enlace, curvaEnlace } from "./flujo.js";

const _caja = new THREE.Box3();
const _v = new THREE.Vector3();

function texturaZona(texto, color) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext("2d");
  ctx.clearRect(0, 0, 512, 128);
  ctx.fillStyle = color;
  ctx.font = '600 52px "Segoe UI", system-ui, sans-serif';
  ctx.textBaseline = "middle";
  let x = 6;
  for (const letra of texto) {
    ctx.fillText(letra, x, 68);
    x += ctx.measureText(letra).width + 9;
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export class Escena {
  constructor({ lienzo, contenedorEtiquetas, tema, alSeleccionar = () => {} }) {
    this.lienzo = lienzo;
    this.tema = tema;
    this.alSeleccionar = alSeleccionar;
    this.etapas = tema.etapas || [];
    this.etapaActual = 0;
    this.equipos = new Map();
    this.enlaces = new Map();
    this.zonas = [];
    this.despieceGlobal = 0;
    this.objetivoDespiece = 0;
    this.despieceManual = false;
    this.xray = false;
    this.etiquetasActivas = true;
    this.flujosActivos = true;
    this.seleccion = null;
    this.fps = 60;
    this.llamadas = 0;
    this.triangulos = 0;
    this._fotogramas = 0;
    this._tFps = performance.now();
    this._tiempo = 0;

    this.renderer = new THREE.WebGLRenderer({
      canvas: lienzo,
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
      preserveDrawingBuffer: true,
    });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.escena = new THREE.Scene();
    this.escena.fog = new THREE.Fog(new THREE.Color(PALETA.crema), 34, 62);
    this.camara = new THREE.PerspectiveCamera(tema.camara?.fov || 38, 1, 0.1, 200);

    this.raiz = new THREE.Group();
    this.escena.add(this.raiz);
    this.grupoEquipos = new THREE.Group();
    this.grupoZonas = new THREE.Group();
    this.grupoEnlaces = new THREE.Group();
    this.raiz.add(this.grupoZonas, this.grupoEquipos, this.grupoEnlaces);

    this.etiquetas = new Etiquetas(contenedorEtiquetas);

    this._luces();
    this._entorno();
    this._construirEquipos();
    this._construirZonas();
    this._construirEnlaces();
    this._sombrasContacto();
    this._construirSuelo();
    this._anilloSeleccion();

    const inicial = this.calcularVista(this.etapas[0] || {}, { inicial: true });
    this.orbita = new Orbita(this.camara, lienzo, inicial);
    this.orbita.alHacerClic((e) => this._clic(e));
    lienzo.addEventListener("pointermove", (e) => this._hover(e));
    lienzo.addEventListener("pointerleave", () => { lienzo.style.cursor = "grab"; });

    this._observador = new ResizeObserver(() => this.redimensionar());
    this._observador.observe(lienzo.parentElement || lienzo);
    this.redimensionar();

    this._reloj = new THREE.Clock();
    this._animar = this._animar.bind(this);
    this._raf = requestAnimationFrame(this._animar);

    if (this.etapas.length) this.aplicarEtapa(0, { instantaneo: true });
  }

  // --- construcción --------------------------------------------------------

  _luces() {
    this.escena.add(new THREE.HemisphereLight(0xfff8ec, 0x93a399, 1.25));

    const clave = new THREE.DirectionalLight(0xfff2df, 2.35);
    clave.position.set(7.5, 12, 6.5);
    clave.castShadow = true;
    clave.shadow.mapSize.set(2048, 2048);
    clave.shadow.camera.left = -14;
    clave.shadow.camera.right = 14;
    clave.shadow.camera.top = 14;
    clave.shadow.camera.bottom = -14;
    clave.shadow.camera.near = 1;
    clave.shadow.camera.far = 40;
    clave.shadow.bias = -0.0004;
    clave.shadow.normalBias = 0.025;
    clave.shadow.radius = 3;
    this.escena.add(clave);

    const relleno = new THREE.DirectionalLight(0xdce9ff, 0.55);
    relleno.position.set(-7, 6, -6);
    this.escena.add(relleno);

    const contraluz = new THREE.DirectionalLight(0xffdcc0, 0.5);
    contraluz.position.set(0, 5, -10);
    this.escena.add(contraluz);
  }

  _entorno() {
    // Estudio pequeño: caja clara con paneles emisivos; da reflejos limpios sin CDN.
    const s = new THREE.Scene();
    s.background = new THREE.Color(0xf3eee2);
    const caja = new THREE.Mesh(
      new THREE.BoxGeometry(24, 16, 24),
      new THREE.MeshBasicMaterial({ color: 0xf1ebdd, side: THREE.BackSide })
    );
    s.add(caja);
    const techo = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    techo.position.set(0, 7.8, 0);
    techo.rotation.x = Math.PI / 2;
    s.add(techo);
    const lateral = new THREE.Mesh(new THREE.PlaneGeometry(8, 6), new THREE.MeshBasicMaterial({ color: 0xdfe9ff }));
    lateral.position.set(-11, 3, 0);
    lateral.rotation.y = Math.PI / 2;
    s.add(lateral);
    const calido = new THREE.Mesh(new THREE.PlaneGeometry(8, 6), new THREE.MeshBasicMaterial({ color: 0xffe6cc }));
    calido.position.set(11, 2, -2);
    calido.rotation.y = -Math.PI / 2;
    s.add(calido);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const objetivo = pmrem.fromScene(s, 0.04);
    this.escena.environment = objetivo.texture;
    pmrem.dispose();
    s.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
  }

  _construirEquipos() {
    const tema = this.tema;
    for (const spec of tema.dispositivos || []) {
      const { grupo, alto } = construirEquipo(spec, tema.escalaEquipos || 1);
      // Materiales propios por malla: permiten atenuar equipos fuera de foco.
      grupo.traverse((o) => {
        if (!o.isMesh || !o.material) return;
        const originales = [].concat(o.material);
        const copias = originales.map((m) => m.clone());
        o.material = Array.isArray(o.material) ? copias : copias[0];
        o.userData._materialOriginal = originales.map((m, i) => ({
          material: copias[i],
          opacidad: m.opacity,
          transparente: m.transparent,
          profundidad: m.depthWrite,
        }));
        o.userData._sombraOriginal = o.castShadow;
      });
      const despiece = grupo.userData.despiezable ? new Despiece(grupo) : null;
      this.equipos.set(spec.id, { spec, grupo, alto, despiece });
      this.grupoEquipos.add(grupo);

      if (spec.etiqueta !== false) {
        this.etiquetas.agregar({
          id: spec.id,
          texto: spec.etiqueta || spec.nombre || spec.id,
          objeto: grupo,
          punto: grupo.userData.anclas?.equipo || new THREE.Vector3(0, alto, 0),
          tipo: "dispositivo",
          color: spec.color || PALETA.verde,
          dispositivoId: spec.id,
        });
      }
    }

    for (const def of tema.etiquetas || []) {
      const equipo = this.equipos.get(def.dispositivo);
      if (!equipo) continue;
      const ancla = equipo.grupo.userData.anclasObjetos?.[def.ancla];
      const punto = def.punto ? new THREE.Vector3(...def.punto) : new THREE.Vector3(0, 0.3, 0);
      this.etiquetas.agregar({
        id: `${def.dispositivo}-${def.id || def.texto}`,
        texto: def.texto,
        objeto: ancla || equipo.grupo,
        punto,
        tipo: def.tipo || "interna",
        etapas: def.etapas || null,
        desde: def.desde ?? 0.45,
        dispositivoId: def.dispositivo,
      });
    }
  }

  _construirZonas() {
    for (const z of this.tema.zonas || []) {
      const ancho = Math.abs(z.x1 - z.x0);
      const fondo = Math.abs(z.z1 - z.z0);
      const cx = (z.x0 + z.x1) / 2;
      const cz = (z.z0 + z.z1) / 2;
      const color = new THREE.Color(z.color || PALETA.menta);

      const placa = new THREE.Mesh(
        new THREE.BoxGeometry(ancho, 0.02, fondo),
        new THREE.MeshStandardMaterial({
          color,
          roughness: 0.95,
          metalness: 0,
          transparent: true,
          opacity: z.opacidad ?? 0.12,
          depthWrite: false,
        })
      );
      placa.position.set(cx, 0.012, cz);
      placa.receiveShadow = true;
      this.grupoZonas.add(placa);

      const puntos = [
        new THREE.Vector3(z.x0, 0.026, z.z0),
        new THREE.Vector3(z.x1, 0.026, z.z0),
        new THREE.Vector3(z.x1, 0.026, z.z1),
        new THREE.Vector3(z.x0, 0.026, z.z1),
        new THREE.Vector3(z.x0, 0.026, z.z0),
      ];
      const linea = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(puntos),
        new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.24 })
      );
      this.grupoZonas.add(linea);

      // Nombre de la zona pintado en el suelo, como en un plano técnico.
      const etiquetaSuelo = new THREE.Mesh(
        new THREE.PlaneGeometry(Math.min(2.6, ancho * 0.55), Math.min(2.6, ancho * 0.55) * 0.25),
        new THREE.MeshBasicMaterial({
          map: texturaZona((z.nombre || z.id || "zona").toUpperCase(), `#${color.clone().offsetHSL(0, -0.15, -0.18).getHexString()}`),
          transparent: true,
          opacity: 0.62,
          depthWrite: false,
        })
      );
      etiquetaSuelo.rotation.x = -Math.PI / 2;
      etiquetaSuelo.position.set(cx - ancho * 0.34, 0.028, cz + fondo * 0.32);
      this.grupoZonas.add(etiquetaSuelo);

      this.zonas.push({ ...z, placa });
    }
  }

  _construirEnlaces() {
    for (const def of this.tema.enlaces || []) {
      const a = this.equipos.get(def.de);
      const b = this.equipos.get(def.a);
      if (!a || !b) {
        console.warn(`Enlace ${def.id}: equipo inexistente (${def.de} → ${def.a})`);
        continue;
      }
      const pa = a.grupo.position.clone();
      const pb = b.grupo.position.clone();
      const desde = puntoConexion(a.grupo, pb, def.alturaOrigen ?? 0.28);
      const hasta = puntoConexion(b.grupo, pa, def.alturaDestino ?? 0.28);
      const distancia = desde.distanceTo(hasta);
      const curva = curvaEnlace(desde, hasta, { altura: def.arco ?? Math.min(1.2, 0.25 + distancia * 0.03) });
      const enlace = new Enlace({
        curva,
        color: def.color || PALETA.acento,
        grosor: def.grosor ?? 0.022,
        particulas: def.particulas ?? 4,
        velocidad: def.velocidad ?? 0.16,
      });
      enlace.grupo.userData.id = def.id;
      this.grupoEnlaces.add(enlace.grupo);
      this.enlaces.set(def.id, { def, enlace });
    }
  }

  _sombrasContacto() {
    // Mancha suave bajo cada equipo: sin postprocesado, es lo que más "asienta" la escena.
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const ctx = c.getContext("2d");
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
    g.addColorStop(0, "rgba(34,30,20,.55)");
    g.addColorStop(0.55, "rgba(34,30,20,.22)");
    g.addColorStop(1, "rgba(34,30,20,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.raiz.updateMatrixWorld(true);
    for (const { grupo } of this.equipos.values()) {
      _caja.setFromObject(grupo);
      const ancho = (_caja.max.x - _caja.min.x) * 1.55;
      const fondo = (_caja.max.z - _caja.min.z) * 1.75;
      const mancha = new THREE.Mesh(
        new THREE.PlaneGeometry(ancho, fondo),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.5, depthWrite: false })
      );
      mancha.rotation.x = -Math.PI / 2;
      mancha.position.set((_caja.min.x + _caja.max.x) / 2, 0.009, (_caja.min.z + _caja.max.z) / 2);
      mancha.renderOrder = 1;
      this.raiz.add(mancha);
    }
  }

  _construirSuelo() {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    this.raiz.updateMatrixWorld(true);
    for (const { grupo } of this.equipos.values()) {
      _caja.setFromObject(grupo);
      minX = Math.min(minX, _caja.min.x);
      maxX = Math.max(maxX, _caja.max.x);
      minZ = Math.min(minZ, _caja.min.z);
      maxZ = Math.max(maxZ, _caja.max.z);
    }
    if (!isFinite(minX)) { minX = -8; maxX = 8; minZ = -4; maxZ = 4; }
    const margen = this.tema.suelo?.margen ?? 1.0;
    minX -= margen; maxX += margen; minZ -= margen; maxZ += margen;
    const ancho = Math.max(10, maxX - minX);
    const fondo = Math.max(8, maxZ - minZ);
    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;

    const plataforma = new THREE.Mesh(
      cajaRedondeada(ancho, 0.14, fondo, 0.7, 0.02),
      material(this.tema.suelo?.color || "#f6f1e6", { rugosidad: 0.92, metal: 0.02 })
    );
    plataforma.position.set(cx, -0.14, cz);
    plataforma.receiveShadow = true;
    plataforma.castShadow = false;
    this.raiz.add(plataforma);

    // Halo suave bajo la plataforma: la despega del fondo sin postprocesado.
    const hc = document.createElement("canvas");
    hc.width = hc.height = 256;
    const hctx = hc.getContext("2d");
    const hg = hctx.createRadialGradient(128, 128, 28, 128, 128, 128);
    hg.addColorStop(0, "rgba(52,43,25,.42)");
    hg.addColorStop(0.62, "rgba(52,43,25,.16)");
    hg.addColorStop(1, "rgba(52,43,25,0)");
    hctx.fillStyle = hg;
    hctx.fillRect(0, 0, 256, 256);
    const haloTex = new THREE.CanvasTexture(hc);
    haloTex.colorSpace = THREE.SRGBColorSpace;
    const halo = new THREE.Mesh(
      new THREE.PlaneGeometry(ancho + 5, fondo + 5),
      new THREE.MeshBasicMaterial({ map: haloTex, transparent: true, opacity: 0.5, depthWrite: false })
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.set(cx, -0.17, cz);
    halo.renderOrder = 0;
    this.raiz.add(halo);

    const sombra = new THREE.Mesh(
      new THREE.PlaneGeometry(ancho, fondo),
      new THREE.ShadowMaterial({ color: 0x2c2a1e, opacity: 0.16 })
    );
    sombra.rotation.x = -Math.PI / 2;
    sombra.position.set(cx, 0.004, cz);
    sombra.receiveShadow = true;
    this.raiz.add(sombra);

    const puntos = [];
    const paso = 1;
    for (let x = Math.ceil(minX); x <= maxX; x += paso) {
      puntos.push(new THREE.Vector3(x, 0.008, minZ), new THREE.Vector3(x, 0.008, maxZ));
    }
    for (let z = Math.ceil(minZ); z <= maxZ; z += paso) {
      puntos.push(new THREE.Vector3(minX, 0.008, z), new THREE.Vector3(maxX, 0.008, z));
    }
    const rejilla = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(puntos),
      new THREE.LineBasicMaterial({ color: 0xb3a88f, transparent: true, opacity: 0.16 })
    );
    this.raiz.add(rejilla);

    this.suelo = { minX, maxX, minZ, maxZ, ancho, fondo, cx, cz };
  }

  _anilloSeleccion() {
    const geo = new THREE.RingGeometry(0.92, 1, 72);
    this.anillo = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(PALETA.acento),
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.anillo.rotation.x = -Math.PI / 2;
    this.anillo.position.y = 0.02;
    this.anillo.visible = false;
    this.raiz.add(this.anillo);
  }

  // --- etapa y vista -------------------------------------------------------

  calcularVista(etapa = {}, { inicial = false } = {}) {
    const ids = etapa.enfoque && etapa.enfoque.length ? etapa.enfoque : null;
    const despieceEtapa = etapa.despiece || 0;
    _caja.makeEmpty();
    let n = 0;
    this.raiz.updateMatrixWorld(true);
    for (const [id, { grupo, despiece }] of this.equipos) {
      if (ids && !ids.includes(id)) continue;
      if (despiece && despieceEtapa > 0.02) {
        // Mide la silueta real del equipo despiezado, no solo la cerrada.
        despiece.set(despieceEtapa);
        grupo.updateMatrixWorld(true);
        _caja.expandByObject(grupo);
        despiece.set(this.despieceGlobal);
        grupo.updateMatrixWorld(true);
      } else {
        _caja.expandByObject(grupo);
      }
      n++;
    }
    if (!n) _caja.setFromCenterAndSize(new THREE.Vector3(), new THREE.Vector3(10, 3, 6));
    const centro = _caja.getCenter(new THREE.Vector3());
    const extraY = 0.25;
    centro.y += extraY - 0.32 - (despieceEtapa > 0.05 ? 0.14 : 0);

    const theta = etapa.camara?.theta ?? this.tema.camara?.theta ?? 0.5;
    const phi = etapa.camara?.phi ?? this.tema.camara?.phi ?? 1.0;
    const dir = new THREE.Vector3(Math.sin(phi) * Math.sin(theta), Math.cos(phi), Math.sin(phi) * Math.cos(theta)).normalize();
    const derecha = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), dir).normalize();
    const arriba = new THREE.Vector3().crossVectors(dir, derecha).normalize();

    const fovV = THREE.MathUtils.degToRad(this.camara.fov);
    const tanV = Math.tan(fovV / 2);
    const tanH = tanV * (this.camara.aspect || 1.5);

    const min = new THREE.Vector3(_caja.min.x, _caja.min.y, _caja.min.z);
    const max = new THREE.Vector3(_caja.max.x, _caja.max.y + extraY, _caja.max.z);
    let distancia = 0;
    const v = new THREE.Vector3();
    for (let i = 0; i < 8; i++) {
      v.set(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z).sub(centro);
      const z = v.dot(dir);
      const x = v.dot(derecha);
      const y = v.dot(arriba);
      distancia = Math.max(distancia, z + Math.abs(x) / tanH, z + Math.abs(y) / tanV);
    }
    const margen = despieceEtapa > 0.05 ? 1.2 : 0.92;
    const radio = THREE.MathUtils.clamp(distancia * margen + 0.4, 5.2, 60);
    return {
      objetivo: new THREE.Vector3(centro.x, centro.y, centro.z),
      radio,
      theta,
      phi,
    };
  }

  aplicarEtapa(indice, { instantaneo = false } = {}) {
    const etapa = this.etapas[indice];
    if (!etapa) return;
    this.etapaActual = indice;
    this.despieceManual = false;
    this.objetivoDespiece = etapa.despiece ?? 0;
    if (instantaneo) {
      this.despieceGlobal = this.objetivoDespiece;
      for (const { despiece } of this.equipos.values()) despiece?.set(this.despieceGlobal);
    }
    this.xray = !!etapa.xray;
    this.aplicarRayosX();
    this.orbita.fijar(this.calcularVista(etapa), { instantaneo });

    const activos = new Set(etapa.flujos || (etapa.flujo ? [etapa.flujo] : []));
    for (const [id, { enlace }] of this.enlaces) {
      enlace.setActivo(this.flujosActivos && activos.has(id));
    }

    for (const { grupo } of this.equipos.values()) {
      const bus = grupo.userData.bus;
      if (bus) bus.userData.encendido = !!etapa.bus;
    }

    // Los equipos que no son protagonistas bajan a un segundo plano.
    const foco = etapa.enfoque && etapa.enfoque.length ? new Set(etapa.enfoque) : null;
    for (const [id, { grupo }] of this.equipos) {
      this._atenuar(grupo, foco ? !foco.has(id) : false);
    }

    if (this.seleccion) this.seleccionar(null, { silencioso: true });
  }

  setDespiece(valor) {
    this.objetivoDespiece = THREE.MathUtils.clamp(valor, 0, 1);
    this.despieceManual = true;
  }

  setRayosX(activo) {
    this.xray = !!activo;
    this.aplicarRayosX();
  }

  aplicarRayosX() {
    for (const { despiece } of this.equipos.values()) despiece?.setRayosX(this.xray);
  }

  _atenuar(grupo, atenuado) {
    if (grupo.userData._atenuado === atenuado) return;
    grupo.userData._atenuado = atenuado;
    grupo.traverse((o) => {
      if (!o.isMesh || !o.userData._materialOriginal) return;
      for (const e of o.userData._materialOriginal) {
        if (atenuado) {
          e.material.transparent = true;
          e.material.opacity = Math.min(e.opacidad, 0.16);
          e.material.depthWrite = false;
        } else {
          e.material.transparent = e.transparente;
          e.material.opacity = e.opacidad;
          e.material.depthWrite = e.profundidad;
        }
        e.material.needsUpdate = true;
      }
      o.castShadow = atenuado ? false : o.userData._sombraOriginal;
    });
  }

  setEtiquetas(activo) { this.etiquetasActivas = !!activo; }
  setFlujos(activo) {
    this.flujosActivos = !!activo;
    const etapa = this.etapas[this.etapaActual] || {};
    const activos = new Set(etapa.flujos || (etapa.flujo ? [etapa.flujo] : []));
    for (const [id, { enlace }] of this.enlaces) {
      enlace.setActivo(this.flujosActivos && activos.has(id));
    }
  }

  reiniciarVista() {
    this.orbita.fijar(this.calcularVista(this.etapas[this.etapaActual] || {}));
  }

  // --- selección -----------------------------------------------------------

  seleccionar(id, { silencioso = false } = {}) {
    this.seleccion = id || null;
    const equipo = id ? this.equipos.get(id) : null;
    if (equipo) {
      _caja.setFromObject(equipo.grupo);
      const centro = _caja.getCenter(new THREE.Vector3());
      const tam = _caja.getSize(new THREE.Vector3());
      const radio = Math.max(tam.x, tam.z) / 2 + 0.25;
      this._radioAnillo = radio;
      this.anillo.position.set(centro.x, 0.02, centro.z);
      this.anillo.scale.setScalar(radio);
      this.anillo.visible = true;
    } else {
      this.anillo.visible = false;
    }
    this.etiquetas.marcarActiva(id);
    if (!silencioso) this.alSeleccionar(id || null, equipo ? equipo.spec : null);
  }

  // --- interacción ---------------------------------------------------------

  _ndc(e) {
    const r = this.lienzo.getBoundingClientRect();
    return new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  }

  _raycast(e) {
    const rayo = new THREE.Raycaster();
    rayo.setFromCamera(this._ndc(e), this.camara);
    const impactos = rayo.intersectObjects(this.grupoEquipos.children, true);
    for (const h of impactos) {
      if (!h.object.visible) continue;
      let o = h.object;
      while (o && o.parent !== this.grupoEquipos) o = o.parent;
      if (o) return o.userData.spec?.id || null;
    }
    return null;
  }

  _clic(e) {
    const id = this._raycast(e);
    this.seleccionar(id);
  }

  _hover(e) {
    if (this.orbita?.arrastrando) return;
    const id = this._raycast(e);
    this.lienzo.style.cursor = id ? "pointer" : "grab";
  }

  posicionEnPantalla(id) {
    const equipo = this.equipos.get(id);
    if (!equipo) return null;
    _v.copy(equipo.grupo.position);
    _v.y += Math.min(1.1, equipo.alto * 0.55);
    _v.project(this.camara);
    const r = this.lienzo.getBoundingClientRect();
    return { x: (_v.x * 0.5 + 0.5) * r.width + r.left, y: (-_v.y * 0.5 + 0.5) * r.height + r.top };
  }

  // --- bucle ---------------------------------------------------------------

  redimensionar() {
    const padre = this.lienzo.parentElement;
    const ancho = Math.max(1, padre?.clientWidth || this.lienzo.clientWidth);
    const alto = Math.max(1, padre?.clientHeight || this.lienzo.clientHeight);
    const aspecto = ancho / alto;
    const cambio = Math.abs(aspecto - (this.camara.aspect || 1)) > 0.01;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(ancho, alto, false);
    this.camara.aspect = aspecto;
    this.camara.updateProjectionMatrix();
    if (cambio && this.orbita) {
      // Al cambiar de forma (móvil, ventana) se reencuadra la etapa actual.
      this.orbita.fijar(this.calcularVista(this.etapas[this.etapaActual] || {}), { instantaneo: true });
    }
  }

  _animar() {
    this._raf = requestAnimationFrame(this._animar);
    const dt = Math.min(0.05, this._reloj.getDelta());
    this._tiempo += dt;

    this.orbita?.actualizar(dt);

    if (Math.abs(this.despieceGlobal - this.objetivoDespiece) > 0.0005) {
      const k = 1 - Math.pow(0.002, dt);
      this.despieceGlobal += (this.objetivoDespiece - this.despieceGlobal) * k;
      for (const { despiece } of this.equipos.values()) despiece?.set(this.despieceGlobal);
    }

    this._animarEquipos(dt);
    for (const { enlace } of this.enlaces.values()) enlace.actualizar(dt, this._tiempo);

    if (this.anillo?.visible) {
      const pulso = 1 + Math.sin(this._tiempo * 3) * 0.025;
      this.anillo.scale.setScalar((this._radioAnillo || 1) * pulso);
      this.anillo.material.opacity = 0.5 + Math.sin(this._tiempo * 3) * 0.14;
    }

    this.renderer.render(this.escena, this.camara);

    if (this.etiquetasActivas) {
      this.etiquetas.actualizar(this.camara, this.lienzo, {
        mostrar: true,
        despiece: this.despieceGlobal,
        etapa: this.etapaActual,
        enfocar: this.etapas[this.etapaActual]?.enfoque || null,
      });
    } else {
      this.etiquetas.actualizar(this.camara, this.lienzo, { mostrar: false, despiece: 0, etapa: 0 });
    }

    this.llamadas = this.renderer.info.render.calls;
    this.triangulos = this.renderer.info.render.triangles;
    this._fotogramas++;
    const ahora = performance.now();
    if (ahora - this._tFps > 500) {
      this.fps = Math.round((this._fotogramas * 1000) / (ahora - this._tFps));
      this._fotogramas = 0;
      this._tFps = ahora;
    }
  }

  _animarEquipos(dt) {
    for (const { grupo } of this.equipos.values()) {
      const esfera = grupo.userData.esfera;
      if (esfera) {
        esfera.rotation.y += dt * 0.12;
        const sat = grupo.userData.satelites || [];
        for (const s of sat) {
          const t = this._tiempo * 0.5 + s.fase;
          s.malla.position.set(Math.cos(t) * s.radio, Math.sin(t * 0.7) * 0.32, Math.sin(t) * s.radio);
        }
      }
      const bus = grupo.userData.bus;
      if (bus) {
        const datos = bus.userData;
        datos.tubo.material.opacity = datos.encendido ? 0.85 : 0.28;
        for (let i = 0; i < datos.chispas.length; i++) {
          const chispa = datos.chispas[i];
          chispa.visible = datos.encendido;
          if (!datos.encendido) continue;
          const t = (this._tiempo * 0.28 + i / datos.chispas.length) % 1;
          datos.curva.getPointAt(t, chispa.position);
        }
      }
    }
  }

  // --- APIs para herramientas ---------------------------------------------

  estado() {
    let rendererInfo = "";
    try {
      const gl = this.renderer.getContext();
      const ext = gl.getExtension("WEBGL_debug_renderer_info");
      rendererInfo = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    } catch { /* sin información */ }
    return {
      etapa: this.etapaActual,
      etapas: this.etapas.length,
      seleccion: this.seleccion,
      despiece: Number(this.despieceGlobal.toFixed(3)),
      objetivoDespiece: this.objetivoDespiece,
      xray: this.xray,
      etiquetas: this.etiquetasActivas,
      flujos: this.flujosActivos,
      fps: this.fps,
      llamadas: this.llamadas,
      triangulos: this.triangulos,
      transicionando: this.orbita ? this.orbita.transicionando : false,
      renderer: rendererInfo,
    };
  }

  muestra() {
    this.renderer.render(this.escena, this.camara);
    const c = document.createElement("canvas");
    c.width = 180;
    c.height = 120;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.drawImage(this.lienzo, 0, 0, c.width, c.height);
    const datos = ctx.getImageData(0, 0, c.width, c.height).data;
    const colores = new Set();
    let suma = 0, suma2 = 0, n = 0;
    for (let i = 0; i < datos.length; i += 4) {
      const a = datos[i + 3];
      if (a < 8) continue;
      const r = datos[i], g = datos[i + 1], b = datos[i + 2];
      colores.add((r >> 3) << 10 | (g >> 3) << 5 | (b >> 3));
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      suma += lum;
      suma2 += lum * lum;
      n++;
    }
    const media = n ? suma / n : 0;
    const varianza = n ? suma2 / n - media * media : 0;
    return { colores: colores.size, varianza: Math.round(varianza), noVacio: colores.size > 12 && varianza > 40 };
  }

  destruir() {
    cancelAnimationFrame(this._raf);
    this._observador?.disconnect();
    for (const { enlace } of this.enlaces.values()) enlace.destruir();
    this.etiquetas.limpiar();
    this.renderer.dispose();
  }
}
