# Pendientes de revisar (avisos de la sesión de desarrollo)

> Cuando la sesión de desarrollo sube algo que toca pantallas, avisa a la sesión «Diseño (barrido y auditor)» y se
> anota aquí. Se revisa el miércoles (o antes si Carlos lo pide). Al revisarlo, se pasa a
> `audits/PENDIENTES-historial.md` con la fecha. Aquí queda solo lo abierto (limpiada el 31 dic con Carlos).

| Fecha aviso | Commit | Pantallas | Qué falta |
|---|---|---|---|
| 22 dic | `c40065d` | **Diseño · orden de producción**: bloque «En el taller» y su recorrido. | Verlo con una orden en armado (ya hay: OP-005). Ver si conviene el mismo encabezado con datos que la orden de Producción (31 dic). |
| 27 dic | `ebbf98f`→`4a2c3c9` | **Solicitudes de dinero**: pedir (empleado), «Por aprobar» y «Por entregar» (Pagos → Préstamos). | Verlo con una solicitud real hecha desde la app (las tarjetas ya se vieron con datos de ejemplo el 27 dic). |
| 25–27 dic | `9e2b0d3`→`ff8b8cb` | **Ponchar**: con la cámara dentro de la pantalla, sin conexión (no se pierde) y la rechazada por WhatsApp; también `/ponchar` dentro de la app. | Verlo en un Android de verdad con el enlace de un empleado (Sebastián o Dimas). |
| 30 dic | `1184532` `4c95a36` | **Registro de personal**: bandeja «Nuevos registros» de Personal y el paso de la firma. | Verlo cuando llegue el primer registro (el resto se recorrió en el celular el 30 dic). |

## Para la sesión de módulos (31 dic, visto con Carlos)
- **Devolver a Recibida deja al armador guardado.** OP-004 pasó a armado (22 dic 03:34 UTC, con Cristopher Caicedo) y un
  minuto después volvió a Recibida; la fila de `production_order_assemblers` quedó. Diseño ya no lo muestra en Recibida
  y la ventana «¿Quién la arma?» empieza vacía ahí, pero el dato sigue: al devolver a Recibida (`returnAction`) habría
  que borrar los armadores de la orden.

