// -----------------------------------------------------------------------------
// explosivo.js · vista explosionada por etapas para cualquier grupo de three.js
//
// Las piezas se declaran en el propio modelo:
//   pieza.userData.explode = [x, y, z]
//   pieza.userData.stage   = 0 | 1 | 2
//   pieza.userData.shell   = true  (carcasa: rayos X)
//
//   const despiece = new Despiece(grupo);
//   despiece.set(0.5);
// -----------------------------------------------------------------------------
import * as THREE from "three";

const suave = (t) => t * t * (3 - 2 * t);

export class Despiece {
  constructor(grupo) {
    this.grupo = grupo;
    this.piezas = [];
    this.etapas = 0;
    grupo.traverse((o) => {
      const off = o.userData?.explode;
      if (!off) return;
      this.piezas.push({
        objeto: o,
        origen: o.position.clone(),
        destino: new THREE.Vector3(off[0] || 0, off[1] || 0, off[2] || 0),
        etapa: o.userData.stage ?? 0,
      });
      this.etapas = Math.max(this.etapas, (o.userData.stage ?? 0) + 1);
    });
    this.t = 0;
    this.materialesCarcasa = [];
    grupo.traverse((o) => {
      if (!o.isMesh || !esCarcasa(o)) return;
      for (const m of [].concat(o.material)) {
        if (!this.materialesCarcasa.find((x) => x.m === m)) {
          this.materialesCarcasa.push({
            m,
            opacidad: m.opacity,
            transparente: m.transparent,
            profundidad: m.depthWrite,
          });
        }
      }
    });
    this.rayosX = false;
  }

  set(t) {
    this.t = THREE.MathUtils.clamp(t, 0, 1);
    const ventana = 0.5;
    for (const p of this.piezas) {
      const inicio = this.etapas > 1 ? (p.etapa / Math.max(1, this.etapas - 1)) * 0.5 : 0;
      const k = suave(THREE.MathUtils.clamp((this.t - inicio) / ventana, 0, 1));
      p.objeto.position.copy(p.origen).addScaledVector(p.destino, k);
    }
  }

  setRayosX(activo, opacidad = 0.22) {
    if (this.rayosX === activo) return;
    this.rayosX = activo;
    for (const e of this.materialesCarcasa) {
      e.m.transparent = activo || e.transparente;
      e.m.opacity = activo ? opacidad : e.opacidad;
      e.m.depthWrite = activo ? false : e.profundidad;
      e.m.needsUpdate = true;
    }
  }
}

function esCarcasa(objeto) {
  for (let o = objeto; o; o = o.parent) if (o.userData?.shell) return true;
  return false;
}
