# Calidad y grabación

## 1. Antes de mirar una captura

Ejecuta siempre las dos comprobaciones. No entregues un explainer que no haya pasado por ambas.

```bash
node scripts/site-check.mjs ../../demo --out ../../_verificacion --verbose
node scripts/frame-capture.mjs ../../demo --out ../../_capturas --tira
```

`site-check` mide; `frame-capture` te deja mirar. Ninguna sustituye a la otra.

## 2. Qué debe decir `site-check`

- **36/36 chequeos duros OK.** Si falla uno, no se entrega.
- `cero excepciones`, `cero console.error`, `cero peticiones fallidas`, `cero HTTP >= 400`.
- `canvas no vacío`: `noVacio=true` con varianza razonable.
- Etapas: todas alcanzables, con texto en el inspector.
- Interacción real: clic en canvas selecciona un equipo; el inspector reacciona.
- Controles: xray alterna, despiece llega a 1, reproducir arranca.
- 1440, 768 y 390 px sin desbordamiento horizontal y con canvas de tamaño > 0.
- `16–17 ms/frame` en una laptop con GPU. Si el renderer dice `SwiftShader`, los ms no son representativos: vuelve a ejecutar con GPU o usa `--sin-gpu` solo para depurar.
- `ready_s` por debajo de 3 s. Si sube, revisa el tamaño de la escena y el primer render.

Abre `hoja-contacto.png` y mira cada captura. Los números no ven una etiqueta encima de un equipo ni un encuadre que corta el hero.

## 3. Qué mirar en la tira de frames

- **Encuadre**: el equipo protagonista completo, sin la barra de caption encima de la parte importante.
- **Etiquetas**: sin solapes; las internas en columnas laterales; ninguna sobre el equipo.
- **Contraste**: el equipo se separa del suelo; el acento naranja se usa para el flujo activo, no para todo.
- **Profundidad**: contactos y sombras; nada flota.
- **Flujos**: dirección correcta, partículas visibles, enlaces inactivos discretos.
- **Ghosting**: los equipos fuera de foco se leen como contexto, no como error.
- **Móvil**: la escena se reencuadra, no hay scroll horizontal, los controles se apilan.

## 4. Grabar en pantalla

Requisitos:

- 1600×900 o 1920×1080, 60 fps, navegador a zoom 100 %, cursor oculto.
- Servir con `node scripts/serve.mjs ../../demo --abrir`.
- Abrir con `?grabar=1`: oculta pistas y pie, deja el recorrido en pausa.
- Esperar a que desaparezca el cargador y a que el primer frame esté estable.
- Grabar con OBS (o equivalente): H.264, 60 fps, CQP 16–20, sin audio.
- Empezar con «Iniciar recorrido» si quieres el avance automático; o pulsa las etapas a mano para controlar el ritmo.
- La narración se graba aparte y se monta después. Este skill no produce audio.

## 5. Rendimiento

Presupuesto para una laptop:

| Métrica | Objetivo | Dónde se ve |
|---|---|---|
| ms/frame | ≤ 17 | `site-check` |
| Draw calls | < 400 | `estado().llamadas` |
| Triángulos | < 300 k | `estado().triangulos` |
| Equipos | 6–12 | `theme.json` |
| Etapas | 4–6 | `theme.json` |

Si se pasa:

1. Baja el número de equipos o de etiquetas.
2. Reduce `particulas` en los enlaces.
3. Sube `grosor` antes que el número de segmentos.
4. No añadas postprocesado: la escena está pensada sin composer.
5. En móvil, oculta etiquetas (ya se hace) y reduce la sombra si hace falta.

## 6. Accesibilidad

- Respeta `prefers-reduced-motion`: el recorrido no arranca solo y la cámara no vuela.
- Foco visible en todos los botones.
- Etapas como botones con `aria-current="step"`.
- El canvas tiene `role="img"` y una descripción.
- Los cambios del inspector se anuncian con `aria-live="polite"`.
- No uses solo color para indicar el flujo activo: hay partículas en movimiento.

## 7. Entrega

Incluye siempre:

- La carpeta del sitio generada (o el comando exacto para generarla).
- El `theme.json` fuente.
- `report.json` y `hoja-contacto.png` de la verificación.
- `tira.png` de los frames.
- Una nota de qué es ilustrativo y qué viene de una fuente real.
