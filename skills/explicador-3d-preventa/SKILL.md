---
name: explicador-3d-preventa
description: Crea explainers 3D interactivos de arquitectura de redes, ciberseguridad e IT para preventa (FortiGate, SD-WAN, SASE, ZTNA, segmentación, DMZ, LAN/WAN). Genera una escena Three.js con primitivas, vista explosionada por etapas, paneles HTML en español, inspector de equipos, comprobación en navegador real y captura de frames. Úsalo cuando pidan una demo visual de arquitectura, un explainer interactivo, una vista explosionada de un equipo de red, material para grabar en pantalla o una explicación que "se entienda viéndola".
---

# Explicador 3D de preventa

Convierte un tema de arquitectura en una página web de una sola escena: un equipo protagonista, enlaces con tráfico, etapas narradas visualmente y paneles HTML. El resultado se sirve en local, se ve a 60 fps, se comprueba en un navegador real y se graba en pantalla. **No hay backend, no hay narración y no hay modelos externos**: la escena se construye con código y primitivas de Three.js.

## Cuándo usarlo

- «Hazme una demo visual de cómo funciona un FortiGate / SD-WAN / SASE / ZTNA».
- «Necesito explicar la segmentación, la DMZ o el flujo de una conexión en una preventa».
- «Quiero una vista explosionada del equipo y paneles para contar la historia».
- «Prepara algo para grabar y narrar después».

No lo uses para un dashboard operativo, un visor de datos reales ni una maqueta con modelos GLB (salvo que el usuario lo pida y acepte la dependencia).

## Flujo obligatorio

1. **Brief (5 decisiones, no más).** Audiencia, mensaje único, 4–6 etapas, equipo protagonista que se despieza y límites (marcas, cifras, idioma). Si falta algo, propón y sigue; no bloquees la tarea.
2. **Escribe `theme.json`.** Es el único contenido variable. Contrato en [references/contrato-tema.md](references/contrato-tema.md). Usa [examples/fortigate-flow/theme.json](examples/fortigate-flow/theme.json) como plantilla.
3. **Genera el sitio.** `node scripts/scaffold.mjs --tema mi-tema.json --out ../../demo-cliente`. El scaffold valida el tema y copia plantillas, `src/` y `three` vendorizado.
4. **Ajusta contenido y cámara.** Cambia textos en español, `enfoque`, `despiece`, `xray`, `flujos` y, si hace falta, `camara`. No toques el motor para cambiar el tema.
5. **Comprueba en navegador real.** `node scripts/site-check.mjs ../../demo-cliente --out ../../_verificacion --verbose`. Exige 36/36, sin errores de consola, sin desbordamiento y ≥55 fps.
6. **Mira los frames.** `node scripts/frame-capture.mjs ../../demo-cliente --out ../../_capturas --tira`. Abre `tira.png` y corrige encuadre, etiquetas y contraste antes de dar nada por bueno.
7. **Entrega para grabar.** Deja el comando exacto de `serve.mjs`, explica `?grabar=1` y entrega capturas. La narración se graba aparte.

## Contrato mínimo del tema

```json
{
  "meta": { "titulo": "Flujo FortiGate", "categoria": "Seguridad perimetral", "subtitulo": "…", "aviso": "Estudio ilustrativo" },
  "dispositivos": [
    { "id": "fw", "tipo": "firewall", "nombre": "FortiGate", "x": 0, "z": 0, "despiece": true,
      "ficha": { "Interfaces": "8×GE · 2×SFP+", "Modo": "NAT + IPS" } }
  ],
  "enlaces": [{ "id": "wan", "de": "internet", "a": "fw", "color": "#df6335" }],
  "etapas": [
    { "id": "entrada", "icono": "entrada", "titulo": "Llegada al perímetro",
      "caption": "El paquete entra por la WAN…", "enfoque": ["internet", "fw"],
      "flujos": ["wan"], "despiece": 0, "xray": false, "duracion": 9,
      "inspector": { "titulo": "Una conexión, una sesión", "texto": "…", "puntos": ["…"] },
      "metricas": { "principal": { "valor": "1,2", "unidad": "M sesiones", "etiqueta": "…" }, "detalle": [{ "etiqueta": "Latencia", "valor": "0,28 ms" }] } }
  ]
}
```

Reglas del contrato:

- `dispositivos[].tipo` sale del kit (ver [references/dispositivos.md](references/dispositivos.md)).
- `enlaces[].de/a` deben existir; `etapas[].enfoque/flujos` deben apuntar a ids existentes.
- `despiece` va de 0 a 1. Solo los equipos con `"despiece": true` se abren.
- Un tema de preventa tiene **4–6 etapas** y **6–12 equipos**. Más es una presentación, no un explainer.
- `etapas[].enfoque` atenúa el resto de equipos y encuadra el foco. Es el recurso más importante para que se entienda.
- Cada etapa necesita `caption` (barra de la escena) e `inspector` (panel derecho). Sin texto no hay explicación.

## Comandos

Desde la raíz de este skill:

```bash
node scripts/scaffold.mjs --tema examples/fortigate-flow/theme.json --out ../../demo
node scripts/serve.mjs ../../demo --abrir
node scripts/site-check.mjs ../../demo --out ../../_verificacion --widths 1440,768,390 --verbose
node scripts/frame-capture.mjs ../../demo --out ../../_capturas --tira
node scripts/frame-capture.mjs ../../demo --out ../../_video --video clip.mp4 --segundos 20
```

`site-check` y `frame-capture` arrancan su propio servidor si reciben una carpeta. También aceptan una URL ya servida. `--sin-gpu` fuerza SwiftShader para depurar.

## Reglas de contenido

1. **Español** en interfaz, textos y documentación.
2. **No inventes cifras ni modelos.** Si no hay dato, escribe «ilustrativo» en `meta.aviso` y usa valores plausibles sin atribuirlos a un producto real.
3. **Sin logos de fabricante.** Nombrar el producto es correcto; copiar su logo, no. Añade siempre `meta.aviso`.
4. **Una idea por etapa.** La etapa 1 da contexto; la 2 abre el equipo; la 3 explica la decisión; la 4 el control; la 5 la evidencia. Adapta, no rellenes.
5. **El flujo tiene dirección.** `enlaces` se animan de `de` a `a`. No pongas partículas en ambos sentidos sin una razón.
6. **Nada de backend, autenticación, base de datos ni despliegue.** El sitio es estático.

## Criterios de aceptación

- `site-check` termina en **OK** (36/36) en 1440, 768 y 390 px.
- Sin excepciones, sin `console.error`, sin peticiones fallidas y canvas no vacío.
- 55–60 fps en una laptop; < 400 draw calls; < 300 k triángulos.
- Etiquetas sin solaparse; el equipo protagonista no queda cortado por la barra de caption.
- En móvil no hay scroll horizontal y la escena se reencuadra.
- `frame-capture --tira` produce una tira legible con las 5 etapas.
- `?grabar=1` oculta pistas y pie; el recorrido queda en pausa.

## Estructura

```
explicador-3d-preventa/
├─ SKILL.md
├─ templates/          # index.html, styles.css, src/, three vendorizado
├─ scripts/            # scaffold, serve, site-check, frame-capture, lib/
├─ references/         # contrato, dispositivos, narrativa, calidad
└─ examples/fortigate-flow/
```

## Extender el kit

Añade el constructor en `templates/src/kit.js` (`CONSTRUCTORES` y `NOMBRES_TIPO`) y documenta su silueta y anclas en [references/dispositivos.md](references/dispositivos.md). Si el equipo se despieza, marca cada pieza móvil:

```js
pieza.userData.explode = [x, y, z];   // destino a despiece completo
pieza.userData.stage = 0 | 1 | 2;     // orden de salida
pieza.userData.shell = true;          // carcasa: admite "Ver por dentro"
```

## Referencias

- [Contrato del tema](references/contrato-tema.md)
- [Kit de dispositivos](references/dispositivos.md)
- [Narrativa de preventa](references/narrativa-preventa.md)
- [Calidad y grabación](references/calidad-y-grabacion.md)
- [Ejemplo FortiGate](examples/fortigate-flow/README.md)

## Origen y créditos

Patrón de explainer interactivo inspirado en la comunidad: `Moh4696/open-3d-skills` (exploded-view, site-check, frame-capture), `viettranx/3dviz-pro-max` (flujo de diez pasos), `CloudAI-X/threejs-skills` (escena, interacción, rendimiento), `scottstts/Threejs-Awesome-Graphics-Agent-Skills` (iluminación y materiales) e `Impertio-Studio/Three.js-Claude-Skill-Package` (organización y scene builder). El código de este repositorio es original; los detalles de qué se reutilizó y qué no están en el README y en `docs/procedencia.md`. Proyecto de referencia: https://github.com/MrCastilloF
