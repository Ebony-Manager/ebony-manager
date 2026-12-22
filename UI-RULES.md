# UI-RULES.md — Reglas de interfaz de Ebony Manager

> **Una sola forma de hacer cada cosa.** Si lo que necesitas ya tiene componente,
> se usa. Si no lo tiene y lo vas a repetir en dos lugares, primero se crea en
> `src/components/shared/` y después se usa. Nunca se copia el estilo a mano.
> Las reglas marcadas con 🛡️ las vigila la prueba `src/ui-consistency.test.ts`
> (corre con `npx vitest run`): si se rompen, la prueba falla y dice la línea.

## 1. Qué componente va para qué

| Necesito… | Uso | Dónde |
|---|---|---|
| "Todavía no hay nada" / "no hay resultados" / "no se pudo cargar" | `<EmptyState>` (`size="page"` si es toda la vista; `icon` pone el ícono grande en un círculo, para el vacío de toda una lista) 🛡️ | `shared/page-header` |
| "Cargando…" mientras llegan los datos | `<LoadingBlock variant="lines\|cards\|table">` (`size="page"` si es toda la vista): barras grises con la forma de lo que va a aparecer, nunca un texto suelto 🛡️ | `shared/loading-block` |
| Un campo con su título | `<Field label required? error? icon? hint?>` — el único 🛡️ | `shared/field` |
| Un bloque de una ficha de lectura (empleado, contratista): tarjeta con ícono, título, línea de apoyo y la acción a la derecha | `<ProfileCard icon title subtitle? action?>` — todos los bloques de una ficha lo usan; la acción principal es el botón relleno y las secundarias, de borde | `shared/profile-card` |
| Un grupo de campos o un bloque de una ficha, con ícono y título | `<FormSection icon title note? action? quiet?>` 🛡️ | `shared/form-section` |
| Un estado (sin stock, bajo stock, pendiente…) | `<StatusBadge status>` y, en el filtro, el mismo ícono y tono (`STATUS`, `TONE_TEXT`) | `shared/status-badge`, `lib/ui/status` |
| Validar un formulario | `useFormErrors` + `<Field error>` | `lib/ui/use-form-errors` |
| Foto de una persona (empleado, contratista) en una lista o ficha | `PersonAvatar` (o `EmployeeAvatar` / `ContractorAvatar`, que lo usan) con `photoUrl(bucket, ruta, THUMB_WIDTH)`: dirección fija en miniatura que el navegador guarda; sin foto, la inicial en azul sobre azul clarito, igual para todos | `lib/photo-url` |
| Cerrar un diálogo con cosas escritas | `useDiscardGuard` (+ `useFormBaseline` cuando el formulario se llena al abrir: marca «cómo estaba» después de llenarse, así solo pregunta si hubo cambios) | `shared/discard-guard` |
| El ícono de un concepto (proyecto, cliente, responsable, fecha…) | `ICON.x` | `lib/ui/concepts` |
| Fecha u hora | `<Input type="date">` — nunca `<input>` crudo 🛡️ | `ui/input` |
| Mostrar una fecha (no editarla) | `formatDateCompact` → «6-Nov-26», igual en todas las pantallas (`formatDate` hace lo mismo) | `lib/planilla/format` |
| Elegir entre pocas opciones / filtros | `<SegmentedFilter>` (con ícono en cada opción si lo hay) | `shared/page-breadcrumb` |
| "Mostrar inactivos / historial" | `<ShowToggle>` | `shared/page-header` |
| Filtros secundarios de una lista o tablero (responsable, proyecto, cancelados…) | `<FiltersButton active label clearLabel onClear>` con `<FilterBlock>` adentro, y debajo de la barra `<ActiveFilterChips>`: en el teléfono no gastan filas y lo puesto siempre se ve. A la vista solo queda el filtro principal (`SegmentedFilter`) | `shared/filters-button` |
| Título de un grupo dentro de una lista (Ferretería, Herrajería…) | `<ListGroupHeader title count? icon?>`: texto normal (no mayúsculas), cantidad en pastilla; ícono solo genérico (Materiales/Servicios), nunca uno por grupo | `shared/list-group-header` |
| Encabezado de página, "volver", pestañas | `PageHeader`, `BackLink`, `SubTabs` | `shared/page-header` |
| Arriba de la pantalla en el teléfono (< lg) | **No hay barra** (Carlos, 3 dic): solo la franja invisible de la hora (`MobileStatusShield`, por iOS 26). El título lo pone `PageHeader`; las pestañas de Almacén, Personal, Settings y Ventas son la primera fila de la página (`MobileSectionTabs`) y se van al bajar; las que dependen de permisos dentro de la página (Taller) usan la misma fila (`SectionTabsRow`, como primer hijo de la página). «Volver» es una flecha ← al lado del título (`PageHeader back` o `BackArrow`); si la fila de arriba tiene menú o botones, `BackLink` queda ahí como flecha sola. La campana va a la derecha del título en las pantallas principales (no en fichas); al admin, que recibe todas, solo en el Dashboard. Notificaciones también es el primer cuadro de «Más». No se agregan barras ni títulos repetidos arriba. El botón de agregar del título («Nueva reserva»…) en el teléfono es solo «+» redondo (`ADD_BUTTON_CLASS` + `<AddLabel>`); en la computadora, con su frase | `layout/mobile-nav`, `shared/page-header` |
| Tablero por etapas (Ventas, Taller, Diseño…) | `<BoardColumn icon color title count extra?>` por columna (fondo gris, raya arriba del color de la etapa, ícono del mismo color, nombre y cantidad); cada tarjeta con la misma raya a la izquierda (`border-l-[3px]` + `boardCardAccent(color)`); en teléfono y tableta (`< lg`) una etapa a la vez con `<SegmentedFilter>` con los mismos íconos. Si la etapa es un estado de `STATUS`, el color sale de `TONE_COLOR[tone]`. Una tarjeta en estado final (lista, aprobada, perdida, cancelada) lleva su etiqueta de estado arriba y se atenúa (`BOARD_CARD_DONE`), para no tener que leerla. La ficha que abre una tarjeta lleva la misma raya arriba (`<DialogContent accent={color}>`), y su título es el mismo de la tarjeta 🛡️ | `shared/board-column` |
| Encabezado de la ficha de algo con etapas (ítem de Diseño, orden de producción, trabajo de Taller) | Franja con el color suave de su etapa (`TINTED_HEADER_CLASS` + `tintedHeader(color)`), el recorrido con el paso actual resaltado (`<StepPath>`) y, a la derecha, quién lo lleva con su foto. Lo atrasado va en una cápsula roja aparte («Atrasado · n días») | `shared/step-path` |
| Tarjeta de cifra | `<KpiCard>` | `shared/kpi-card` |
| Borrar / cancelar / acción destructiva | `<ConfirmButton>` (dos toques, rojo) — nunca `window.confirm` 🛡️ | `shared/confirm-button` |
| Archivos de Drive | `<DriveFiles>` | `shared/drive-files` |
| Subir un documento (arrastrar o tocar para elegir) | `<FileDropZone>` (el documento principal de una ficha; en una lista de varios tipos, el botón Subir de cada fila) | `shared/file-drop-zone` |

## 1b. Cada concepto, una pieza (11 dic)

Un mismo dato se ve igual en toda la app. Al barrer, se revisa **concepto por concepto en todo el código** (no solo la
pantalla del día). Las pruebas de `src/ui-consistency.test.ts` vigilan los marcados con 🛡️ y guardan la deuda de hoy
como tope (no puede crecer).

| Concepto | Pieza | Cómo se ve |
|---|---|---|
| **Fecha límite** (para cuándo, entrega prometida, devolución) 🛡️ | `<DueDate>` y `<OverdueBadge>` de `components/shared/due-date`, con `gender` (m/f, para la concordancia) y `verb` (entrega/devuelve/vence) | «11-Dic-26 · en 3 días»; hoy o mañana, cápsula amarilla «Se entrega hoy» / «Se devuelve mañana»; pasada y sin terminar, cápsula roja «Atrasado · n días» (un trabajo, un detalle) o «Atrasada · n días» (una entrega, una herramienta). Ya terminado (`done`): la fecha sola |
| **Atrasado** (la palabra) 🛡️ | `OverdueBadge` | «Atrasado / Atrasada», concordando con lo que es (Carlos, 11 dic); nunca «Vencido», «Vencida» ni «n días tarde» |
| **Estado** de algo (por hacer, en camino, listo…) 🛡️ | `StatusBadge` con su tono de `lib/ui/status` | Lo que no empezó, en blanco con borde; amarillo = por vencer; rojo = atrasado o problema; verde = listo |
| **Quitar** una fila o una selección de un formulario 🛡️ | X roja chica con `aria-label` (como «Contacto 1» en Directorio) | Una X a la derecha, nunca la palabra «Quitar» |
| **Borrar** algo ya guardado | `ConfirmButton` | Dos toques, rojo |
| **Fecha** cualquiera 🛡️ | `formatDateCompact` / `formatDateTimeCompact` | «6-Nov-26». Solo documentos impresos o PDF y calendarios con día de la semana llevan fecha larga (marcados `ui-allow`) |
| **Plural** 🛡️ | dos textos en `lib/i18n.ts` (`x_1` y `x_n`) | «1 proyecto» / «5 proyectos», nunca «proyecto(s)» |
| **Persona** 🛡️ | `PersonAvatar` (o `EmployeeAvatar` / `ContractorAvatar`) | Foto redonda; sin foto, la inicial |
| **Dinero** 🛡️ | `formatCents` (o `formatMoney` del cotizador, en dólares) | «$1,703.23» |
| **Documento** de Drive 🛡️ | `DriveFileLink` / `DriveFiles` | Enlace azul con su ícono |
| **Historial** (reposiciones, entregas pasadas) — sin prueba automática, se revisa a mano | Tarjeta que abre y cierra tocando la cabecera, con la flecha a la derecha | Arriba la fecha y la cifra principal; debajo quién y cuánto |
| **Historial de movimientos** en una ficha (Taller, Diseño, Herramientas) | `useShowMore` de `components/shared/show-more` | Los 3 más recientes y «Ver n más» para el resto (Carlos, 22 dic): no es lo crucial, se busca cuando hace falta |
| **Días en la etapa** de una orden o ítem | «hace n días / hoy» con su reloj, como el tablero de Diseño | En la tarjeta y en el encabezado de la orden abierta |
| **Préstamo o descuento** (empleado o contratista; ficha y Pagos) | `<LoanCard>` de `shared/loan-card` (con `EmployeeLoanCard` / `ContractorLoanCard`, que le ponen datos y acciones) | Compacta: tipo · monto con la fecha y la nota en una línea, el Saldo a la derecha (o la cápsula Pagado/Perdonado); la barra con «4 de 7 · Próxima cuota: …»; «Cuotas (n)» plegable con cápsula por cuota (Pagada / Próxima / Pendiente) y lápiz para ajustar. En Pagos (`compact`) solo el encabezado y las cuotas abiertas: la fila ya trae avance y saldo |
| **Botón de agregar** del título 🛡️ | `ADD_BUTTON_CLASS` + `AddLabel` | En el teléfono, solo «+» redondo |
| **Ventana o fila abierta** | Su contenido va plano, sin otra tarjeta con borde adentro | Una ventana ya es una tarjeta: adentro no va otra tarjeta con su borde y su X encima (Carlos, 16 dic). En una fila que se abre, lo que la fila ya dice (quién, tipo, monto) no se repite |

## 2. Reglas de estilo

- **Colores del tema**, nunca literales: `bg-primary`, `text-muted-foreground`, `text-destructive`… 🛡️ (la paleta de Tailwind no puede crecer).
- **Un concepto, un ícono: el del menú principal.** Proyecto = `Folder`, Cliente = `User`, Firma/arquitecto = `Building2`, Cotización = `FileText`, Oportunidad/seguimiento = `Waypoints`. No se inventan variantes (`FolderKanban`) 🛡️.
- **El ícono va donde ayuda a reconocer**: en el encabezado de cada grupo, en filtros, pestañas y dentro de campos evidentes (ubicación, celular, correo, fecha). No en el título de cada campo.
- **Todo campo lleva su título arriba**, siempre (`<Field>`). El texto de adentro (placeholder) es solo un ejemplo, nunca el título: un campo de "Notas" no dice "Notas" por dentro. Sin excepciones: una fila repetida (contactos de una firma) es una tarjeta con sus campos titulados, no cuatro cajas con texto adentro.
- **Obligatorio = asterisco rojo junto al título** (`required`). Lo opcional no se marca: no se escribe «opcional» en ninguna parte 🛡️. En un "uno u otro" (arquitecto o cliente) ninguno lleva asterisco; el grupo dice "al menos uno".
- **El ícono va DENTRO del campo**, a la izquierda y tenue (`icon={ICON.owner}`), y el título queda limpio. Si el concepto está en `lib/ui/concepts.ts` se usa; si no, el campo no lleva ícono. Quien se encarga de algo (responsable, quien recibe) = persona.
- **Los campos de texto largo (Notas, descripción) no llevan ícono**: solo el título de arriba.
- **Pie de un diálogo: Cancelar a la izquierda y Guardar a la derecha, uno al lado del otro, también en el teléfono** (ahí cada uno ocupa media fila). Se usa siempre `DialogFooter`; las acciones secundarias (Aprobar, Eliminar…) van en su propia fila arriba en el teléfono y a la izquierda en escritorio.
- **En el teléfono (< 480 px) los campos de un bloque van uno por fila**: un campo con ícono y una fecha necesitan ancho; en dos columnas el valor se corta.
- **Estados con ícono y tono, definidos una sola vez** (`lib/ui/status.ts`). La etiqueta de una fila y la opción del filtro del mismo estado usan el mismo ícono y tono; el color nunca es la única señal.
- **Algo que se toca (fila, tarjeta, ficha, chip) se marca al pasar el mouse con fondo gris suave** (`hover:bg-muted/40`), igual en toda la app. Nunca con el borde azul (`hover:border-ring`): ese borde es del foco del teclado y de lo elegido 🛡️.
- **Las acciones de un bloque van en su encabezado** (`action=` de `FormSection`), no sueltas debajo.
- **Lo secundario o ya lleno por defecto** va en un `FormSection quiet` (fondo tenue) para que lo principal resalte.
- **Web y celular iguales**: se prueba en 390 px de ancho además de escritorio. Teléfono y **tablet vertical (< 1024 px)** usan la forma de app (barras arriba y abajo, «Más»); desde 1024 px (tablet acostada, computadora), el menú de la izquierda. El cambio de forma usa `lg:`, no `md:`. Las cuadrículas de formulario llevan `min-w-0` en cada celda (ya lo trae `Field`).
- **Textos en `src/lib/i18n.ts`**, siempre en español e inglés.

## 3. Validación de formularios

- **Se valida al tocar Guardar y se muestran TODOS los errores a la vez**: cada campo que falla se marca en rojo con su mensaje debajo (`<Field error>`), la pantalla baja al primero y el error desaparece cuando se corrige ese campo. Se usa `useFormErrors().validate([...])` 🛡️.
- **El botón Guardar no se desactiva** por campos vacíos: así se ve qué falta. Solo se desactiva mientras guarda.
- **Lo que falla en el servidor** (no se pudo guardar) va en un aviso (`toast.error`), no como mensaje rojo al final del formulario.
- **El formulario valida lo mismo que exige la base de datos**: la persona nunca debe ver un mensaje técnico de la base.
- **Un mensaje, una redacción**: cortos y concretos ("Falta el nombre.", "Elige el motivo de pérdida.").
- **Cambios sin guardar**: al cerrar un diálogo con cosas escritas (tocar afuera, Cancelar, Esc) se pregunta "¿Descartar los cambios?" (`useDiscardGuard`). Al guardar bien se cierra sin preguntar. **Si no se cambió nada, no pregunta**: cuando el formulario se llena con datos al abrir, usar `useFormBaseline` (nunca anotar «cómo estaba» en el mismo efecto que lo llena, porque ve el estado viejo).
- **Vocabulario de dinero (contratos y pagos)**: **Acordado** (valor), **Abonado** (pagado), **Pendiente** (acordado − abonado; nunca «Falta»), **Descuentos**, **Saldo** (pendiente − descuentos; negativo = le debe a Ebony, sin etiqueta extra), **A pagar** (lo que sale en esta quincena).
- **Fotos sin gastar de más**: la ruta de la foto se trae **en la misma consulta** de la lista (un join, ej. `contractors(name, photo_path)`), nunca una consulta por persona; se muestra con `photoUrl(…, THUMB_WIDTH)` (dirección fija y en caché, no una URL firmada por fila), y solo la miniatura en listas (la foto completa, solo en la ficha).
- **Refrescar después de guardar**: si la acción del servidor ya hace `revalidatePath` de la pantalla, **no** llamar además `router.refresh()` (arma la pantalla dos veces y duplica las consultas).

## 4. Protocolo para toda pantalla nueva o cambiada

1. **Antes de escribir**: ¿hay un componente de la tabla de arriba? Úsalo. Y si ya hay una pantalla parecida (otro tablero, otra lista con filtros, otra ficha), se copia su forma —columnas, íconos, colores, dónde va cada cosa— en vez de inventar una nueva; solo se aparta si el caso de verdad es distinto, y se dice por qué. ¿Lo que voy a repetir no existe? Créalo en `shared/` y documéntalo aquí.
2. **Mientras escribes**: nada de `border-dashed`, `<h3 className="text-sm font-semibold…">`, `function Field`, `<input type="date">`, «opcional» en un campo, `setError(...)` ni colores literales; la guardia los rechaza (o no los deja crecer, en lo que falta migrar).
3. **Antes de publicar** (siempre, en este orden): `npx tsc --noEmit -p .` → `npx eslint src` → `npx vitest run` (incluye la guardia) → `next build` → captura en escritorio y en 390 px.
4. **Si hay que cambiar el aspecto de algo** (por ejemplo, el vacío): se cambia el componente compartido, una vez, y toda la app lo sigue. Si cambias solo una pantalla, estás creando la inconsistencia que esto evita.
5. **Caso legítimo que la guardia rechaza** (zona de arrastre, botón de agregar foto): se marca esa línea con un comentario `ui-allow: motivo`. No se apaga la regla.
6. **Regla nueva**: cuando aparezca una inconsistencia que no estaba vigilada, se arregla en todas partes, se agrega aquí y se agrega a la guardia.
