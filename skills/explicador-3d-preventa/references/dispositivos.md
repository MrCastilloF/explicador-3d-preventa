# Kit de dispositivos

Todos los equipos se construyen con primitivas de Three.js en `templates/src/kit.js`. No hay GLB, Blender ni texturas descargadas. Las texturas de puertos y pantallas se dibujan en canvas.

| `tipo` | Silueta | Altura | Anclas | Se despieza |
|---|---|---|---|---|
| `firewall` | Chasis 1U abierto, tapa, puertos, PCB, NP7, CPU, PSU | 1.9 | `equipo`, `np7`, `cpu`, `psu`, `panel` | sí |
| `router` | Caja baja con dos antenas y panel de puertos | 0.95 | `equipo` | no |
| `switch` | Caja ancha y plana con 10 puertos y LEDs | 0.4 | `equipo` | no |
| `internet` / `nube` | Globo wireframe con anillos y satélites | 1.9 | `equipo` | no |
| `servidor` / `servidor_web` | Torre con bahías y LEDs | 1.5 | `equipo` | no |
| `portatil` / `usuario` / `endpoint` | Puesto con portátil y teclado | 0.5 | `equipo` | no |
| `balanceador` | Prisma hexagonal con tapa gráfica | 0.3 | `equipo` | no |
| `punto_acceso` / `ap` | Poste con domo | 1.15 | `equipo` | no |
| `analizador` | Caja con pantalla de gráfica | 0.95 | `equipo` | no |
| `base_datos` | Tres discos apilados | 1.2 | `equipo` | no |

## Alturas y encuadre

La cámara encuadra por caja envolvente, no por altura nominal. El campo `alto` solo se usa para anclas y para la ficha. Si un equipo nuevo es muy alto o muy ancho, revisa `camara.theta/phi` y el `enfoque` de la etapa.

## Cómo añadir un tipo

1. Escribe una función en `kit.js` que devuelva `{ grupo, alto, anclas }`:

```js
export function miEquipo(spec = {}) {
  const g = new THREE.Group();
  const cuerpo = mallaCaja(1.2, 0.4, 0.8, material(spec.color || "#4a5a52"), 0.06);
  g.add(cuerpo);
  g.userData = { tipo: "mi_equipo", alto: 0.4, anclas: { equipo: new THREE.Vector3(0, 0.5, 0) } };
  return { grupo: g, alto: 0.4, anclas: g.userData.anclas };
}
```

2. Regístralo:

```js
export const CONSTRUCTORES = { …, mi_equipo: miEquipo };
export const NOMBRES_TIPO = { …, mi_equipo: "Mi equipo" };
```

3. Añade el tipo a `scripts/lib/tema.mjs` (`TIPOS`) para que el validador lo acepte.
4. Documenta la silueta en esta tabla.
5. `node scripts/scaffold.mjs …` y comprueba con `site-check`.

## Reglas de construcción

- **Base en `y = 0`**: la geometría de `mallaCaja` nace con la base en cero. No la eleves a `alto/2`.
- **Materiales por malla**: el motor clona los materiales al cargar para poder atenuar equipos fuera de foco. No compartas un material entre piezas que deban cambiar de estado por separado.
- **Sombras**: `castShadow` y `receiveShadow` se activan por defecto en `construirEquipo`.
- **Anclas**: `equipo` debe apuntar a la parte superior visible, no al centro geométrico. Es el punto del rótulo.
- **Escala**: 1 unidad ≈ 0.5 m de lectura. Un firewall de 2.7 unidades es legible a 1600 px; un equipo de 0.3 se pierde.
- **Detalle por silueta**: puertos, LEDs, rejillas y asas venden el equipo más que un color. Usa canvas para textos y tramas.

## Despiece

Para que un equipo se abra:

```js
const tapa = new THREE.Group();
tapa.userData.explode = [0, 1.35, -1.15]; // destino
tapa.userData.stage = 0;                  // sale primero
tapa.userData.shell = true;               // admite "Ver por dentro"
g.add(tapa);
```

- `stage` 0: tapas y carcasas; 1: placas y fuentes; 2: módulos y ventiladores.
- Deja hueco para que las piezas no se solapen al 100 %. La cámara mide la silueta despiezada real, pero un abanico mal pensado sigue pareciendo un montón.
- Las piezas internas que quieras rotular deben quedar expuestas en `anclasObjetos` (ver `firewall()`), y el tema las referencia con `etiquetas[].ancla`.

## Riesgos visuales

- **Tapa gigante flotando**: si la tapa se queda encima del equipo, tapa la vista cenital. Muévela en diagonal (y, z) para dejarla a un lado.
- **Equipos que se solapan**: separa al menos 1.5 unidades entre cajas; las etiquetas necesitan aire.
- **Demasiados equipos**: 12 es el límite práctico. Agrupa usuarios o servidores.
- **Enlaces que atraviesan equipos**: sube `arco` o cambia la posición del equipo intermedio.
