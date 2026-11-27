// -----------------------------------------------------------------------------
// etiquetas.js · rótulos HTML anclados a puntos 3D, con línea guía y anticolisión
//
//   const etiquetas = new Etiquetas(contenedor, { svg });
//   etiquetas.agregar({ texto: "FortiGate", objeto: grupo, punto: new Vector3(0,1,0) });
//   // cada frame, después de renderizar:
//   etiquetas.actualizar(camara, lienzo, { mostrar: true, despiece: 0.6, etapa: 1 });
//
// Los rótulos se colocan junto a su ancla (no en columnas fijas) y se empujan
// entre sí para no solaparse. Los internos solo aparecen al despiezar.
// -----------------------------------------------------------------------------
import * as THREE from "three";

const _v = new THREE.Vector3();

export class Etiquetas {
  constructor(contenedor) {
    this.contenedor = contenedor;
    this.items = [];
    this.svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    this.svg.setAttribute("aria-hidden", "true");
    contenedor.appendChild(this.svg);
    this.margen = 10;
    this.separacion = 4;
  }

  agregar({ id, texto, objeto, punto, tipo = "dispositivo", color, etapas = null, desde = 0, dispositivoId = null }) {
    const el = document.createElement("div");
    el.className = "etiqueta";
    el.dataset.interna = tipo === "interna" ? "true" : "false";
    el.dataset.tipo = tipo;
    el.textContent = texto;
    if (color) el.style.setProperty("--etiqueta-color", color);
    const linea = document.createElementNS("http://www.w3.org/2000/svg", "path");
    linea.setAttribute("class", "lider");
    linea.dataset.interna = tipo === "interna" ? "true" : "false";
    linea.dataset.tipo = tipo;
    this.contenedor.appendChild(el);
    this.svg.appendChild(linea);
    const item = {
      id,
      texto,
      objeto,
      punto: (punto || new THREE.Vector3(0, 0, 0)).clone(),
      tipo,
      etapas,
      desde,
      dispositivoId,
      el,
      linea,
      visible: false,
    };
    this.items.push(item);
    return item;
  }

  limpiar() {
    for (const it of this.items) {
      it.el.remove();
      it.linea.remove();
    }
    this.items.length = 0;
  }

  marcarActiva(id) {
    for (const it of this.items) {
      it.el.dataset.activa = it.id === id || (it.objeto && it.objeto.userData?.spec?.id === id) ? "true" : "false";
    }
  }

  actualizar(camara, lienzo, { mostrar = true, despiece = 0, etapa = 0, enfocar = null } = {}) {
    if (!camara || !lienzo) return;
    const r = lienzo.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const visibles = [];

    for (const it of this.items) {
      const porEtapa = !it.etapas || it.etapas.includes(etapa);
      const porDespiece = it.tipo === "interna"
        ? despiece >= (it.desde || 0.42)
        : !(it.tipo === "dispositivo" && despiece > 0.55);
      const enFoco = !enfocar || !it.dispositivoId || enfocar.includes(it.dispositivoId);
      const activa = mostrar && porEtapa && porDespiece && enFoco && it.objeto;
      if (!activa) {
        ocultar(it);
        continue;
      }
      _v.copy(it.punto);
      it.objeto.localToWorld(_v);
      _v.project(camara);
      const dentro = _v.z < 1.05 && Math.abs(_v.x) < 1.12 && Math.abs(_v.y) < 1.12;
      if (!dentro) {
        ocultar(it);
        continue;
      }
      it.sx = (_v.x * 0.5 + 0.5) * r.width;
      it.sy = (-_v.y * 0.5 + 0.5) * r.height;
      it.el.style.display = "";
      it.linea.classList.remove("oculto");
      it.el.classList.add("visible");
      it.visible = true;
      visibles.push(it);
    }

    // medir
    for (const it of visibles) {
      it.w = it.el.offsetWidth || 96;
      it.h = it.el.offsetHeight || 22;
    }

    const normales = visibles.filter((it) => it.tipo !== "interna");
    const internas = visibles.filter((it) => it.tipo === "interna");

    for (const it of normales) {
      const aLaDerecha = it.sx < r.width * 0.62;
      let x = aLaDerecha ? it.sx + 16 : it.sx - 16 - it.w;
      x = Math.max(this.margen, Math.min(r.width - it.w - this.margen, x));
      it.x = x;
      it.y = it.sy - it.h - 9;
      if (it.y < this.margen) it.y = it.sy + 11;
    }
    this._separar(normales, r);

    // Los rótulos internos van a las columnas laterales, como en un plano.
    for (const it of internas) {
      it.lado = it.sx < r.width / 2 ? "izq" : "der";
      it.x = it.lado === "izq" ? 10 : r.width - it.w - 10;
      it.y = it.sy - it.h / 2;
    }
    for (const lado of ["izq", "der"]) {
      const col = internas.filter((it) => it.lado === lado).sort((a, b) => a.sy - b.sy);
      let y = this.margen;
      for (const it of col) {
        it.y = Math.max(it.sy - it.h / 2, y);
        y = it.y + it.h + 3;
      }
      const sobra = y - r.height + this.margen;
      if (sobra > 0) for (const it of col) it.y -= sobra;
    }

    for (const it of visibles) {
      it.el.style.transform = `translate(${Math.round(it.x)}px, ${Math.round(it.y)}px)`;
      const ax = Math.round(it.sx);
      const ay = Math.round(it.sy);
      if (it.tipo === "interna") {
        const px = it.lado === "izq" ? it.x + it.w : it.x;
        const py = it.y + it.h / 2;
        it.linea.setAttribute("d", `M${px},${py} L${ax},${ay}`);
      } else {
        // Sale del borde del rótulo más cercano al ancla.
        const px = Math.round(Math.max(it.x + 3, Math.min(it.x + it.w - 3, ax)));
        const py = ay < it.y ? it.y : ay > it.y + it.h ? it.y + it.h : it.y + it.h / 2;
        const hondo = Math.abs(py - ay) < 2 ? (ax < it.x ? it.x : it.x + it.w) : px;
        it.linea.setAttribute("d", `M${hondo},${py} L${ax},${ay}`);
      }
    }
  }

  _separar(lista, r) {
    lista.sort((a, b) => a.y - b.y);
    for (let i = 0; i < lista.length; i++) {
      const a = lista[i];
      for (let j = 0; j < i; j++) {
        const b = lista[j];
        const solapaX = a.x < b.x + b.w + 6 && a.x + a.w + 6 > b.x;
        if (solapaX && a.y < b.y + b.h + this.separacion && a.y + a.h + this.separacion > b.y) {
          a.y = b.y + b.h + this.separacion;
        }
      }
      a.y = Math.max(this.margen, Math.min(r.height - a.h - this.margen, a.y));
    }
  }
}

function ocultar(it) {
  it.el.classList.remove("visible");
  it.el.style.display = "none";
  it.linea.classList.add("oculto");
  it.visible = false;
}
