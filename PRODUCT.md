# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

App web instalable (PWA) en celulares Android: manifiesto `display: standalone`, orientación vertical. Es web móvil, no nativa.

## Users

Los dos adultos del hogar. Usan Nido desde el celular Android en dos momentos que se repiten:

- **Justo después de gastar:** registrar el gasto en el momento, en pocos segundos, muchas veces de pie o en movimiento.
- **Antes de pagar algo:** ver cómo va el mes (cuánto queda disponible, qué pagos se vienen) antes de comprometer plata.

Los dos ven los mismos datos en tiempo real y se enteran (Novedades) de lo que cambió el otro.

## Product Purpose

Presupuesto compartido del hogar: planear el mes por concepto y categoría, registrar gastos e ingresos extra, seguir las fechas de pago con un semáforo de alertas, llevar las deudas y el fondo de emergencia, y sacar un reporte mensual para imprimir. Hay éxito cuando los dos saben de un vistazo cuánto hay disponible este mes y qué pagos están por vencer, y cuando registrar un movimiento nunca se siente como una tarea.

## Operating Context

- Se abre muchas veces al día, en sesiones muy cortas, con una mano, en el celular.
- Español de Colombia; pesos colombianos sin decimales (`$1.250.000`).
- Funciona sin conexión (service worker y caché local de Firestore) y sincroniza al volver la red.
- El reporte mensual se imprime o se guarda en PDF para guardarlo o enviarlo.

## Capabilities and Constraints

- Pantallas: Inicio, Plan, Movimientos, Deudas y fondo, Más (Reporte, Novedades, Conceptos y categorías, Metas y reglas).
- Tecnología: módulos de JavaScript sin paso de compilación; Firebase Auth (Google) y Firestore; solo entran las cuentas del hogar.
- Todo lo que se muestra se calcula a partir de los datos guardados (`calc.js`); no se guarda nada calculado.
- Estados de pago: pagado, verde (más de 2 días), amarillo (0 a 2 días), rojo (vencido). Las alertas cubren el mes actual y los vencidos sin pagar de hasta dos meses atrás.
- Términos que se conservan: *Disponible del mes*, *Plan*, *Movimientos*, *Conceptos*, *Categorías*, *Novedades*, *Fondo de emergencia*.
- El modo demo (`?demo`) carga datos inventados desde `local/seed.json`, que nunca se sube al repositorio. Las revisiones de diseño y las capturas usan solo datos de demostración, nunca los datos reales del hogar.

## Brand Commitments

- Nombre: Nido. Logo: un nido con dos huevos (círculo verde noche con borde fino, arco dorado, arco gris verdoso y huevos crema); también es la animación de entrada.
- Identidad "Noche" (desde el 11 dic 2026; reemplaza la de "Letrero de tienda", azul añil sobre pared encalada): Nido es oscuro y sereno, como revisar las cuentas de noche con la luz baja. Fondo verde noche, tarjetas en un verde un poco más claro con borde fino, y el dorado reservado para la cifra que importa (el disponible), las acciones y la pestaña activa.
- Tipografía: Barlow (interfaz) y Barlow Condensed (montos titulares y títulos), guardadas dentro de la app para que funcione sin conexión.
- Cada color tiene un solo trabajo: los del semáforo (pagado, verde, amarillo, rojo) solo marcan estados de pago, los de categoría solo identifican categorías, y el dorado nunca indica un estado de pago. Texto con contraste mínimo de 4,5:1 (AA).
- Movimiento sutil y con propósito: las animaciones entran solo al cambiar de pantalla o de mes, nunca cuando llegan datos del otro, y se apagan con "reducir movimiento".
- Ningún elemento flotante tapa montos: el botón + vive dentro de la barra inferior.
- Voz: sencilla, cálida, en segunda persona, frases cortas.

## Evidence on Hand

- No hay datos reales en el repositorio. `local/seed.json` tiene datos inventados (hogar "Familia Demo").
- No hay investigación con usuarios, métricas ni testimonios; no se deben inventar.

## Product Principles

1. **Nunca perder lo esencial:** el disponible del mes y las alertas de pagos próximos siempre están visibles en Inicio.
2. **Primero la rapidez:** registrar un movimiento está a un toque y toma segundos.
3. **Claridad antes que densidad:** cada número en pantalla responde una pregunta que el hogar se hace antes de gastar o pagar.
4. **Una sola verdad compartida:** los dos ven los mismos números y saben quién cambió qué.
