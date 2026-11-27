# Narrativa de preventa

Un explainer no es un diagrama animado: es una conversación de cinco actos que el cliente puede seguir sin que se lo expliques. La escena 3D responde «¿qué es?»; las etapas responden «¿por qué me importa?».

## Arco de cinco actos

| Acto | Pregunta del cliente | Recurso visual | Etapa típica |
|---|---|---|---|
| 1. Contexto | ¿Dónde estoy? | Vista de conjunto, zonas, flujos de entrada | «Llegada al perímetro» |
| 2. Anatomía | ¿De qué está hecho? | Despiece del equipo protagonista, piezas rotuladas | «Dentro del equipo» |
| 3. Decisión | ¿Cómo decide? | Política, sesión, NAT, primera coincidencia | «Política y sesión» |
| 4. Control | ¿Qué me protege? | Inspección, motores, bloqueo, DMZ | «Inspección de seguridad» |
| 5. Evidencia | ¿Cómo lo demuestro? | Salida a LAN, registro, analizador | «Salida y registro» |

No todas las arquitecturas usan los cinco: SD-WAN puede ser «sucursal → overlay → política de aplicación → salida a Internet → visibilidad». Mantén el arco, cambia el contenido.

## Reglas de escritura

- **Una idea por etapa.** Si la etapa necesita dos frases para explicarse, son dos etapas.
- **Verbo + objeto.** «La política se evalúa de arriba abajo», no «evaluación de políticas».
- **Concreto.** «La primera coincidencia gana» explica más que «motor de políticas avanzado».
- **Sin superlativos.** «Inspección en una pasada» se ve; «seguridad de clase mundial» no.
- **Cifras con contexto.** Si dices «42 Gbps», di de qué: «con offload en NP7». Si es ilustrativo, dilo en `meta.aviso`.
- **El inspector amplía, no repite.** El `caption` cuenta la acción; el inspector explica el mecanismo; los `puntos` añaden consecuencias.

## Ejemplo de etapa bien contada

```json
{
  "caption": "La política se evalúa de arriba abajo y la primera coincidencia gana.",
  "inspector": {
    "titulo": "La decisión ocurre una vez",
    "texto": "Cada política declara origen, destino, servicio y acción. El firewall aplica la primera que coincide, traduce direcciones si hace falta y guarda la decisión en la sesión.",
    "puntos": [
      "El orden importa: una regla amplia arriba tapa las siguientes.",
      "La sesión recuerda la acción y evita reevaluar cada paquete.",
      "NAT y enrutamiento se resuelven en el mismo paso."
    ]
  }
}
```

Por qué funciona: una idea (la primera coincidencia), un mecanismo (política → NAT → sesión), tres consecuencias que el cliente puede comprobar.

## Cómo elegir el equipo protagonista

- Debe ser el que el cliente compra o el que resuelve el problema del relato.
- Debe tener partes que se puedan separar sin inventar: puertos, ASIC, CPU, fuente, ventilación.
- Debe caber en una etapa de cerca sin que el resto de la topología estorbe. Usa `enfoque: ["fw"]`.
- Si no hay un equipo que se abra, el despiece puede ser de una **zona** o de un **flujo**; en ese caso no uses `despiece` y explica con `enfoque` + `flujos`.

## Errores frecuentes

| Síntoma | Causa | Arreglo |
|---|---|---|
| «No se entiende qué estoy viendo» | La etapa 1 ya está dentro del equipo | Añade una vista de conjunto con zonas y flujos |
| «Hay demasiadas cosas» | 12 equipos y 7 etapas | Reduce a 8 equipos y 5 etapas |
| «El equipo se pierde» | `enfoque` incluye toda la topología | Enfoca solo el equipo y sus vecinos directos |
| «La etiqueta tapa el equipo» | Anclas internas en el centro | Usa las columnas laterales (ya automáticas) y baja el número de rótulos |
| «No sé qué mirar» | Sin flujo activo | Activa el enlace de la etapa y atenúa el resto |

## Guion para grabar (sin narración en el código)

1. Etapa 1, 6–8 s: presenta la arquitectura completa.
2. Etapa 2, 8–10 s: abre el equipo, gira despacio, muestra el interior.
3. Etapa 3, 8 s: vuelve al flujo y sigue la decisión.
4. Etapa 4, 8 s: muestra el control y el bloqueo.
5. Etapa 5, 6 s: cierra con la evidencia y el registro.

La narración se graba aparte. Este skill no genera voz ni audio.
