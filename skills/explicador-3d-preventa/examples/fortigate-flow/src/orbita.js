// -----------------------------------------------------------------------------
// orbita.js · cámara orbital con amortiguación, vuelo entre vistas y táctil.
// Sin dependencias: solo three.js.
// -----------------------------------------------------------------------------
import * as THREE from "three";

const suave = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;

export class Orbita {
  constructor(camara, dom, { objetivo = new THREE.Vector3(), radio = 18, theta = 0.6, phi = 1.02 } = {}) {
    this.camara = camara;
    this.dom = dom;
    this.actual = { objetivo: objetivo.clone(), radio, theta, phi };
    this.destino = { objetivo: objetivo.clone(), radio, theta, phi };
    this.limites = { radioMin: 4.5, radioMax: 46, phiMin: 0.2, phiMax: 1.48 };
    this.arrastrando = false;
    this.movido = 0;
    this.ultimo = { x: 0, y: 0 };
    this.pellizco = 0;
    this.interactuado = false;
    this.alCambiarVista = null;
    this._conectar();
    this.aplicar();
  }

  _conectar() {
    const dom = this.dom;
    dom.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      this.arrastrando = true;
      this.movido = 0;
      this.ultimo = { x: e.clientX, y: e.clientY };
      dom.setPointerCapture?.(e.pointerId);
    });
    dom.addEventListener("pointermove", (e) => {
      if (!this.arrastrando || e.pointerType === "touch") return;
      const dx = e.clientX - this.ultimo.x;
      const dy = e.clientY - this.ultimo.y;
      this.movido += Math.abs(dx) + Math.abs(dy);
      this.ultimo = { x: e.clientX, y: e.clientY };
      this.destino.theta -= dx * 0.006;
      this.destino.phi = THREE.MathUtils.clamp(this.destino.phi - dy * 0.005, this.limites.phiMin, this.limites.phiMax);
      this.interactuado = true;
    });
    const soltar = (e) => {
      if (!this.arrastrando) return;
      this.arrastrando = false;
      dom.releasePointerCapture?.(e.pointerId);
      if (this.movido < 6) this._clic?.(e);
    };
    dom.addEventListener("pointerup", soltar);
    dom.addEventListener("pointercancel", () => { this.arrastrando = false; });

    dom.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        this.destino.radio = THREE.MathUtils.clamp(
          this.destino.radio * Math.exp(e.deltaY * 0.0011),
          this.limites.radioMin,
          this.limites.radioMax
        );
        this.interactuado = true;
      },
      { passive: false }
    );

    dom.addEventListener("touchstart", (e) => {
      if (e.touches.length === 2) this.pellizco = distancia(e.touches);
    }, { passive: true });
    dom.addEventListener("touchmove", (e) => {
      if (e.touches.length === 2 && this.pellizco) {
        e.preventDefault();
        const d = distancia(e.touches);
        this.destino.radio = THREE.MathUtils.clamp(this.destino.radio * (this.pellizco / d), this.limites.radioMin, this.limites.radioMax);
        this.pellizco = d;
        this.interactuado = true;
      }
    }, { passive: false });
    dom.addEventListener("touchend", () => { this.pellizco = 0; }, { passive: true });
  }

  alHacerClic(fn) { this._clic = fn; }

  fijar({ objetivo, radio, theta, phi }, { instantaneo = false } = {}) {
    if (objetivo) this.destino.objetivo.copy(objetivo);
    if (radio != null) this.destino.radio = radio;
    if (theta != null) {
      // gira por el camino corto
      let d = theta - this.destino.theta;
      while (d > Math.PI) { theta -= Math.PI * 2; d = theta - this.destino.theta; }
      while (d < -Math.PI) { theta += Math.PI * 2; d = theta - this.destino.theta; }
      this.destino.theta = theta;
    }
    if (phi != null) this.destino.phi = phi;
    if (instantaneo) {
      this.actual.objetivo.copy(this.destino.objetivo);
      this.actual.radio = this.destino.radio;
      this.actual.theta = this.destino.theta;
      this.actual.phi = this.destino.phi;
      this.aplicar();
    }
  }

  reiniciarCon(vista) {
    this.fijar(vista, { instantaneo: false });
    this.interactuado = false;
  }

  get transicionando() {
    const a = this.actual, d = this.destino;
    return (
      a.objetivo.distanceToSquared(d.objetivo) > 1e-4 ||
      Math.abs(a.radio - d.radio) > 0.01 ||
      Math.abs(a.theta - d.theta) > 0.002 ||
      Math.abs(a.phi - d.phi) > 0.002
    );
  }

  actualizar(dt) {
    const k = 1 - Math.pow(0.0015, Math.min(dt, 0.1));
    const a = this.actual, d = this.destino;
    a.objetivo.lerp(d.objetivo, k);
    a.radio = lerp(a.radio, d.radio, k);
    a.theta = lerp(a.theta, d.theta, k);
    a.phi = lerp(a.phi, d.phi, k);
    this.aplicar();
  }

  aplicar() {
    const { radio, theta, phi, objetivo } = this.actual;
    const sen = Math.sin(phi);
    this.camara.position.set(
      objetivo.x + radio * sen * Math.sin(theta),
      objetivo.y + radio * Math.cos(phi),
      objetivo.z + radio * sen * Math.cos(theta)
    );
    this.camara.lookAt(objetivo);
  }
}

function distancia(touches) {
  const [a, b] = touches;
  return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
}

export { suave };
