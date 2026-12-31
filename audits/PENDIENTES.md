# Pendientes de revisar (avisos de la sesión de desarrollo)

> Cuando la sesión de desarrollo sube algo que toca pantallas, avisa a la sesión «Diseño (barrido y auditor)» y se
> anota aquí. Se revisa el miércoles (o antes si Carlos lo pide). Al revisarlo, se pasa a
> `audits/PENDIENTES-historial.md` con la fecha. Aquí queda solo lo abierto (limpiada el 31 dic con Carlos).

| Fecha aviso | Commit | Pantallas | Qué falta |
|---|---|---|---|
| 22 dic | `c40065d` | **Diseño · orden de producción**: bloque «En el taller» y su recorrido. | Verlo con una orden en armado o pintura (todavía no hay ninguna). |
| 27 dic | `ebbf98f`→`4a2c3c9` | **Solicitudes de dinero**: pedir (empleado), «Por aprobar» y «Por entregar» (Pagos → Préstamos). | Verlo con una solicitud real hecha desde la app (las tarjetas ya se vieron con datos de ejemplo el 27 dic). |
| 25–27 dic | `9e2b0d3`→`ff8b8cb` | **Ponchar**: con la cámara dentro de la pantalla, sin conexión (no se pierde) y la rechazada por WhatsApp; también `/ponchar` dentro de la app. | Verlo en un Android de verdad con el enlace de un empleado (Sebastián o Dimas). |
| 30 dic | `1184532` `4c95a36` | **Registro de personal**: bandeja «Nuevos registros» de Personal y el paso de la firma. | Verlo cuando llegue el primer registro (el resto se recorrió en el celular el 30 dic). |

## Arreglos de diseño esperando el visto bueno de Carlos
- **Pagos → Quincena:** el selector del período queda apretado (la flecha encima de «Quincena») y, en filas con
  «Vacaciones», la columna de salario se corta en el borde (`planilla/registro-view.tsx`; `audits/2026-12-23.md` n.º 4).
  El botón de la quincena anterior (flecha izquierda) no tiene nombre para lectores de pantalla.

## Esperando a la sesión de módulos
### Fotos de las personas en Producción (22 dic)
En Producción ya salen las caras (PersonAvatar) de quien tiene la orden. Los armadores traen foto; la diseñadora y quien
recibe (pintor, embalaje) solo traen el nombre y salen con su inicial. Hace falta el dato:
- `ReceptionOrder`: la foto de la diseñadora (su ficha en Personal, `employee-photos`), p. ej. `designerPhotoPath`.
- `ProductionAuthorization`: quien recibe como persona (`kind`, `id`, `photoPath`) además de `receivedByName`.
Con eso, en `shop-section.tsx` `orderPeople()` y `PeopleLine` ponen la foto sin más cambios.
