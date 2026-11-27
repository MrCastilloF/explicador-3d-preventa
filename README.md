# Explicador 3D de preventa

Un skill para agentes de código que convierte una arquitectura de red o ciberseguridad en un **explainer 3D interactivo** listo para una demo de preventa y para grabarse en pantalla. La escena se construye con Three.js y primitivas; los paneles, el inspector y las etapas son HTML y CSS normales. Sin backend, sin narración y sin modelos externos.

![Vista de conjunto del ejemplo FortiGate](docs/preview.png)

Ejemplo incluido: **flujo de un FortiGate en cinco etapas** — llegada al perímetro, despiece del equipo, política y sesión, inspección de seguridad y salida con registro.

## Qué incluye

- `skills/explicador-3d-preventa/SKILL.md` — instrucciones del skill para Claude Code, Codex y DeepSeek.
- Plantillas Three.js reutilizables: escena, vista explosionada por etapas, enlaces con paquetes, etiquetas con línea guía, inspector, etapas y controles.
- `scripts/site-check.mjs` — 36 comprobaciones en navegador real (Chromium/Edge headless) con capturas, hoja de contacto y `report.json`.
- `scripts/frame-capture.mjs` — captura un PNG por etapa, tira de contacto y, opcionalmente, un MP4 con ffmpeg.
- `scripts/scaffold.mjs` — valida un `theme.json` y genera un sitio nuevo en un comando.
- Un tema de ejemplo completo en `examples/fortigate-flow/`.

No incluye: narración por voz, panel de administración, autenticación, backend ni despliegue. Tampoco usa Blender ni GLB.

## Requisitos

- **Node 22 o superior** (el 26 está probado). Sin dependencias npm.
- **Chrome, Edge o Chromium** instalado para `site-check` y `frame-capture` (busca `CHROME_PATH`, rutas típicas o el PATH).
- **ffmpeg** opcional, solo para `--video`.
- Un navegador moderno para ver la demo. El sitio se sirve en local porque usa módulos ES.

## Instalación

Clona el repositorio y elige el harness:

```bash
git clone https://github.com/MrCastilloF/explicador-3d-preventa.git
cd explicador-3d-preventa
node install.mjs --claude --codex --deepseek
```

`install.mjs` copia `skills/explicador-3d-preventa` a las carpetas de skills que correspondan y no toca nada más. Después, abre una sesión nueva del agente.

| Harness | Carpeta | Comando |
|---|---|---|
| Claude Code | `~/.claude/skills/` | `node install.mjs --claude` |
| Codex | `~/.codex/skills/` | `node install.mjs --codex` |
| DeepSeek Harness | `~/.dsh/skills/` | `node install.mjs --deepseek` |
| Cursor / Agents | `~/.cursor/skills/`, `~/.agents/skills/` | `node install.mjs --cursor --agents` |
| Cualquier otra | la que indiques | `node install.mjs --dir ./mis-skills` |

Instalación manual (Windows PowerShell):

```powershell
Copy-Item -Recurse skills\explicador-3d-preventa "$env:USERPROFILE\.claude\skills\"
```

macOS y Linux:

```bash
cp -R skills/explicador-3d-preventa ~/.claude/skills/
```

### Como plugin de Claude Code

El repositorio incluye `.claude-plugin/marketplace.json` y la carpeta `skills/`, así que también funciona como marketplace:

```text
/plugin marketplace add MrCastilloF/explicador-3d-preventa
/plugin install explicador-3d-preventa@explicador-3d-preventa
```

La instalación con `install.mjs` es la vía que no depende de que el repositorio esté publicado.

Guía específica para DeepSeek Harness: [docs/guia-dsh.md](docs/guia-dsh.md).

## Pruébalo en dos minutos

```bash
cd skills/explicador-3d-preventa
node scripts/serve.mjs examples/fortigate-flow --abrir
```

Se abre en `http://127.0.0.1:8000/`. Arrastra para orbitar, usa la rueda para acercar y haz clic en un equipo para ver su ficha. Recorre las etapas con las tarjetas inferiores o con las flechas del teclado.

Comprobación automática:

```bash
node scripts/site-check.mjs examples/fortigate-flow --out ../../_verificacion --verbose
node scripts/frame-capture.mjs examples/fortigate-flow --out ../../_capturas --tira
```

La primera deja `report.json`, diez capturas y `hoja-contacto.png`; la segunda deja un PNG por etapa y `tira.png`. Ambas terminan en **OK** en esta máquina: 36/36 comprobaciones, 16,8 ms por frame y 59 fps.

Evidencia de la última ejecución: [hoja de contacto](docs/verificacion/hoja-contacto.png) · [tira de frames](docs/verificacion/tira.png).

## Crea el explainer de un cliente

```bash
cd skills/explicador-3d-preventa
node scripts/validate-theme.mjs mi-tema.json
node scripts/scaffold.mjs --tema mi-tema.json --out ../../demo-cliente
node scripts/serve.mjs ../../demo-cliente
```

El único archivo que cambia entre clientes es `theme.json`:

1. Elige el equipo protagonista que se despieza.
2. Coloca 6–12 equipos y 4–6 etapas.
3. Escribe el `caption` y el inspector de cada etapa.
4. Ejecuta `site-check` y `frame-capture`.
5. Entrega con `?grabar=1` para la grabación.

El contrato completo, con todas las claves y ejemplos, está en [references/contrato-tema.md](skills/explicador-3d-preventa/references/contrato-tema.md). El flujo narrativo está en [references/narrativa-preventa.md](skills/explicador-3d-preventa/references/narrativa-preventa.md).

## Estructura

```text
explicador-3d-preventa/
├─ README.md
├─ LICENSE · NOTICE.md
├─ install.mjs
├─ .claude-plugin/marketplace.json
├─ .codex-plugin/plugin.json
├─ docs/
│  ├─ procedencia.md                         # revisión de los repos de origen
│  └─ preview.png
└─ skills/explicador-3d-preventa/
   ├─ SKILL.md                               # instrucciones del skill
   ├─ agents/openai.yaml
   ├─ templates/                             # index.html, styles.css, src/, three vendorizado
   ├─ scripts/                               # scaffold, validate, serve, site-check, frame-capture
   ├─ references/                            # contrato, dispositivos, narrativa, calidad
   └─ examples/fortigate-flow/               # tema y sitio funcional
```

## Procedencia

El código de este repositorio es original. Se revisaron cinco repositorios de la comunidad para reutilizar **patrones**, no código; el detalle está en [docs/procedencia.md](docs/procedencia.md).

| Fuente | Commit revisado | Licencia | Qué se tomó |
|---|---|---|---|
| [Moh4696/open-3d-skills](https://github.com/Moh4696/open-3d-skills) | `53beb89` | MIT | Patrón de vista explosionada por etapas, rayos X, rótulos con línea guía, criterios de `site-check` y captura de frames. |
| [viettranx/3dviz-pro-max](https://github.com/viettranx/3dviz-pro-max) | `d077e0e` | MIT | Flujo de trabajo en diez pasos, especificación de escena y checklist de validación. |
| [CloudAI-X/threejs-skills](https://github.com/CloudAI-X/threejs-skills) | `0e18186` | MIT | Buenas prácticas de escena, luces, interacción y rendimiento. |
| [scottstts/Threejs-Awesome-Graphics-Agent-Skills](https://github.com/scottstts/Threejs-Awesome-Graphics-Agent-Skills) | `3bd9528` | MIT + GPL-3.0 | Criterios de iluminación y materiales. **No se copió código GPL.** |
| [Impertio-Studio/Three.js-Claude-Skill-Package](https://github.com/Impertio-Studio/Three.js-Claude-Skill-Package) | `6c190f0` | MIT | Organización de skills y rol de «scene builder». |
| [three.js](https://threejs.org) r169 | — | MIT | Runtime vendorizado en `templates/vendor/`. |

Proyecto de origen y referencia: **https://github.com/MrCastilloF**

## Seguridad y dependencias

- **Cero dependencias npm.** Los scripts usan solo módulos nativos de Node (`node:http`, `node:fs`, `node:child_process`) y el `WebSocket` global de Node 22+.
- **Cero red externa.** three.js está vendorizado; el sitio no hace ninguna petición fuera de `127.0.0.1`. Puedes abrirlo sin conexión.
- **Navegador aislado.** `site-check` y `frame-capture` lanzan Chrome/Edge headless con un `user-data-dir` temporal y lo borran al terminar.
- **Sin telemetría, sin evaluación de contenido remoto.** ffmpeg se invoca en local solo si pides `--video`.
- **Licencias.** Todo el código nuevo es MIT. El repositorio de `scottstts` mezcla MIT y GPL-3.0 en materiales de origen; de allí solo se leyeron criterios, no se copió código.

## Licencia

MIT. Ver [LICENSE](LICENSE) y [NOTICE.md](NOTICE.md).

Hecho por [MrCastilloF](https://github.com/MrCastilloF).
