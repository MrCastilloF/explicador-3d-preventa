// -----------------------------------------------------------------------------
// flujo.js · enlaces de red con paquetes animados
//
//   const enlace = new Enlace({ curva, color, grosor });
//   enlace.setActivo(true);
//   enlace.actualizar(dt, tiempo);
// -----------------------------------------------------------------------------
import * as THREE from "three";

let texturaBrillo = null;
function brillo() {
  if (texturaBrillo) return texturaBrillo;
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.35, "rgba(255,255,255,.65)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  texturaBrillo = new THREE.CanvasTexture(c);
  texturaBrillo.colorSpace = THREE.SRGBColorSpace;
  return texturaBrillo;
}

export class Enlace {
  constructor({ curva, color = "#df6335", grosor = 0.02, particulas = 4, velocidad = 0.16 }) {
    this.curva = curva;
    this.color = new THREE.Color(color);
    this.grosor = grosor;
    this.activo = false;
    this.velocidad = velocidad;
    this.grupo = new THREE.Group();
    this.grupo.name = "enlace";

    const matTubo = new THREE.MeshStandardMaterial({
      color: this.color,
      emissive: this.color.clone().multiplyScalar(0.55),
      emissiveIntensity: 0.5,
      roughness: 0.45,
      metalness: 0.1,
      transparent: true,
      opacity: 0.36,
    });
    const tubo = new THREE.Mesh(new THREE.TubeGeometry(curva, 64, grosor, 6, false), matTubo);
    tubo.receiveShadow = false;
    this.tubo = tubo;
    this.grupo.add(tubo);

    this.particulas = [];
    for (let i = 0; i < particulas; i++) {
      const malla = new THREE.Mesh(
        new THREE.SphereGeometry(0.035, 8, 6),
        new THREE.MeshBasicMaterial({ color: this.color.clone().offsetHSL(0, 0, 0.12), toneMapped: false })
      );
      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: brillo(),
          color: this.color,
          transparent: true,
          opacity: 0.55,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        })
      );
      halo.scale.setScalar(0.34);
      malla.add(halo);
      malla.visible = false;
      this.grupo.add(malla);
      this.particulas.push({ malla, t: i / particulas });
    }
    this.grupo.userData.enlace = this;
  }

  setActivo(activo) {
    this.activo = activo;
    this.tubo.material.opacity = activo ? 0.95 : 0.22;
    this.tubo.material.emissiveIntensity = activo ? 0.85 : 0.15;
    for (const p of this.particulas) p.malla.visible = activo;
  }

  actualizar(dt, tiempo) {
    if (!this.activo) return;
    const avance = dt * this.velocidad;
    for (let i = 0; i < this.particulas.length; i++) {
      const p = this.particulas[i];
      p.t = (p.t + avance + (i === 0 ? Math.sin(tiempo * 0.6) * 0.0004 : 0)) % 1;
      this.curva.getPointAt(p.t, p.malla.position);
      const pulso = 0.85 + Math.sin(tiempo * 4 + i) * 0.15;
      p.malla.scale.setScalar(pulso);
    }
  }

  destruir() {
    this.grupo.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        for (const m of [].concat(o.material)) {
          if (m.map && m.map !== texturaBrillo) m.map.dispose();
          m.dispose();
        }
      }
    });
  }
}

// Curva suave entre dos puntos con una elevación ligera en el centro.
export function curvaEnlace(desde, hasta, { altura = 0.3, desvio = 0 } = {}) {
  const medio = new THREE.Vector3().addVectors(desde, hasta).multiplyScalar(0.5);
  medio.y = Math.max(desde.y, hasta.y) + altura;
  medio.x += desvio;
  return new THREE.CatmullRomCurve3([desde.clone(), medio, hasta.clone()], false, "catmullrom", 0.35);
}
