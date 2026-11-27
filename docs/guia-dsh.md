# Guía de uso en DeepSeek Harness

Esta guía cubre la instalación ya hecha en este equipo y el flujo completo para pedir, ejecutar, verificar y grabar un explainer con el skill `explicador-3d-preventa` desde DeepSeek Harness.

## Estado de la instalación

| Dato | Valor |
|---|---|
| Skill instalado | `C:\Users\ecastillo\.dsh\skills\explicador-3d-preventa` |
| Origen | `C:\Users\ecastillo\Downloads\harness\Skills_3D\explicador-3d-preventa` |
| Descubrimiento | Automático: DSH lee `~/.dsh/skills/<nombre>/SKILL.md` |
| Verificación | `site-check` **36/36**, 16,9 ms/frame, 59,2 fps |
| Demo en marcha | `http://127.0.0.1:8000/` |

No se modificó el perfil ni `cordis.patch.yml`: `~/.dsh/skills` es una raíz de skills por defecto del harness. El catálogo de esta sesión ya incluye `explicador-3d-preventa`.

## Paso a paso

### 1. Abre una sesión de DSH

En el Web GUI (`http://127.0.0.1:3080`) abre una sesión nueva o recarga la actual. El catálogo se carga al iniciar la sesión; si acabas de instalar y no aparece, cierra y abre una sesión nueva.

### 2. Invoca el skill

En el mensaje escribe:

```text
/explicador-3d-preventa
```

o, en lenguaje natural:

```text
Usa el skill explicador-3d-preventa para crear una demo 3D de…
```

Si tu interfaz no interpreta `/nombre` como comando, usa la segunda forma. El agente cargará `SKILL.md` y sus referencias.

### 3. Entrega el brief en cinco líneas

No hace falta escribir un documento. Copia esta plantilla y cámbiala:

```text
Usa el skill explicador-3d-preventa.

Tema: SD-WAN para una empresa con 12 sedes.
Audiencia: gerente de infraestructura, contexto de preventa.
Mensaje: el tráfico elige la mejor ruta sin perder control ni visibilidad.
Etapas: 1) sucursal, 2) overlay, 3) política por aplicación, 4) salida a Internet, 5) visibilidad.
Equipo protagonista: el borde SD-WAN, que se abra en la etapa 2.
Límites: español, sin logos, sin cifras inventadas, sin narración.
Entrega: demo local verificada, capturas y comando para grabar.
```

Si falta algún dato, el skill propone y continúa; no se bloquea esperando un brief perfecto.

### 4. Deja trabajar al agente

El flujo que debe seguir es:

1. Escribir `theme.json` con 4–6 etapas, 6–12 equipos y un protagonista con `"despiece": true`.
2. Validar el tema con `validate-theme.mjs`.
3. Generar el sitio con `scaffold.mjs` en una carpeta nueva.
4. Ejecutar `site-check` y `frame-capture`.
5. Mirar la tira de frames y corregir encuadre, etiquetas o contraste.
6. Entregar el comando de servido y las capturas.

Puedes pedirle cambios concretos: «enfoca solo el firewall en la etapa 2», «baja el número de equipos», «cambia el texto del inspector», «haz que la etapa 3 dure 12 s».

### 5. Ejecuta la demo

El skill ya está instalado. Desde PowerShell:

```powershell
cd $env:USERPROFILE\.dsh\skills\explicador-3d-preventa
node scripts/serve.mjs examples/fortigate-flow --abrir
```

Se abre en `http://127.0.0.1:8000/`. Si el puerto está ocupado, el servidor prueba el siguiente y lo indica en consola.

Controles:

- Arrastrar: orbitar. Rueda: acercar. Clic: seleccionar equipo.
- `Vista explosionada`: abre la tapa y separa módulos.
- `Ver por dentro`: carcasa translúcida.
- Tarjetas inferiores o flechas: cambiar de etapa.
- Espacio: reproducir/pausar. `R`: reiniciar vista. `L`: etiquetas. `X`: rayos X.

Para grabar sin pistas:

```text
http://127.0.0.1:8000/?grabar=1
```

### 6. Verifica antes de presentar

```powershell
cd $env:USERPROFILE\.dsh\skills\explicador-3d-preventa
node scripts/site-check.mjs examples/fortigate-flow --out $env:TEMP\explicador-check --verbose
node scripts/frame-capture.mjs examples/fortigate-flow --out $env:TEMP\explicador-frames --tira
```

Espera **36/36**, sin errores de consola, sin desbordamiento en 1440/768/390 px y ≥55 fps. Abre `hoja-contacto.png` y `tira.png`; los números no detectan una etiqueta encima del equipo.

### 7. Crea el tema de un cliente

```powershell
cd $env:USERPROFILE\.dsh\skills\explicador-3d-preventa
node scripts/validate-theme.mjs C:\ruta\mi-tema.json
node scripts/scaffold.mjs --tema C:\ruta\mi-tema.json --out C:\Users\ecastillo\Desktop\demo-cliente
node scripts/serve.mjs C:\Users\ecastillo\Desktop\demo-cliente --abrir
```

El contrato completo está en `references/contrato-tema.md`. Para empezar, copia `examples/fortigate-flow/theme.json` y cambia ids, textos y posiciones.

### 8. Graba y narra después

- 1600×900 o 1920×1080, 60 fps, navegador al 100 %, cursor oculto.
- Usa `?grabar=1` y espera a que desaparezca el cargador.
- Graba con OBS (H.264, CQP 16–20, sin audio).
- La narración se graba aparte y se monta después. El skill no genera voz.
- `frame-capture --video` existe para revisar el recorrido, pero es tiempo real: puede dar menos de 60 fps y lo advierte. Para la toma final usa OBS.

## Recomendaciones

1. **Una idea por etapa.** 4–6 etapas; si necesitas dos frases, son dos etapas.
2. **Un solo protagonista.** Un equipo con despiece, no cinco. El resto es contexto atenuado.
3. **Usa `enfoque` en todas las etapas.** Es lo que separa una demo de un diagrama.
4. **No inventes cifras ni modelos.** Marca el montaje como ilustrativo y evita logos de fabricante.
5. **Cuida el encuadre.** El equipo no debe quedar bajo la barra de caption; `frame-capture` lo revela.
6. **Verifica antes de grabar.** Un fallo de consola o un canvas en blanco arruina la toma.
7. **Guarda cada cliente en su carpeta.** No reutilices el `theme.json` de otro cliente.
8. **Mantén el skill actualizado.** `git pull` + `node install.mjs --deepseek --forzar`.
9. **Trabaja sin conexión.** three.js está vendorizado; el sitio no depende de CDN.
10. **No grabes la pestaña oculta.** El navegador throttlea `requestAnimationFrame`; deja la pestaña visible.

## Actualizar y desinstalar

```powershell
cd C:\Users\ecastillo\Downloads\harness\Skills_3D\explicador-3d-preventa
git pull
node install.mjs --deepseek --forzar
```

Desinstalar:

```powershell
cd C:\Users\ecastillo\Downloads\harness\Skills_3D\explicador-3d-preventa
node install.mjs --deepseek --uninstall
```

## Problemas frecuentes

| Síntoma | Causa probable | Solución |
|---|---|---|
| El skill no aparece en el catálogo | Sesión iniciada antes de instalar | Abre una sesión nueva de DSH |
| `node: command not found` | Node fuera del PATH | Instala Node 22+ y reabre la terminal |
| `site-check` no encuentra navegador | Chrome/Edge no está en la ruta esperada | Define `CHROME_PATH` con la ruta del ejecutable |
| El puerto 8000 está ocupado | Otro servidor local | El script prueba el siguiente; lee la URL que imprime |
| La copia instalada está vieja | No se reinstaló tras `git pull` | `node install.mjs --deepseek --forzar` |
| El canvas sale vacío | WebGL deshabilitado o pestaña oculta | Prueba en Chrome/Edge visible; `site-check --verbose` |
| El vídeo va a menos fps | `frame-capture` en tiempo real | Graba con OBS; usa `--tira` para revisar |

## Recursos del skill

- `SKILL.md` — instrucciones que carga el agente.
- `references/contrato-tema.md` — todas las claves de `theme.json`.
- `references/dispositivos.md` — kit y cómo añadir equipos.
- `references/narrativa-preventa.md` — arco de cinco actos y copy.
- `references/calidad-y-grabacion.md` — checklist y grabación.
- `examples/fortigate-flow/` — ejemplo funcional.
