// -----------------------------------------------------------------------------
// interfaz.js · paneles HTML: etapas, inspector, métricas, controles y ficha.
// Toda la interfaz está en español y se alimenta del tema JSON.
// -----------------------------------------------------------------------------
import { NOMBRES_TIPO } from "./kit.js";

const ICONOS = {
  entrada: '<path d="M3 12h11"/><path d="M10 8l4 4-4 4"/><path d="M19 5v14"/>',
  despiece: '<path d="M12 3l8 4-8 4-8-4 8-4z"/><path d="M4 12l8 4 8-4"/><path d="M4 17l8 4 8-4"/>',
  politica: '<path d="M6 4h9l3 3v13H6z"/><path d="M9 11h6"/><path d="M9 15h4"/>',
  inspeccion: '<circle cx="11" cy="11" r="6"/><path d="M15.6 15.6L20 20"/><path d="M8.8 11l1.6 1.6L13.6 9"/>',
  salida: '<path d="M21 12H10"/><path d="M14 8l-4 4 4 4"/><path d="M5 5v14"/>',
  registro: '<path d="M5 3h9l4 4v14H5z"/><path d="M9 12h6"/><path d="M9 16h6"/><path d="M9 8h3"/>',
  escudo: '<path d="M12 3l7 3v6c0 4-3 7.2-7 8-4-.8-7-4-7-8V6z"/><path d="M9 12l2 2 4-4"/>',
  nube: '<path d="M7 18h10a4 4 0 0 0 .4-8A6 6 0 0 0 6 11a3.5 3.5 0 0 0 1 7z"/>',
  enlace: '<path d="M10 14a4 4 0 0 1 0-5.6l2.4-2.4a4 4 0 0 1 5.6 5.6L16 13.6"/><path d="M14 10a4 4 0 0 1 0 5.6l-2.4 2.4a4 4 0 0 1-5.6-5.6L8 10.4"/>',
  reloj: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',
};

const icono = (nombre) => ICONOS[nombre] || ICONOS.enlace;

export class Interfaz {
  constructor({ tema, alEtapa, alControl, alVelocidad, alVolverEtapa }) {
    this.tema = tema;
    this.alEtapa = alEtapa;
    this.alControl = alControl;
    this.alVelocidad = alVelocidad;
    this.alVolverEtapa = alVolverEtapa;
    this.etapa = 0;
    this.reproduciendo = false;
    this.$ = (sel, raiz = document) => raiz.querySelector(sel);
    this._cache();
  }

  _cache() {
    this.el = {
      categoria: this.$("#categoria"),
      titulo: this.$("#titulo"),
      subtitulo: this.$("#subtitulo"),
      listaEtapas: this.$("#lista-etapas"),
      caption: this.$("#caption"),
      pieEtapa: this.$("#pie-etapa"),
      pieBarra: this.$("#pie-barra"),
      inspectorCuerpo: this.$("#inspector-cuerpo"),
      inspectorContador: this.$("#inspector-contador"),
      inspectorTitulo: this.$("#inspector-titulo"),
      inspectorTexto: this.$("#inspector-texto"),
      inspectorPuntos: this.$("#inspector-puntos"),
      graficoLinea: this.$("#grafico-linea"),
      graficoArea: this.$("#grafico-area"),
      graficoEtiqueta: this.$("#grafico-etiqueta"),
      graficoCifra: this.$("#grafico-cifra"),
      metricaPrincipal: this.$("#metrica-principal"),
      metricaUnidad: this.$("#metrica-unidad"),
      metricaEtiqueta: this.$("#metrica-etiqueta"),
      metricaDetalle: this.$("#metrica-detalle"),
      seleccion: this.$("#seleccion"),
      sinSeleccion: this.$("#sin-seleccion"),
      seleccionTipo: this.$("#seleccion-tipo"),
      seleccionNombre: this.$("#seleccion-nombre"),
      seleccionRol: this.$("#seleccion-rol"),
      seleccionDatos: this.$("#seleccion-datos"),
      despiece: this.$("#despiece"),
      despieceValor: this.$("#despiece-valor"),
      pieAviso: this.$("#pie-aviso"),
      rotulo: this.$(".rotulo"),
    };
  }

  montar() {
    const meta = this.tema.meta || {};
    document.title = `${meta.titulo || "Explainer 3D"} · ${meta.categoria || "Arquitectura"}`;
    if (meta.categoria) this.el.categoria.innerHTML = `<span class="categoria-linea" aria-hidden="true"></span>${escapar(meta.categoria)}`;
    if (meta.titulo) this.el.titulo.innerHTML = `${escapar(meta.titulo)}<span class="punto">.</span>`;
    if (meta.subtitulo) this.el.subtitulo.textContent = meta.subtitulo;
    if (meta.aviso) this.el.pieAviso.textContent = meta.aviso;
    if (meta.rotuloVista) this.el.rotulo.lastChild.textContent = meta.rotuloVista;
    this._montarEtapas();
    this._conectar();
  }

  _montarEtapas() {
    const frag = document.createDocumentFragment();
    this.tema.etapas.forEach((etapa, i) => {
      const li = document.createElement("li");
      const boton = document.createElement("button");
      boton.type = "button";
      boton.className = "etapa";
      boton.dataset.etapa = String(i);
      boton.setAttribute("aria-label", `Etapa ${i + 1}: ${etapa.titulo}`);
      if (i === 0) boton.setAttribute("aria-current", "step");
      boton.innerHTML = `
        <span class="etapa-icono" aria-hidden="true"><svg viewBox="0 0 24 24">${icono(etapa.icono)}</svg></span>
        <span class="etapa-num">${String(i + 1).padStart(2, "0")}</span>
        <span class="etapa-titulo">${escapar(etapa.titulo)}</span>
        <span class="etapa-barra" aria-hidden="true"></span>`;
      boton.addEventListener("click", () => this.alEtapa(i));
      li.appendChild(boton);
      frag.appendChild(li);
    });
    this.el.listaEtapas.replaceChildren(frag);
  }

  _conectar() {
    document.querySelectorAll("[data-control]").forEach((el) => {
      const control = el.dataset.control;
      if (["reproducir", "xray", "etiquetas", "flujos", "reiniciar", "anterior", "siguiente", "volver-etapa"].includes(control)) {
        el.addEventListener("click", () => this._pulsar(control, el));
      }
      if (control === "despiece") {
        el.addEventListener("input", () => {
          const v = Number(el.value);
          this.el.despieceValor.textContent = `${v} %`;
          el.style.setProperty("--recorrido", `${v}%`);
          this.alControl("despiece", v / 100);
        });
      }
    });
    document.querySelectorAll("[data-velocidad]").forEach((b) => {
      b.addEventListener("click", () => {
        document.querySelectorAll("[data-velocidad]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
        this.alVelocidad(Number(b.dataset.velocidad));
      });
    });
  }

  _pulsar(control, el) {
    if (control === "xray" || control === "etiquetas" || control === "flujos") {
      const activo = el.getAttribute("aria-checked") !== "true";
      el.setAttribute("aria-checked", String(activo));
      this.alControl(control, activo);
      return;
    }
    if (control === "volver-etapa") { this.alVolverEtapa(); return; }
    this.alControl(control);
  }

  setReproduciendo(activo) {
    this.reproduciendo = activo;
    document.querySelectorAll("[data-control='reproducir']").forEach((b) => {
      b.setAttribute("aria-pressed", String(activo));
      const texto = b.querySelector("[data-texto='reproducir']");
      if (texto) texto.textContent = activo ? "Pausar recorrido" : "Iniciar recorrido";
      const uso = b.querySelector("use");
      if (uso) uso.setAttribute("href", activo ? "#i-pausa" : "#i-reproducir");
      const etiqueta = b.querySelector("[aria-label]") ? b : null;
      if (!etiqueta) b.setAttribute("aria-label", activo ? "Pausar recorrido" : "Reproducir recorrido");
    });
  }

  setControl(nombre, valor) {
    if (nombre === "despiece") {
      this.el.despiece.value = String(Math.round(valor * 100));
      this.el.despieceValor.textContent = `${Math.round(valor * 100)} %`;
      this.el.despiece.style.setProperty("--recorrido", `${Math.round(valor * 100)}%`);
      return;
    }
    const el = document.querySelector(`[data-control="${nombre}"]`);
    if (el) el.setAttribute("aria-checked", String(!!valor));
  }

  actualizarEtapa(indice, etapa) {
    this.etapa = indice;
    document.querySelectorAll("[data-etapa]").forEach((b) => {
      if (Number(b.dataset.etapa) === indice) b.setAttribute("aria-current", "step");
      else b.removeAttribute("aria-current");
    });

    this.el.pieEtapa.textContent = `${String(indice + 1).padStart(2, "0")} / ${String(this.tema.etapas.length).padStart(2, "0")}`;
    this.el.inspectorContador.textContent = this.el.pieEtapa.textContent;
    this.el.caption.textContent = etapa.caption || etapa.texto || etapa.titulo;
    this.el.rotulo.lastChild.textContent = etapa.rotuloVista || this.tema.meta?.rotuloVista || "Vista de conjunto";

    const inspector = etapa.inspector || {};
    this.el.inspectorTitulo.textContent = inspector.titulo || etapa.titulo;
    this.el.inspectorTexto.textContent = inspector.texto || etapa.texto || "";
    this.el.inspectorPuntos.replaceChildren(
      ...(inspector.puntos || etapa.puntos || []).map((p) => {
        const li = document.createElement("li");
        li.textContent = p;
        return li;
      })
    );

    const senal = inspector.senal || etapa.senal || [0.2, 0.35, 0.3, 0.5, 0.45, 0.6, 0.55, 0.7];
    this._grafico(senal, inspector.senalEtiqueta || "Actividad de la etapa", inspector.senalCifra || "");

    const metricas = etapa.metricas || {};
    const principal = metricas.principal || {};
    this.el.metricaPrincipal.textContent = principal.valor ?? "—";
    this.el.metricaUnidad.textContent = principal.unidad ?? "";
    this.el.metricaEtiqueta.textContent = principal.etiqueta ?? "";
    this.el.metricaDetalle.replaceChildren(
      ...(metricas.detalle || []).map((m) => {
        const div = document.createElement("div");
        const dt = document.createElement("dt");
        const dd = document.createElement("dd");
        dt.textContent = m.etiqueta;
        dd.textContent = m.valor;
        div.append(dt, dd);
        return div;
      })
    );

    this.el.inspectorCuerpo.classList.add("cambiando");
    setTimeout(() => this.el.inspectorCuerpo.classList.remove("cambiando"), 140);
  }

  _grafico(valores, etiqueta, cifra) {
    const w = 240, h = 46, pad = 3;
    const min = Math.min(...valores), max = Math.max(...valores);
    const rango = max - min || 1;
    const puntos = valores.map((v, i) => {
      const x = pad + (i / Math.max(1, valores.length - 1)) * (w - pad * 2);
      const y = h - pad - ((v - min) / rango) * (h - pad * 2);
      return [x, y];
    });
    const linea = puntos.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
    const area = `${linea} L${w - pad},${h} L${pad},${h} Z`;
    this.el.graficoLinea.setAttribute("d", linea);
    this.el.graficoArea.setAttribute("d", area);
    this.el.graficoEtiqueta.textContent = etiqueta;
    this.el.graficoCifra.textContent = cifra;
  }

  setProgreso(fraccion) {
    const activo = document.querySelector("[data-etapa][aria-current='step']");
    if (activo) activo.style.setProperty("--avance", `${Math.round(fraccion * 100)}%`);
    this.el.pieBarra.style.width = `${Math.min(100, fraccion * 100)}%`;
  }

  mostrarSeleccion(spec) {
    if (!spec) {
      this.el.seleccion.hidden = true;
      this.el.sinSeleccion.hidden = false;
      return;
    }
    this.el.seleccion.hidden = false;
    this.el.sinSeleccion.hidden = true;
    this.el.seleccionTipo.textContent = NOMBRES_TIPO[spec.tipo] || spec.tipo || "Equipo";
    this.el.seleccionNombre.textContent = spec.nombre || spec.id;
    this.el.seleccionRol.textContent = spec.rol || "";
    const ficha = spec.ficha || {};
    this.el.seleccionDatos.replaceChildren(
      ...Object.entries(ficha).map(([k, v]) => {
        const div = document.createElement("div");
        const dt = document.createElement("dt");
        const dd = document.createElement("dd");
        dt.textContent = k;
        dd.textContent = v;
        div.append(dt, dd);
        return div;
      })
    );
    this.el.seleccion.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
  }

  volverASeleccion() {
    this.mostrarSeleccion(null);
  }
}

function escapar(texto) {
  return String(texto ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
