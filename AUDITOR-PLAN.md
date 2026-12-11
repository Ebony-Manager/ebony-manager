# Plan: auditor de reglas (pendiente — retomar el miércoles 18 nov 2026)

> **Dónde vive (17 nov):** en **una sola sesión, «Diseño (barrido y auditor)»**, que **termina el barrido de diseño
> pendiente** (lista abajo) y **audita** lo ya hecho y lo nuevo. Cada **miércoles a las 8:59 (Panamá)** le llega un aviso;
> **pregunta primero a Carlos si hay uso disponible** y solo arranca con su sí. Carlos también le puede escribir cualquier día.
> Independencia: después de cada tanda de barrido, la sesión pide la revisión a un **revisor aparte (ayudante temporal con
> contexto limpio, no otra sesión)** que solo informa; así no se da por buena su propia obra.

## Cambios nuevos de la sesión de desarrollo (17 nov)
Cuando la sesión de desarrollo sube algo que **toca pantallas**, le manda un mensaje a esta sesión con qué cambió (commit y
pantallas). Esta sesión **no lo revisa en el momento**: lo **anota en `audits/PENDIENTES.md`** y lo revisa el **miércoles**
(o antes si Carlos lo pide). Los cambios solo de lógica, sin pantallas, no se avisan (igual los cubre el marcador).

## Barrido de diseño pendiente (traspasado desde la sesión de desarrollo, 17 nov)
Ya hecho: Compras, Almacén, Contratistas, Personal/Planilla (formularios, filtros, íconos, fichas, vacíos, carga, vocabulario
«Pendiente»). Componentes y patrones establecidos: `Field`, `FormSection`, `ProfileCard`, `EmptyState`, `LoadingBlock`,
`StatusBadge` + registro `STATUS`, `ICON`, `SegmentedFilter` con ícono, `ShowToggle`, `useFormErrors`, `useDiscardGuard` +
`useFormBaseline` (el aviso de descartar solo sale si hubo cambios), `FormDialog`. Guardia: `src/ui-consistency.test.ts`.

Falta, en tandas y con visto bueno de Carlos:
0. ~~**Almacén (restos)**~~ — **hecho 17 nov**: pedido con aviso de descartar; mensaje al proveedor marcado `ui-allow`;
   título del Resumen con `FormSection`; Revisión sin `router.refresh()` doble (es temporal: no se traduce); hoja de
   conteo marcada `ui-allow: impresión`; Salidas: «Sin stock» y «Bajo stock» con `StatusBadge` (ícono + tono).
1. ~~**Directorio**~~ — **hecho 17 nov**: formulario de proveedor con `useFormErrors` (nombre obligatorio con asterisco,
   error del servidor en aviso), aviso de descartar con `useFormBaseline`, contactos como tarjetas con campos titulados,
   íconos dentro de los campos, sin «opcional»; filtros Todos/Materiales/Servicios con ícono (`ICON.materials`, `ICON.service`).
   Encabezados de grupo de lista: `ListGroupHeader` en Directorio y Salidas (Carlos: sin ícono por rubro, solo el genérico
   Materiales/Servicios). Queda para un componente compartido: chips de selección múltiple (rubros).
2. ~~**Settings**~~ — **hecho 17 nov**: formulario de usuario con `useFormErrors` (nombre, apellido y correo con asterisco
   y validación de formato), errores del servidor en aviso, aviso de descartar, bloques «Persona» y «Acceso», colores del
   tema; quitar acceso con aviso de error; **íconos de permisos** (los del menú) en el formulario y en la lista. Ya no hay
   `setError` en la app (guardia en 0). Las acciones refrescan Usuarios y la ficha de Personal (sin `router.refresh()` doble).
3. ~~**Inspecciones**~~ — **hecho 17 nov** (con capturas de todas sus pantallas y ventanas): la lista ya no se corre de lado
   en el teléfono; «N pendientes» / «Resuelto» con `StatusBadge` (`insp_pendiente`, `insp_resuelto`); Nueva visita, Editar
   detalle y Agregar detalles con `Field`, errores en el campo (no en aviso) y aviso de descartar; Cancelar en Editar
   detalle; «1 detalle / N detalles» (no «detalle(s)»); filtros con ícono (`KIND_ICON`); títulos de filtro sin MAYÚSCULAS.
   Toda la app: sin «(opcional)» en los textos (regla nueva en la guardia). Guardia de cierres sin aviso: 7 → 2.
3b. ~~**Proyectos**~~ — **hecho 18 nov** (con capturas): estado Activo/Terminado con `StatusBadge` (`project_active`,
   `project_completed`) en la lista, la ficha y el filtro (con ícono); columna Proyecto más ancha (ya no se corta el nombre);
   vacío con colores del tema; ficha con `ProfileCard` (Información general sin «Estado» repetido, Contratos con `KpiCard`,
   Diseñadoras) y «Mostrar terminados» con `ShowToggle`; actas: «1 foto», fechas «13-Nov-26»; Presentación carga con
   `LoadingBlock`; formulario de proyecto: estado solo al editar, junto a Ubicación. **Queda para la sesión de desarrollo**
   (es de Contratistas): en la pestaña Contratos del proyecto cada contrato repite el nombre del proyecto debajo → **hecho 18 nov** (Carlos: lo de diseño es de esta sesión; `ContractsTable showProject={false}`).
3c. ~~**Cotización**~~ — **hecho 18 nov** (con capturas; los diálogos ya estaban con las piezas compartidas): fechas
   «17-Nov-26» en la lista y en el editor; títulos sin MAYÚSCULAS (editor, lista de ítems, quién, 3D, Costos); campos del
   ítem, del panel «para quién» y de Notas con `Field`; en el teléfono los campos del ítem van uno por fila; Costos →
   Agregar renglón con `Field`, error en el campo y el botón no se desactiva; Clientes: «1 cotización» y sin «Aprobado
   $0.00». La vista para el cliente y el PDF quedan como documento (fechas dd/mm/aaaa, a propósito).
4. ~~`planilla/auditoria-view.tsx`: color azul literal~~ — **hecho 18 nov**: `text-primary/60` (el azul del tema).
5. ~~Fecha del formulario de contrato sale en inglés en el iPhone («Nov 13, 2026»)~~ — **descartado 17 nov por Carlos**: los campos de fecha se quedan como los muestra el teléfono o el navegador; no es un problema. No volver a proponerlo.
6. ~~Bajar a 0 las líneas base de la guardia~~ — **hecho 18 nov: todas en 0**. Antes (hoy: «opcional» 0, archivos con `setError` 0, cierres sin guardia 7, colores literales 3).
8. ~~**Cabos sueltos de lo ya barrido (Almacén y Personal)**~~ — **hecho 17 nov** (Carlos lo pidió al ver Compras): revisión
   con capturas de teléfono y computadora de cada pantalla y ventana de Almacén, y de Personal/Pagos. Arreglado: columnas
   fijas en pedidos y «Por pedir», cantidades que aplastaban el nombre, selectores con hueco, encabezados tapados por botones
   (compartido), notas largas de bloque (compartido), opciones de formulario que no cabían (SegmentedFilter `wrap`), fechas
   en un solo formato («6-Nov-26»), títulos de tabla en mayúsculas, «1 días», etc. **Lección:** revisar por código no basta;
   cada tanda se cierra con capturas de TODAS sus pantallas y ventanas (`scripts/capturas.mjs`, `TALL=1`, `CLICK=`).
9. ~~Logo aplastado en el iPad acostado al abrir la app~~ — **descartado 18 nov por Carlos («deja así»)**: es una falla del
   iPad (usa la imagen de inicio vertical y la estira; WebKit bug 241799), sin arreglo de nuestro lado. No volver a proponerlo.
7. **En pausa por decisión de Carlos** (no tocar sin que lo pida): rediseño del encabezado del teléfono; selector de etapas de Compras.

> Estado: **solo diseñado, nada construido todavía.** Se acordó esperar al miércoles para no gastar el uso de la
> sesión antes del reinicio del jueves 19 nov. Si el miércoles sobra uso, se hace; si no, se pasa al siguiente ciclo.

## Lección (27 nov): lo que las capturas no muestran
Las capturas son fotos quietas: no muestran el **paso del mouse** (hover), el **foco** del teclado ni lo que pasa al
**tocar**. Por eso se escapó el borde azul al pasar el mouse en Apartados (y en la vista de cotización para diseñadora,
en el editor de cotización y en Seguimiento): no estaba en las reglas, la guardia no lo vigilaba y la foto no lo
enseña. Desde ahora, en cada barrido: (1) revisar en el código las clases `hover:`, `focus:` y `active:` de lo que se
toca, contra la regla de UI-RULES; (2) toda regla nueva de interacción entra a la guardia, para que no dependa de la vista.

## Lección (29 nov): comparar con la pantalla hermana, no solo con la lista de componentes

Al rediseñar Taller revisé cada pieza contra las reglas (StatusBadge, SegmentedFilter, Field…) pero no contra el
otro tablero que ya existía (Ventas → Seguimiento): columnas con raya de color, ícono y cantidad, y tarjetas con la
raya a la izquierda. En el teléfono coincidían; en la computadora no. Carlos lo vio. Desde ahora:

- Antes de diseñar o barrer una pantalla, busco su **pantalla hermana** (otro tablero, otra lista con filtros, otra
  ficha) y la pongo al lado, en teléfono **y** computadora. Si se parecen, se copia la forma.
- Lo que ya tiene forma en una pantalla y no tenía componente se vuelve componente compartido (así nació
  `BoardColumn`), se anota en UI-RULES y se le pone guardia.
- Estado final a la vista: una tarjeta lista/aprobada/perdida lleva su etiqueta y se atenúa (`BOARD_CARD_DONE`).

## Qué se quiere
Un auditor (otra sesión, aparte de la de desarrollo) que revise que se cumplan las reglas de la app
(`UI-RULES.md`, `CLAUDE.md`, `FOUNDATION.md`) en todas las pantallas. Carlos siente que lo hecho está ~80 % bien y
que ~20 % se escapó (ejemplos reales de la sesión del 14 nov: «Cargando…» sueltos, vacíos de Personal sin el
componente común, el aviso de descartar que salía siempre). Un revisor con contexto limpio los encuentra mejor que
quien escribió el código.

## Decisiones tomadas por Carlos
1. **No recurrente por calendario: se amarra a Git.** Revisa lo que cambió y **las áreas que ese cambio afecta**.
2. **Primera auditoría completa, partida por módulos, en paralelo** (cada sesión solo informa, no toca código).
3. **Informes:** pueden quedar en la sesión del auditor y también como archivo en el repositorio (`audits/`).
   El correo con resumen es opcional: solo se activa si Carlos lo pide.
4. Los arreglos los hace **esta misma sesión de diseño**, por tandas y con el visto bueno de Carlos, después de leer cada informe. La auditoría en sí solo informa (y cada tanda de barrido la revisa un revisor aparte con contexto limpio).

## Diseño

### Cómo sabe qué hay nuevo (Git, no memoria)
- Archivo marcador en el repo (`AUDIT.md`): último commit auditado + lista de pantallas/rutas ya auditadas.
- Cada corrida: `git diff <último-commit-auditado>..HEAD` → archivos cambiados → audita → escribe informe → mueve el marcador.
- Una ruta o página que no esté en la lista de pantallas auditadas se marca «nueva, sin auditar» aunque nadie avise.
- Disparo (no se puede «escuchar» cada push; solo hay eventos en pull requests, y se está subiendo directo a `main`):
  1. **A pedido:** «audita lo nuevo» (por ejemplo antes de desplegar). *Recomendado.*
  2. **Tarea programada diaria que solo actúa si hubo commits nuevos** (si HEAD == marcador, termina en segundos). *Recomendado junto con la 1.*
  3. **Pasar a pull requests** y que el auditor revise cada uno antes de llegar a producción. Lo más seguro, pero cambia el flujo de trabajo; decidir más adelante.

### Análisis de impacto («a quién afecta»)
No revisa solo los archivos cambiados: busca quién los usa. Ejemplo: tocar `contracts-table.tsx` afecta la lista de
Contratos, la ficha del contratista y la ficha del proyecto. Un cambio en una función o migración de la base revisa
las pantallas, las políticas (RLS) y la integración MCP que dependen de ella. La lista «a quién afecta» va en el informe.

### Qué revisa (lista de verificación con gravedad — falta escribirla)
Partir de `UI-RULES.md` y convertirlo en checklist con gravedad (seguridad/permisos > datos > interfaz):
- Permisos: `requireModule()` en el servidor y `private.has_module()` / RLS en la base.
- Textos en español e inglés; sin precios, nombres ni colores escritos a mano.
- Estados de carga (`LoadingBlock`), vacío y error (`EmptyState`); avisos (toast) al guardar/borrar.
- Formularios: `Field`, `FormSection`, `useFormErrors`, `useDiscardGuard`/`useFormBaseline`, fechas con `Input type="date"`.
- Filtros con ícono, estados con `StatusBadge`, íconos de `ICON`, vista de teléfono (tablas con tarjeta o desplazamiento).
- Vocabulario unificado (Acordado / Abonado / Pendiente / Descuentos / Saldo / A pagar).
- Correr `npx vitest run`, `npx tsc --noEmit` y `npx eslint` y anotar el resultado.

### Primera auditoría: módulos (≈ 8 sesiones en paralelo)
1. Cotización y Ventas (cotizador, seguimiento, clientes)  2. Proyectos  3. Almacén (compras, herramientas, salidas)
4. Contratistas  5. Personal y Planilla  6. Inspecciones  7. Directorio y Settings  8. Compartido (menú, componentes comunes, Dashboard).

## Límites a recordar
- Hoy revisa **código**, no ve pantallas (la app pide Google para entrar) — ver «Pendiente nuevo» arriba para resolverlo.
- Puede señalar cosas que no son problema: por eso cada hallazgo debe traer archivo y línea, y el auditor no cambia código.
- Cada sesión consume uso; por eso se parte por módulo y no se repite lo ya auditado.

## Acceso visual (resuelto 17 nov, decisión de Carlos)
- **Cuenta:** `auditor@ebonypanama.com`, **admin** (Carlos aprobó que vea todos los datos para revisar bien). Creada
  directo en la base (lista de permitidos + usuario de correo ya confirmado). El correo no existe: no recibe nada.
- **Sin contraseña guardada:** cada vez que se use, ponerle una nueva al azar con el conector de Supabase
  (`update auth.users set encrypted_password = extensions.crypt('<al azar>', extensions.gen_salt('bf')) where email = 'auditor@ebonypanama.com'`)
  y no anotarla en ningún lado.
- **Entrar:** con `@supabase/ssr` (`createServerClient` con un frasco de cookies en memoria) hacer
  `auth.signInWithPassword`, pasar esas cookies (`sb-jdfkfbopecqvvyxherku-auth-token…`) al contexto de Playwright y abrir
  las rutas. Capturas a 390 px (teléfono) y escritorio. **Solo mirar: no guardar nada con esta cuenta.**
- **Red:** hace falta el entorno **«ebony-manager»** (ya creado: deja pasar `jdfkfbopecqvvyxherku.supabase.co` y
  `admin.ebonypanama.com`, e instala dependencias al arrancar). La sesión de diseño del 17 nov no se pudo mover a él
  (fue creada por otra sesión): las capturas funcionan en una sesión nueva abierta en ese entorno.
- **Probado y funcionando (17 nov, sesión «Diseño (barrido y auditor)» nueva):** el script `scripts/capturas.mjs` hace
  todo (entra, pasa la cookie `sb-jdfkfbopecqvvyxherku-auth-token` a Playwright y saca teléfono + escritorio por ruta):
  `ANON=<clave anon> AUDITOR_PW=<la recién puesta> node scripts/capturas.mjs <carpeta> /almacen/salidas …`.
  La contraseña se guarda solo en un archivo temporal del scratchpad y se borra al terminar. Las capturas van al
  scratchpad, no al repositorio.
- **Ojo:** el campo de fecha nativo sale como el navegador quiere (en Chromium de prueba, «11/17/2026»); es el mismo
  problema del punto 5 del barrido.
- Para ver una versión antes de publicar: `next dev` con `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY`
  (claves públicas; se leen con el conector de Supabase) y la misma cuenta.

## Pendiente nuevo (15 nov): que Claude pueda VER la app, no solo leer el código
Carlos pidió resolver esto: revisar solo por código limita mucho (no se ven cortes de texto, saltos, cómo queda en
el teléfono). Hoy no se puede porque la app solo deja entrar con Google, y eso no se puede automatizar en un navegador
de prueba. La sesión sí tiene Chromium + Playwright instalados para sacar capturas a tamaño de teléfono.

Opciones a evaluar (decidir con Carlos):
1. **Usuario de prueba con correo y contraseña, solo fuera de producción.** Crear en Supabase una cuenta «auditor»
   con contraseña y una entrada por contraseña que solo exista en el servidor local / vista previa (nunca en
   admin.ebonypanama.com). Claude levanta la app en la sesión, entra con Playwright y saca capturas de cada pantalla
   en teléfono y escritorio. *La más simple.*
2. **Enlace de acceso generado por el servidor** (magic link con la API de administración de Supabase) para esa cuenta
   de prueba: no hace falta pantalla de contraseña, pero la sesión necesita la clave de servicio de Supabase como
   credencial guardada (no en el código ni en el chat).
3. **Datos:** decidir si el auditor ve la base real (sueldos, saldos) o una copia/rama de prueba de Supabase. Con la
   real, darle a la cuenta de prueba solo lectura y solo los módulos necesarios.
4. Revisar con `read_documentation` (red y credenciales del entorno) qué hosts y claves hacen falta para que la app
   corra dentro de la sesión.

Cuando esto funcione, el auditor agrega capturas a su informe (por pantalla, teléfono y escritorio) y lo visual deja
de depender solo de las capturas de Carlos.

## Pasos cuando se retome (en este orden)
0. Resolver el acceso visual a la app (sección «Pendiente nuevo»).
1. Escribir la lista de verificación con gravedad (`UI-RULES.md` → checklist).
2. Crear `AUDIT.md` (marcador) y la instrucción de análisis de impacto.
3. Lanzar las sesiones por módulo (solo informe; cada una escribe `audits/AAAA-MM-DD-<modulo>.md`).
4. Leer informes, arreglar por pantalla, mover el marcador.
5. Dejar el comando «audita lo nuevo» y, si se quiere, la tarea diaria que solo actúa si hubo commits nuevos.

Preguntas abiertas: ¿correo con resumen o solo la sesión? ¿Tarea diaria condicionada a commits o solo a pedido?

## Otros pendientes de la sesión de desarrollo (no relacionados con el auditor)
- Barrido de consistencia: Directorio (el formulario de proveedor aún usa `setError`), Settings (`user-form-dialog`, `remove-user-dialog`
  usan `setError`; íconos de permisos en Usuarios), Inspecciones, Proyectos, Cotización; filtros sin ícono que queden.
- `planilla/auditoria-view.tsx`: un color azul literal en las celdas de proyección (decidir qué token usar).
- ~~Fecha del formulario de contrato en inglés según el iPhone~~ — descartado por Carlos (17 nov).
- Encabezado del teléfono (rediseño en pausa) y selector de etapas de Compras (decisión pendiente).
- Contrato en $0.00 duplicado («Panelado puerta de baño y closet», Wilson Castro): lo revisa Carlos, no se borra desde acá.

### Lección del 11 dic (Carlos encontró lo que el barrido no vio)
En Recepción y Caja menuda revisé que nada se cortara, se saliera o se viera mal, pero no comparé **cada concepto con la
pieza que ya existe para él**: la fecha de entrega iba en texto suelto en vez de `DueLabel`/`OverdueBadge` (los días que
faltan, «Atrasado · n días»), «Quitar» iba en texto en vez de la X roja de los bloques repetidos, y la reposición cerrada
no seguía el patrón «dato principal arriba a la derecha». Causa: esas piezas no estaban en la tabla de UI-RULES (DueLabel
vive dentro de Taller), y el barrido miraba pantalla por pantalla, no concepto por concepto. Desde ahora cada barrido
pasa también la **lista de conceptos** (fecha límite, estado, quitar, persona, cantidad, historial, documento) contra su
pieza estándar, buscándolos en el código de toda la app, no solo en la pantalla del día.
