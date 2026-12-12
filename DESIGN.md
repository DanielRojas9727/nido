---
name: Nido
description: Presupuesto compartido del hogar, en verde noche con la cifra que importa en dorado.
colors:
  bg: "#0D1C18"
  surface: "#15302A"
  ink: "#F3EFE6"
  ink-2: "#DAD5C7"
  muted: "#A8B7AF"
  line: "#27483F"
  line-2: "#1F3B33"
  line-campo: "#5E7E74"
  well: "#1F3B33"
  brand: "#E7C873"
  brand-deep: "#D9B95A"
  brand-soft: "#3A5A50"
  brand-2: "#1F3B33"
  tabbar: "#0A1613"
  tag: "#2A4A41"
  ok: "#6FD3A1"
  warn: "#F0C35A"
  bad: "#FF8F7A"
  semaforo-verde: "#3DCB82"
  semaforo-amarillo: "#E7B53C"
  semaforo-rojo: "#FF6B53"
  tinte-rojo: "#3A211D"
  tinte-amarillo: "#38301A"
  tinte-pagado: "#17382C"
  tinte-ingreso: "#1B3340"
  serie-ingresos: "#7FA6B8"
  serie-gastos: "#E7C873"
typography:
  cifra:
    fontFamily: "Barlow Condensed, Barlow, system-ui, sans-serif"
    fontSize: "60px"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "-0.005em"
  headline:
    fontFamily: "Barlow Condensed, Barlow, system-ui, sans-serif"
    fontSize: "34px"
    fontWeight: 800
    lineHeight: 1.05
  title:
    fontFamily: "Barlow Condensed, Barlow, system-ui, sans-serif"
    fontSize: "25px"
    fontWeight: 700
    lineHeight: 1.15
  body:
    fontFamily: "Barlow, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.45
    fontFeature: "tnum"
  label:
    fontFamily: "Barlow, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 500
    lineHeight: 1.35
  tab:
    fontFamily: "Barlow Condensed, Barlow, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 700
    lineHeight: 1.1
rounded:
  xs: "4px"
  sm: "10px"
  md: "12px"
  card: "18px"
  hero: "22px"
  sheet: "20px"
  pill: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "28px"
motion:
  dur-1: "150ms"
  dur-2: "250ms"
  dur-3: "400ms"
  ease-out: "cubic-bezier(.22,.8,.2,1)"
components:
  button-primary:
    backgroundColor: "{colors.brand}"
    textColor: "{colors.bg}"
    rounded: "{rounded.md}"
    height: "50px"
    padding: "0 18px"
  button-primary-active:
    backgroundColor: "{colors.brand-deep}"
  button-ghost:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    height: "50px"
  card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.card}"
    padding: "16px"
  hero:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.brand}"
    typography: "{typography.cifra}"
    rounded: "{rounded.hero}"
    padding: "22px 22px 20px"
  header:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
  tabbar:
    backgroundColor: "{colors.tabbar}"
    textColor: "{colors.muted}"
    typography: "{typography.tab}"
  fab:
    backgroundColor: "{colors.brand}"
    textColor: "{colors.bg}"
    rounded: "16px"
    size: "58px x 46px"
  chip-on:
    backgroundColor: "{colors.brand}"
    textColor: "{colors.bg}"
    rounded: "{rounded.pill}"
    height: "44px"
---

# Design System: Nido

## Overview
**Creative North Star: "Las cuentas de noche"**

Nido se ve como revisar las cuentas del hogar de noche, con la luz baja y sin apuro: un fondo verde noche profundo, tarjetas en un verde un poco más claro y una sola luz cálida, el dorado, sobre la cifra que importa. Se lee de un vistazo, de pie y con una mano.

El dorado es escaso a propósito: la cifra del disponible, el botón +, la pestaña activa, los enlaces y las acciones principales. Todo lo demás son tarjetas planas con borde fino sobre el fondo. Esta identidad reemplaza a "Letrero de tienda" (azul añil sobre pared encalada, con sombras de rótulo), que quedó atrás.

**Key Characteristics:**
- Encabezado transparente sobre el fondo, con el título en letra condensada gruesa.
- Una tarjeta principal ("hero") por pantalla, con la cifra que responde la pregunta de esa pantalla.
- Montos siempre en una columna derecha, alineados.
- El + dorado vive dentro de la barra inferior; nada flota sobre el contenido.

## Colors
Fondo oscuro verde, una luz dorada y colores de estado que solo hablan de pagos. Valores de la sección 1 de la especificación del rediseño.

### Primary
- **Dorado** (#E7C873): cifra principal, botón +, botón principal, chips activos, pestaña activa, enlaces, avance del plan y foco. Nunca marca un estado de pago. 8,7:1 sobre la superficie.
- **Dorado hondo** (#D9B95A): botón principal y + presionados.
- **Etiqueta** (#2A4A41): fondo de la etiqueta "Mes actual" (dorado encima, 6,0:1).

### Neutral
- **Fondo** (#0D1C18), **superficie** (#15302A), **pozo** (#1F3B33, campos, barras y píldora de la pestaña activa) y **barra inferior** (#0A1613).
- **Tinta** (#F3EFE6), **Tinta 2** (#DAD5C7) y **Apagado** (#A8B7AF, 6,8:1 sobre la superficie y 8,4:1 sobre el fondo): texto principal, secundario y de apoyo.
- **Línea** (#27483F) y **Línea 2** (#1F3B33): bordes de tarjeta y separadores de fila.
- **Línea de campo** (#5E7E74, 3,2:1 sobre la superficie): borde de los campos en las hojas inferiores, donde el campo y la hoja tienen el mismo fondo.

### Estados (semáforo de pagos)
- **Verde / pagado** (#3DCB82), **Amarillo** (#E7B53C), **Rojo** (#FF6B53): solo puntos y bordes de estado de pago.
- Texto de estado: **ok** (#6FD3A1), **warn** (#F0C35A), **bad** (#FF8F7A).
- Tintes de fila o grupo: rojo (#3A211D, con títulos #FF9C88, 7,3:1), amarillo (#38301A), pagado (#17382C), ingreso (#1B3340).
- Series de gráficos: ingresos (#7FA6B8) y gastos (#E7C873).
- Las categorías traen su color desde los datos (configuración del hogar); se usan solo en su punto, su barra y su ícono.
- Las insignias (contador de la campana, Novedades) van en salmón (bad) con el número oscuro (7,9:1); el blanco daba 2,2:1.

### Named Rules
**The Una Luz Rule.** El dorado es la única luz: si algo es dorado, es la cifra principal o una acción, nunca un estado.
**The Un Trabajo por Color Rule.** Semáforo solo para pagos, categoría solo para categorías. Texto siempre ≥4,5:1.

## Typography
**Display Font:** Barlow Condensed (800, 700), guardada en `fonts/`.
**Body Font:** Barlow (400 a 700), guardada en `fonts/`. La app funciona sin conexión.

### Hierarchy
- **Cifra** (Barlow Condensed 800, 60px, line-height 1): la cifra de la tarjeta principal, en dorado, con el "$" pequeño y alzado. Variantes más chicas para la deuda total, el monto de la hoja de registro y el reporte.
- **Headline** (Barlow Condensed 800, 34px): títulos de pantalla.
- **Title** (Barlow Condensed 700, 25px): títulos de sección; 19–21px para el mes, los grupos (Vencidos, Por vencer) y los días.
- **Body** (Barlow 400–600, 16px, cifras tabulares): filas, nombres y montos (700).
- **Label** (Barlow 500, 13–14px): etiquetas y texto de apoyo.
- **Escala completa en uso:** 12, 13, 14, 15, 16 y 17px para interfaz; 19, 21, 25, 27, 28, 34 y 60px en Barlow Condensed (días, mes, secciones, franja de cifras, reporte, títulos, cifra). Radios: 4 (barras), 10, 12, 14 (selector de mes), 16 (+), 18, 20, 22 y píldora.

## Layout
Una columna de máximo 560px con 16px de margen lateral (el reporte llega a 860px). Ritmo vertical: 28px sobre los títulos de sección y 10px debajo; 12px entre tarjetas. Filas de lista de 60px o más y objetivos táctiles de 44px o más. Por debajo de 380px, las filas compactan el ícono a 32px. El contenido deja espacio inferior para la barra con el +.

## Elevation & Depth
Plano, con capas por color y borde: fondo, superficie con borde de 1px y pozo. Sin sombras en tarjetas ni en cifras. Solo la hoja inferior flota (`0 -8px 30px -12px rgba(0,0,0,.6)`, fondo velado `rgba(0,0,0,.55)`).

**The Solo Flotan las Hojas Rule.** Ninguna tarjeta ni botón lleva sombra; la única permitida es la de la hoja inferior.

## Shapes
Tarjetas de 18px, tarjeta principal de 22px, campos y botones de 12px, íconos de fila de 10px, + de 16px, hojas de 20px arriba, chips, etiquetas y pastillas en píldora.

## Motion
Implementado según la sección 5 de la especificación: el sistema está en el bloque "Movimiento" al final de `app.css` y en la función `movimiento()` de `app.js`.

- **Variables:** `--dur-1` 150ms, `--dur-2` 260ms, `--dur-3` 400ms, `--dur-graf` 700ms (gráficos), `--escalon` 50ms y `--ease-out` `cubic-bezier(.22,.8,.2,1)`. Solo se animan `transform` y `opacity`.
- **Cuándo:** `render()` compara la pantalla y el mes con los del repintado anterior (`render.last`). Solo si cambiaron, la vista lleva la clase `.anima` y corren las entradas y los gráficos. Un repintado por datos (un snapshot de Firestore, también los que causa el otro) nace ya en su estado final y conserva la posición del scroll; al cambiar de pantalla, la vista vuelve arriba.
- **Entrada de pantalla:** cada bloque de la vista entra con fundido y 8px de desplazamiento vertical (400ms), escalonado cada 50ms hasta el sexto. Si solo cambió el mes, el encabezado con el selector de mes se queda quieto.
- **Cifras:** el Disponible, Ingresos y Gastado de Inicio, y el total y el "Disponible después de pagar" de la selección (280ms), cuentan solo de un valor anterior a uno nuevo, nunca desde cero; dura 600ms si no se indica otra cosa. El lector de pantalla lee una copia oculta con el valor final; lo que se anima es la copia visible.
- **Gráficos y barras:** se animan una vez, cuando el bloque entra al 25% en pantalla (`IntersectionObserver`), y solo tras llegar a la pantalla o al mes. Las barras horizontales y de progreso crecen desde la izquierda; las del margen (Inicio y Estadísticas) crecen desde la base, o desde arriba si son negativas, escalonadas cada 40ms; sus cifras aparecen después. En Tendencia, una cortina se recoge hacia la derecha y descubre las líneas y la franja; las etiquetas de ingresos y gastos aparecen al final. El anillo entra por segmentos: cada porción gira y aparece con 110ms de diferencia.
- **Selección múltiple:** la barra de suma sube desde abajo al abrirse; la casilla tocada se encoge un instante y la marca aparece girando.
- **Listas:** una fila que llega por datos (por ejemplo, un movimiento que registró el otro) entra con un fundido; al entrar a una pantalla, las filas solo se registran, sin animar. Las filas que se eliminan desaparecen sin animación.
- **Botón +:** escala .94 al presionar y gira 45° mientras la hoja de registro está abierta.
- **Pestañas:** la píldora de la pestaña activa se desliza desde la pestaña anterior (260ms). No hay transición cruzada entre vistas.
- **Toque:** `:active` con escala .98 en filas, botones, chips, enlaces, pestañas y el selector de mes.
- **También animan:** la entrada del logo (`#intro`), el logo de la pantalla de ingreso, la hoja inferior (sube en 260ms), los avisos (`toast`) y la tarjeta de resultado del respaldo.
- **Reducir movimiento:** con `prefers-reduced-motion: reduce` la app no anima nada. Todo el bloque de movimiento vive bajo `prefers-reduced-motion: no-preference`, una regla global apaga transiciones y animaciones, el JavaScript no cuenta cifras, no anima gráficos ni la pestaña, y la lista de selección se desplaza sin suavizado.
- **Pendiente, no pedido aún:** la animación nueva del logo y el "flash" de transición; las variables quedan listas para eso.

## Components
- **Tarjeta principal (firma):** superficie verde de 22px con borde fino. Lleva la etiqueta, la cifra en dorado con el "$" pequeño y alzado, y abajo, tras una línea, el desglose (en Inicio: Ingresos − Gastado). Si el disponible es negativo, la cifra va en salmón (bad).
- **Encabezado:** transparente, con el título en Barlow Condensed y la campana con contador salmón enmarcado en el color del fondo. En Inicio, la fila del mes con la etiqueta "Mes actual" y las flechas.
- **Barra inferior:** #0A1613 con borde superior, seis espacios con el + dorado al centro (58×46, radio 16). La pestaña activa va en dorado con una píldora de pozo detrás del ícono.
- **Pagos en Inicio:** grupo "Vencidos" en tinte rojo oscuro con el título salmón; "Por vencer" sobre la superficie.
- **Botones:** el principal es dorado con texto oscuro; el fantasma es de superficie con borde de 1,5px. Peligro: fondo salmón.
- **Chips:** píldoras de superficie con borde; la activa se rellena en dorado.
- **Filas de Plan:** el valor va en un campo de pozo con foco dorado, y la fila se tiñe según el estado de pago.
- **Reporte:** conserva una hoja blanca para imprimir o guardar en PDF, con tokens locales de la familia Noche en papel: tinta #0D1C18, títulos #15302A, apoyo #55665F, filete doble verde y dorado (#D9B95A, solo como raya), ok #1E7A50, warn #8A5A00, bad #B23A27 y series de tendencia #3D6A80 (ingresos) y #8C6A1C (gasto). Sin sombras.

## Do's and Don'ts
### Do:
- **Do** poner en dorado solo la cifra que responde la pregunta principal de la pantalla y las acciones.
- **Do** alinear los montos a la derecha, en una columna tabular.
- **Do** verificar el contraste AA (4,5:1) de cada texto pequeño sobre su fondo, también sobre los tintes.
### Don't:
- **Don't** usar dorado, verde, amarillo o rojo fuera de su único trabajo.
- **Don't** poner botones flotantes sobre el contenido.
- **Don't** usar sombras en tarjetas o cifras, ni volver al azul añil y la pared encalada de "Letrero de tienda".
- **Don't** animar en cada repintado por datos.
- **Don't** usar caracteres como "●" en lugar de íconos; el punto de estado se dibuja.
