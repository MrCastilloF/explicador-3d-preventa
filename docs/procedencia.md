# Procedencia y revisión de los repositorios de origen

Fecha de revisión: **27 de noviembre de 2026**. Clonado superficial (`git clone --depth 1`) de cada repositorio, lectura de `README`, `SKILL.md`, scripts y manifiestos, y búsqueda de llamadas de red, ejecución de comandos y ganchos de instalación.

El código de `skills/explicador-3d-preventa/` es original. De los repositorios se tomaron **patrones, estructura y criterios**; no se copiaron archivos ni se ejecutaron sus instaladores.

## Resumen

| Repositorio | Commit | Licencia | Archivos revisados | Uso en este proyecto |
|---|---|---|---|---|
| `Moh4696/open-3d-skills` | `53beb89` | MIT | `skills/exploded-view/*`, `skills/threejs-scene/*`, `skills/site-check/*`, `skills/frame-capture/*`, `install.sh`, `requirements.txt` | Patrón de despiece por etapas, rayos X, rótulos con línea guía, criterios de verificación y captura. Reescrito en JS/CDP. |
| `viettranx/3dviz-pro-max` | `d077e0e` | MIT | `skills/3dviz-pro-max/SKILL.md`, `templates/docs/scene-spec.json`, `templates/checklists/*` | Flujo de diez pasos, ficha de escena y checklist de inspección. Sin código. |
| `CloudAI-X/threejs-skills` | `0e18186` | MIT | 13 `SKILL.md` (`fundamentals`, `lighting`, `materials`, `interaction`, `performance`, `postprocessing`, …) | Buenas prácticas de renderer, luces, materiales e interacción. Sin código ejecutable. |
| `scottstts/Threejs-Awesome-Graphics-Agent-Skills` | `3bd9528` | MIT AND GPL-3.0-only | `bin/*.mjs`, `package.json`, `skills/*/SKILL.md` (29 skills) | Criterios de iluminación y materiales. **No se copió código ni material GPL.** |
| `Impertio-Studio/Three.js-Claude-Skill-Package` | `6c190f0` | MIT | `skills/source/**`, `package.json`, `CLAUDE.md`, `START-PROMPT.md` | Organización de un paquete de skills y rol del «scene builder». Sin código. |

## Qué se tomó de cada uno

### `open-3d-skills` — la base del patrón

- **`exploded-view`**: la idea de declarar el despiece en `userData` (`explode`, `stage`, `shell`), separar las piezas en orden (carcasas → placas → módulos), usar rayos X sobre las carcasas y rótulos con línea guía que no tapan el modelo. Nuestro `Despiece` y `Etiquetas` son una implementación propia para topologías de red, con atenuación de equipos fuera de foco y columnas laterales para los rótulos internos.
- **`threejs-scene`**: ajustes de renderer (ACES, sombras, DPR limitado), encuadre por vantages y presupuesto de rendimiento. Se adaptó a una escena de topología, no a un edificio.
- **`site-check`**: qué merece comprobarse (errores de consola, peticiones fallidas, canvas en blanco, desbordamiento, fps, varios anchos, hoja de contacto). Nuestro `site-check.mjs` usa Chrome DevTools Protocol en Node, no Playwright/Python, para no añadir dependencias.
- **`frame-capture`**: la separación entre «pasar rápido para revisar» y «grabar en serio», y la idea de un `--ready`. Nuestro `frame-capture.mjs` captura por etapa y puede componer un MP4 con ffmpeg; no implementa el reloj virtual de `record.py`.

No se usó: los scripts Python (`check.py`, `record.py`, `serve.py`), el instalador `install.sh`, la demo del motor, ni el CDN de jsDelivr de sus demos. three.js va vendorizado.

### `3dviz-pro-max` — el método

- El flujo de diez pasos (intención → razonar los objetos → fundamentar → construir → fijar calidad → primera vista → comportamiento → inspeccionar → refinar → reportar) inspiró el flujo de siete pasos de `SKILL.md`.
- `scene-spec.json` y `validation-report.md` inspiraron la separación entre `theme.json` (contenido) y los informes de verificación.
- Los checklists de «anti-slop» e inspección por frame alimentaron `references/calidad-y-grabacion.md`.

No se usó su catálogo de conocimiento (cientos de fichas), sus scripts de Blender ni sus kits GLB.

### `threejs-skills` — conocimiento de escena

Se leyeron las skills de fundamentos, iluminación, materiales, interacción, rendimiento, animación, geometría y postprocesado. Aportaron criterios como:

- una luz clave con sombra suave, relleno y contraluz, en lugar de muchas luces;
- tone mapping ACES y DPR limitado a 2;
- `PMREMGenerator` para reflejos sin descargar HDR;
- raycasting para selección y `pointer` para el cursor;
- presupuesto de draw calls y triángulos.

Son documentos; no hay código que copiar.

### `Threejs-Awesome-Graphics-Agent-Skills` — acabado

Se revisaron las skills de iluminación global, sombras, exposición y materiales. Aportaron la idea de que el acabado viene de la relación luz/material y no de añadir postprocesado.

**Licencia:** el paquete declara `MIT AND GPL-3.0-only` y separa `source_materials/GPL-3.0.txt`. Para evitar cualquier contaminación, **no se copió código, shader ni texto extenso**; solo se usaron criterios generales, que no son expresables como obra derivada. El instalador `bin/threejs-awesome-graphics-agent-skills.mjs` no se ejecutó.

### `Impertio-Studio/Three.js-Claude-Skill-Package` — organización

Aportó la separación entre skills pequeños y un agente «scene builder», y la idea de documentar el contrato de la escena. No se usó su catálogo de 24 skills ni su estructura de agentes.

## Revisión de seguridad

| Comprobación | Resultado |
|---|---|
| Llamadas de red en el código integrado | Ninguna. three.js vendorizado; el sitio solo habla con `127.0.0.1`. |
| Dependencias npm | Ninguna. Solo módulos nativos de Node y el `WebSocket` global (Node ≥ 22). |
| `eval` / `new Function` sobre contenido remoto | No. |
| Instaladores ejecutados | Ninguno. `install.sh` de open-3d-skills y `bin/*.mjs` de awesome se leyeron, no se ejecutaron. |
| Scripts de terceros con `subprocess` | `open-3d-skills` usa `ffmpeg` y Playwright en local; no se reutilizaron. |
| Ganchos `postinstall` | No hay en los repos revisados; `awesome` tiene `prepack`/`prepublishOnly` de test, no de instalación. |
| Telemetría | Ninguna. |
| Navegador headless | Perfil temporal aislado (`--user-data-dir` en `%TEMP%`), borrado al cerrar. |
| Servidor local | Escucha solo en `127.0.0.1`, responde `Range`, bloquea path traversal, `no-store`. |

## three.js

- Versión: **r169** (`three@0.169.0`), build `three.module.min.js`.
- Licencia MIT; texto en `skills/explicador-3d-preventa/templates/vendor/LICENSE.three.txt`.
- Se eligió r169 por ser una versión estable con `WebGLRenderer`, `PMREMGenerator` y `CanvasTexture` sin cambios de API recientes.

## Marcas

FortiGate y Fortinet son marcas de Fortinet, Inc. El ejemplo es un **estudio ilustrativo** sin logos, sin material oficial y sin especificaciones atribuidas al fabricante. Los valores de las etapas son plausibles y están marcados como ilustrativos en `meta.aviso`.
