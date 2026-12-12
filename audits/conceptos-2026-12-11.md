# Lo que hoy no cumple «Cada concepto, una pieza» — 11 dic 2026

Salió de las pruebas nuevas de `src/ui-consistency.test.ts` (buscan en todo el código). Nada de esto se ha arreglado:
va por tandas, con el visto bueno de Carlos. Los casos válidos (PDF, hojas impresas, calendarios, una opción de menú)
quedaron marcados `ui-allow` con su motivo.

## 1. Fecha límite sin la pieza de días (4)
- Orden de producción → «Entregas al taller»: «Prometida para el 11-Dic-26» en texto — `diseno/orden/[id]/deliveries-block.tsx:41`
- Almacén → Herramientas: devolución con su propia versión («28-Oct-26 · 3 días tarde») — `almacen/herramientas/common.tsx:64`
- Ventas → Seguimiento: «Seguir 16-Nov-26» con su propio ícono — `cotizacion/seguimiento/pipeline-view.tsx:449`
- Taller → ficha del trabajo: arma la cuenta de días aparte en vez de usar `DueLabel` — `taller/work-order-detail.tsx:198`

## 2. «Atrasado» dicho de otra forma (10 textos)
«Entrega vencida» (Compras), «Vencidos» / «Vencido» (Inspecciones → Programación), «Vencida» / «Vencidas» y
«n días tarde» (Herramientas), «herramientas vencidas» (Settings → Notificaciones). `lib/i18n.ts:2519, 3336, 3339, 3378,
3421, 4065, 4072, 4101, 4102, 4257`.

## 3. «Quitar» en palabra en vez de la X (6)
- Compras → nueva solicitud: quitar proveedor y quitar proyecto — `almacen/compras/request-dialog.tsx:325, 354`
- Compras → editar solicitud: quitar proveedor, proyecto y adjunto — `almacen/compras/edit-request-dialog.tsx:319, 339, 477`
- Herramientas → prestar: quitar proyecto — `almacen/herramientas/lend-dialog.tsx:156`

## 4. Cápsulas de estado hechas a mano (4)
- Compras: etiqueta de pedido automático — `almacen/compras/common.tsx:62`
- Inspecciones → tablero — `inspecciones/inspections-board.tsx:596`
- Planilla → importar asistencia — `planilla/attendance-import-dialog.tsx:396`
- Planilla → historial de salario — `planilla/salary-history-section.tsx:107`

## 5. Plural con «(s)» (4 textos)
«empleado(s)», «ítem(s)», «variante(s)», «ítem(s)» — `lib/i18n.ts:1423, 2352, 3612, 4513`.

## Fuera de las pruebas (se revisa a ojo en cada barrido)
Persona, dinero, documento, historial y botón de agregar: no tienen prueba automática todavía.

## Tanda 1 hecha (11 dic): grupos 1 y 2 en cero
Pieza común `components/shared/due-date.tsx` (`DueDate`, `OverdueBadge`, con concordancia y verbo). Cambió: Entregas al
taller de la orden, Recepción, Herramientas (préstamo y ficha: «Se devuelve hoy», «Atrasada · n días»; estado y filtro
«Atrasada(s)»), Salidas → pendientes de devolver, Ventas («Entrega atrasada · n días»; la fecha de entrega con «en n
días»), Programación de inspecciones («Atrasado(s)»: son detalles, masculino), Settings («herramientas atrasadas»).
Taller usa la misma pieza por dentro (se ve igual). La ficha del trabajo de Taller deja la fecha siempre a la vista
(aprobado el 3 dic, marcado `ui-allow`).

## Tanda 2 hecha (12 dic): grupos 3 y 4 en cero
- Pieza común `components/shared/remove-button.tsx` (`RemoveButton`, X roja chica): Compras (nueva y editar solicitud:
  proveedor, proyecto, adjunto), Herramientas (prestar: proyecto); Directorio y Recepción pasan a usar la misma pieza.
- Cuatro estados nuevos en `lib/ui/status.ts` con `StatusBadge`: «Automática» (Compras), «Programado: …» (Inspecciones),
  «n días bloqueados» (importar asistencia) y «Actual» (historial de salario).

## Tanda 3 hecha (12 dic): grupo 5 en cero
Plurales con su texto para 1 y para varios: descuento distinto en la cotización, variantes desactivadas (Almacén) y
«ya en n ítems» (muestras en el selector de color). «empleado(s)» no se usaba en ninguna pantalla: se borró con sus dos
textos hermanos. **Las seis pruebas de conceptos quedaron en cero.**

## Pruebas de los conceptos que faltaban (12 dic)
Cuatro pruebas nuevas en `src/ui-consistency.test.ts`, todas en cero:
- **Persona**: un círculo con foto o inicial es `PersonAvatar`. Arreglados: la lista de Usuarios y la cabecera del
  menú «Más» (antes tenían su propio círculo). Permitidos: el botón de perfil de la barra lateral (usa los colores de la
  barra) y el logo de Alegra.
- **Dinero**: no se arma «$» a mano. Permitidos: los ejes de las tres gráficas mensuales («$5k»).
- **Documento**: no se arman enlaces a drive.google.com en pantalla. Permitido: «Abrir carpeta» de las actas (es una
  carpeta, no un archivo).
- **Botón de agregar** del título: `ADD_BUTTON_CLASS` + `AddLabel`. Arreglado: «Nueva herramienta» (ahora «+» redondo
  en el teléfono, como los demás).
- **Historial**: no tiene un patrón fiable en el código; sigue siendo revisión a mano al barrer.
