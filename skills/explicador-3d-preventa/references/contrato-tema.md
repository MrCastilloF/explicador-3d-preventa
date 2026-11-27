# Contrato del tema (`theme.json`)

El motor no sabe de FortiGate ni de SD-WAN: todo lo específico vive en `theme.json`. Un tema válido produce una página completa sin tocar `src/`.

## Esqueleto

```json
{
  "meta": {},
  "suelo": {},
  "camara": {},
  "escalaEquipos": 1.15,
  "zonas": [],
  "dispositivos": [],
  "enlaces": [],
  "etiquetas": [],
  "etapas": []
}
```

## `meta`

| Campo | Tipo | Uso |
|---|---|---|
| `titulo` | string | H1. Se le añade un punto naranja al final. |
| `categoria` | string | Línea superior en mayúsculas. Ej. «Seguridad perimetral». |
| `subtitulo` | string | 1–2 líneas de contexto. |
| `rotuloVista` | string | Rótulo por defecto de la escena. |
| `aviso` | string | Pie. Debe declarar que el montaje es ilustrativo. |

## `suelo`

| Campo | Defecto | Uso |
|---|---|---|
| `color` | `#f6f1e6` | Color de la plataforma. |
| `margen` | `1.0` | Margen alrededor de los equipos. Súbelo si las etiquetas se salen. |

## `camara`

| Campo | Defecto | Uso |
|---|---|---|
| `fov` | `38` | Lente larga: menos deformación. |
| `theta` | `0.5` | Giro horizontal. `0.4` = casi frontal; `0.8` = diagonal. |
| `phi` | `1.0` | Inclinación. `0.6` = más cenital; `1.1` = más a ras de suelo. |

Cada etapa puede sobrescribir `theta` y `phi` con `camara: { theta, phi }`.

## `dispositivos[]`

| Campo | Obligatorio | Uso |
|---|---|---|
| `id` | sí | Referencia para enlaces, etapas y etiquetas. Único. |
| `tipo` | sí | Constructor del kit (ver `dispositivos.md`). |
| `nombre` | recomendado | Título del equipo en el inspector. |
| `x`, `z` | sí | Posición en el plano. `y` opcional para elevarlo. |
| `rol` | recomendado | Frase de una línea en la ficha. |
| `ficha` | recomendado | Pares clave/valor del inspector. |
| `etiqueta` | no | Texto del rótulo. `false` lo oculta. |
| `color` | no | Color base del equipo. |
| `despiece` | no | `true` si el equipo se abre. Solo uno por escena. |
| `escala` | no | Multiplicador sobre `escalaEquipos`. |
| `rot` | no | Giro en radianes. |

```json
{
  "id": "fw", "tipo": "firewall", "nombre": "FortiGate",
  "x": 0, "z": 0, "despiece": true, "color": "#0f5c4f",
  "rol": "Inspecciona, decide y registra.",
  "ficha": { "Interfaces": "8×GE · 2×SFP+", "Modo": "NAT + IPS" }
}
```

## `enlaces[]`

| Campo | Defecto | Uso |
|---|---|---|
| `id` | — | Referencia para `etapas[].flujos`. |
| `de`, `a` | — | Ids de dispositivos. La animación va de `de` a `a`. |
| `color` | acento | Color del tubo y de los paquetes. |
| `grosor` | `0.022` | Radio del tubo. |
| `particulas` | `4` | Paquetes por enlace. |
| `velocidad` | `0.16` | Vueltas por segundo. |
| `arco` | auto | Altura del arco central. |

Los extremos se calculan solos contra la caja de cada equipo; no hay que declarar puertos.

## `etiquetas[]`

Rótulos internos que aparecen al despiezar.

| Campo | Uso |
|---|---|
| `texto` | Texto del rótulo. |
| `dispositivo` | Equipo al que pertenece. |
| `ancla` | Pieza declarada por el constructor (`np7`, `cpu`, `psu`, `tapa`). |
| `punto` | Offset local sobre la pieza `[x, y, z]`. |
| `etapas` | Índices (0-based) en los que se muestra. |
| `desde` | Despiece mínimo para mostrarlo (0–1, defecto 0.45). |

Los rótulos internos se colocan en columnas laterales con línea guía; no tapan el equipo.

## `etapas[]`

| Campo | Uso |
|---|---|
| `id`, `titulo` | Identidad y tarjeta inferior. |
| `icono` | `entrada`, `despiece`, `politica`, `inspeccion`, `salida`, `registro`, `escudo`, `nube`, `enlace`, `reloj`. |
| `caption` | Frase de la barra de la escena. Una línea. |
| `enfoque` | Ids que se iluminan; el resto se atenúa y se encuadra el foco. |
| `flujos` | Ids de enlaces activos. |
| `despiece` | 0–1. Cuánto se abre el equipo protagonista. |
| `xray` | Carcasa translúcida. |
| `bus` | Enciende el bus interno del firewall (si el constructor lo tiene). |
| `duracion` | Segundos en autoplay (defecto 9). |
| `rotuloVista` | Rótulo de la escena para esta etapa. |
| `camara` | `{ theta, phi }` opcional. |
| `inspector` | `{ titulo, texto, puntos[], senal[], senalEtiqueta, senalCifra }`. |
| `metricas` | `{ principal: {valor, unidad, etiqueta}, detalle: [{etiqueta, valor}] }`. |

```json
{
  "id": "dentro", "icono": "despiece", "titulo": "Dentro del equipo",
  "caption": "La tapa se separa: puertos, NP7, CPU y fuente…",
  "enfoque": ["fw"], "flujos": ["wan-firewall"],
  "despiece": 1, "xray": false, "duracion": 10,
  "camara": { "theta": 0.72, "phi": 0.92 },
  "inspector": {
    "titulo": "El despiece del equipo",
    "texto": "El tráfico con sesión se acelera en el ASIC…",
    "puntos": ["Los puertos SFP+…", "El NP7…", "La fuente…"],
    "senal": [0.35, 0.44, 0.4, 0.55, 0.52, 0.6],
    "senalEtiqueta": "Carga del ASIC", "senalCifra": "64 %"
  },
  "metricas": {
    "principal": { "valor": "42", "unidad": "Gbps", "etiqueta": "Throughput con offload" },
    "detalle": [{ "etiqueta": "Sesiones", "valor": "1,2 M" }]
  }
}
```

## Validación

`scaffold.mjs` valida ids, tipos, referencias, rangos y tamaños antes de copiar. Errores bloquean; avisos no. Para validar sin generar:

```bash
node scripts/validate-theme.mjs theme.json
```

## Deep links

- `?etapa=3` — abre en la etapa 3 (1-based).
- `?grabar=1` — oculta pistas y pie; recorrido en pausa.
- `?despiece=60` — fija el despiece al 60 %.
- `?xray=1` — carcasa translúcida al cargar.
