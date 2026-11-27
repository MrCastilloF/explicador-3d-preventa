// -----------------------------------------------------------------------------
// main.js · arranque del explainer: tema, escena, interfaz y recorrido guiado.
//
// URL:
//   ?etapa=3      empieza en la etapa 3 (1..n)
//   ?grabar=1     modo grabación: sin pistas ni pie, recorrido en pausa
//   ?despiece=60  fija la vista explosionada (0..100)
//   ?xray=1       carcasa translúcida al cargar
// -----------------------------------------------------------------------------
import { Escena } from "./escena.js";
import { Interfaz } from "./interfaz.js";

performance.mark("explicador:inicio");

const params = new URLSearchParams(location.search);
const reducido = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

class Aplicacion {
  constructor(tema) {
    this.tema = tema;
    this.etapaActual = 0;
    this.reproduciendo = false;
    this.velocidad = 1;
    this.progreso = 0;
    this.duracion = 9;
    this._ultimo = performance.now();
    this._raf = null;

    const lienzo = document.querySelector("#lienzo");
    const contenedorEtiquetas = document.querySelector("#etiquetas");

    this.interfaz = new Interfaz({
      tema,
      alEtapa: (i) => { this.pausar(); this.irAEtapa(i); },
      alControl: (control, valor) => this._control(control, valor),
      alVelocidad: (v) => { this.velocidad = v; },
      alVolverEtapa: () => { this.escena.seleccionar(null); },
    });
    this.interfaz.montar();

    this.escena = new Escena({
      lienzo,
      contenedorEtiquetas,
      tema,
      alSeleccionar: (id, spec) => {
        this.seleccionActual = id;
        this.interfaz.mostrarSeleccion(spec);
      },
    });
    this.seleccionActual = null;

    this._atajos();
    this._arranque();
    this._bucle();

    lienzo.addEventListener("pointerdown", () => {
      document.querySelector("#pista-escena")?.classList.add("oculta");
      const chip = document.querySelector("#chip-camara");
      if (chip) chip.textContent = "Órbita libre";
      if (this.reproduciendo) this.pausar();
    });
    lienzo.addEventListener("wheel", () => {
      const chip = document.querySelector("#chip-camara");
      if (chip) chip.textContent = "Órbita libre";
    }, { passive: true });

    document.body.classList.toggle("grabando", params.get("grabar") === "1");
    document.documentElement.dataset.listo = "true";

    requestAnimationFrame(() => requestAnimationFrame(() => {
      performance.mark("explicador:listo");
      window.__listo = true;
      const cargador = document.querySelector("#cargador");
      if (cargador) {
        cargador.classList.add("oculto");
        setTimeout(() => cargador.remove(), 650);
      }
    }));
  }

  _arranque() {
    const total = this.tema.etapas.length;
    const deep = Number(params.get("etapa"));
    const inicial = Number.isFinite(deep) && deep >= 1 && deep <= total ? deep - 1 : 0;
    this.irAEtapa(inicial, { instantaneo: reducido || params.get("grabar") === "1", silencioso: true });

    const despiece = Number(params.get("despiece"));
    if (Number.isFinite(despiece) && params.has("despiece")) {
      this.escena.setDespiece(despiece / 100);
      this.interfaz.setControl("despiece", despiece / 100);
    }
    if (params.get("xray") === "1") {
      this.escena.setRayosX(true);
      this.interfaz.setControl("xray", true);
    }
    if (!reducido && params.get("grabar") !== "1" && params.get("autoplay") !== "0") {
      // arranca en pausa: el presentador decide cuándo empieza el recorrido
      this.interfaz.setReproduciendo(false);
    }
  }

  _atajos() {
    document.addEventListener("keydown", (e) => {
      if (e.target.closest("input, select, textarea")) return;
      if (e.target.closest("button, a, [role='button']") && (e.key === " " || e.key === "Enter")) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      switch (e.key) {
        case " ":
          e.preventDefault();
          this._alternar();
          break;
        case "ArrowRight":
          e.preventDefault();
          this.pausar();
          this.irAEtapa((this.etapaActual + 1) % this.tema.etapas.length);
          break;
        case "ArrowLeft":
          e.preventDefault();
          this.pausar();
          this.irAEtapa((this.etapaActual - 1 + this.tema.etapas.length) % this.tema.etapas.length);
          break;
        case "r":
        case "R":
          this.escena.reiniciarVista();
          break;
        case "x":
        case "X": {
          const nuevo = !this.escena.xray;
          this.escena.setRayosX(nuevo);
          this.interfaz.setControl("xray", nuevo);
          break;
        }
        case "l":
        case "L": {
          const nuevo = !this.escena.etiquetasActivas;
          this.escena.setEtiquetas(nuevo);
          this.interfaz.setControl("etiquetas", nuevo);
          break;
        }
        default: {
          const n = Number(e.key);
          if (n >= 1 && n <= this.tema.etapas.length) {
            this.pausar();
            this.irAEtapa(n - 1);
          }
        }
      }
    });
  }

  irAEtapa(indice, { instantaneo = reducido, silencioso = false } = {}) {
    const total = this.tema.etapas.length;
    const i = ((indice % total) + total) % total;
    const etapa = this.tema.etapas[i];
    this.etapaActual = i;
    this.progreso = 0;
    this.duracion = etapa.duracion || 9;
    this.escena.aplicarEtapa(i, { instantaneo });
    this.interfaz.actualizarEtapa(i, etapa);
    this.interfaz.setControl("xray", this.escena.xray);
    this.interfaz.setControl("despiece", this.escena.objetivoDespiece);
    this.interfaz.setProgreso(0);
    const chip = document.querySelector("#chip-camara");
    if (chip) chip.textContent = "Vista guiada";
    if (!silencioso) {
      try {
        const url = new URL(location.href);
        url.searchParams.set("etapa", String(i + 1));
        history.replaceState(null, "", url);
      } catch { /* file:// */ }
    }
  }

  _control(control, valor) {
    switch (control) {
      case "reproducir": this._alternar(); break;
      case "xray": this.escena.setRayosX(valor); break;
      case "etiquetas": this.escena.setEtiquetas(valor); break;
      case "flujos": this.escena.setFlujos(valor); break;
      case "despiece": this.escena.setDespiece(valor); break;
      case "reiniciar": this.escena.reiniciarVista(); {
        const chip = document.querySelector("#chip-camara");
        if (chip) chip.textContent = "Vista guiada";
      } break;
      case "anterior": this.pausar(); this.irAEtapa(this.etapaActual - 1); break;
      case "siguiente": this.pausar(); this.irAEtapa(this.etapaActual + 1); break;
      default: break;
    }
  }

  _alternar() {
    if (this.reproduciendo) this.pausar();
    else this.reproducir();
  }

  reproducir(estado = true) {
    this.reproduciendo = !!estado;
    this.interfaz.setReproduciendo(this.reproduciendo);
    if (this.reproduciendo && this.progreso >= 0.999) this.progreso = 0;
    this._ultimo = performance.now();
  }

  pausar() {
    this.reproduciendo = false;
    this.interfaz.setReproduciendo(false);
  }

  _bucle() {
    const paso = (ahora) => {
      const dt = Math.min(0.1, (ahora - this._ultimo) / 1000);
      this._ultimo = ahora;
      if (this.reproduciendo) {
        this.progreso += (dt * this.velocidad) / this.duracion;
        if (this.progreso >= 1) {
          const ultima = this.etapaActual === this.tema.etapas.length - 1;
          if (ultima) {
            this.progreso = 1;
            this.interfaz.setProgreso(1);
            this.pausar();
          } else {
            this.irAEtapa(this.etapaActual + 1);
            this.reproduciendo = true;
            this.interfaz.setReproduciendo(true);
          }
        } else {
          this.interfaz.setProgreso(this.progreso);
        }
      }
      this._raf = requestAnimationFrame(paso);
    };
    this._raf = requestAnimationFrame(paso);
  }

  estado() {
    return { ...this.escena.estado(), reproduciendo: this.reproduciendo, velocidad: this.velocidad };
  }
}

async function iniciar() {
  try {
    const respuesta = await fetch("./theme.json", { cache: "no-store" });
    if (!respuesta.ok) throw new Error(`No se pudo cargar theme.json (${respuesta.status})`);
    const tema = await respuesta.json();
    performance.mark("explicador:tema");
    if (!tema.etapas?.length) throw new Error("El tema no declara etapas.");
    if (!tema.dispositivos?.length) throw new Error("El tema no declara dispositivos.");
    globalThis.__aplicacion = new Aplicacion(tema);
    performance.mark("explicador:escena");
    exponerApi(globalThis.__aplicacion);
  } catch (error) {
    console.error(error);
    mostrarError(error.message || String(error));
  }
}

function exponerApi(app) {
  const esperar = () =>
    new Promise((resolver) => {
      const inicio = performance.now();
      const revisar = () => {
        if (!app.escena.orbita.transicionando || performance.now() - inicio > 2200) resolver();
        else setTimeout(revisar, 50);
      };
      revisar();
    });

  window.__app = {
    etapas: app.tema.etapas.map((e, i) => ({ id: e.id || String(i), titulo: e.titulo })),
    etapaActual: () => app.etapaActual,
    irAEtapa: async (i, { instantaneo = false } = {}) => {
      app.pausar();
      app.irAEtapa(i, { instantaneo });
      await esperar();
    },
    seleccionar: (id) => {
      app.escena.seleccionar(id);
      return app.seleccionActual;
    },
    seleccionActual: () => app.seleccionActual,
    dispositivoIds: () => [...app.escena.equipos.keys()],
    posicionEnPantalla: (id) => app.escena.posicionEnPantalla(id),
    estado: () => app.estado(),
    muestra: () => app.escena.muestra(),
    reiniciarVista: () => app.escena.reiniciarVista(),
    reproducir: (v = true) => app.reproducir(v),
    pausar: () => app.pausar(),
    tema: () => app.tema.meta || {},
    tiempos: () =>
      Object.fromEntries(
        performance.getEntriesByType("mark").map((m) => [m.name.replace("explicador:", ""), Math.round(m.startTime)])
      ),
  };
}

function mostrarError(mensaje) {
  const caja = document.createElement("div");
  caja.className = "error-carga";
  caja.innerHTML = `<h2>No se pudo iniciar el explainer</h2><p></p><pre></pre>`;
  caja.querySelector("p").textContent = "Revisa que theme.json exista junto a index.html y que la consola no tenga más errores.";
  caja.querySelector("pre").textContent = mensaje;
  document.body.appendChild(caja);
}

iniciar();
