# Ejemplo: flujo FortiGate

Un explainer de cinco etapas sobre el camino de una conexión a través de un firewall de perímetro. Es el tema de referencia del skill y la prueba viva de que el contrato `theme.json` alcanza para producir una demo completa.

## Ejecutarlo

Desde la raíz del skill (`skills/explicador-3d-preventa`):

```bash
node scripts/serve.mjs examples/fortigate-flow --abrir
```

Abre `http://127.0.0.1:8000/`. En la escena:

- **Arrastra** para orbitar y **rueda** para acercar.
- **Clic** en un equipo para ver su ficha en el inspector.
- **Vista explosionada** (0–100 %) abre la tapa y separa los módulos del FortiGate.
- **Ver por dentro** hace translúcida la carcasa.
- **Iniciar recorrido** avanza las etapas; las flechas y el espacio también funcionan.
- `?grabar=1` deja la interfaz lista para grabar.

## Qué cuenta cada etapa

| # | Etapa | Qué se ve | Idea de preventa |
|---|---|---|---|
| 1 | Llegada al perímetro | Internet, router y firewall; enlaces WAN activos | El tráfico se convierte en sesión antes de decidir |
| 2 | Dentro del equipo | Tapa abierta, PCB, NP7, CPU, fuente, ventilación | El rendimiento no es magia: offload en hardware |
| 3 | Política y sesión | Bus interno encendido, flujo hacia la LAN | La primera coincidencia decide y la sesión lo recuerda |
| 4 | Inspección de seguridad | FW y DMZ sólidos; el resto atenuado | Los motores de seguridad van en la misma pasada |
| 5 | Salida y registro | Switch, servidores y analizador | Sin registro no hay auditoría ni evidencia |

## Archivos

| Archivo | Qué es |
|---|---|
| `theme.json` | El contenido completo: equipos, enlaces, zonas, etapas, textos y métricas. |
| `index.html` | Shell generado por `scaffold`. No se edita a mano. |
| `styles.css` | Tema visual. Se puede retematizar con variables CSS. |
| `src/` | Motor: escena, kit, despiece, etiquetas, flujos, interfaz. |
| `vendor/` | three.js r169 y su licencia. |

## Regenerarlo

Si cambias las plantillas del skill, vuelve a generar el ejemplo:

```bash
node scripts/scaffold.mjs --tema examples/fortigate-flow/theme.json --out examples/fortigate-flow --forzar
```

Si cambias solo `theme.json`, basta con volver a generar y recargar; el servidor no cachea.

## Verificarlo

```bash
node scripts/site-check.mjs examples/fortigate-flow --out ../../_verificacion --verbose
node scripts/frame-capture.mjs examples/fortigate-flow --out ../../_capturas --tira
```

Resultado esperado en una laptop con GPU: 36/36, ~16,8 ms por frame, 59 fps, sin errores de consola.

## Adaptarlo a un cliente

1. Copia `theme.json` a `mi-cliente.json`.
2. Cambia `meta.titulo`, `meta.categoria`, `meta.subtitulo` y `aviso`.
3. Sustituye los equipos y sus `ficha` por los del cliente (sin inventar modelos ni cifras).
4. Reescribe las cinco etapas con el mensaje del cliente.
5. Ejecuta `node scripts/scaffold.mjs --tema mi-cliente.json --out ../../demo-cliente`.
6. Verifica y graba.

## Límites

- Las cifras (42 Gbps, 1,2 M de sesiones, 18.400 firmas) son **ilustrativas**. No son una hoja de datos de Fortinet.
- No hay logos ni capturas oficiales.
- El equipo es una estilización con primitivas, no un modelo CAD.
- La narración no está incluida; el ejemplo está pensado para grabarse y narrarse después.
