# Propuestas fuera del alcance del rediseño de Inicio

Salieron de la crítica de Inicio del 10 de diciembre de 2026. Son funciones nuevas o cambios de comportamiento, no solo diseño visual. **Ninguna se implementa sin aprobación explícita.** Se revisan una por una.

## 1. Que el Disponible descuente los pagos pendientes

- **Qué pasa hoy:** "Disponible del mes" es ingresos recibidos menos lo gastado (`calc.js`, `resumenMes`). No resta los pagos planeados que todavía no se hacen. En la demo dice $6.260.000 con 5 pagos pendientes, incluida una tarjeta vencida de $650.000.
- **Por qué importa:** es la pregunta de "ver antes de pagar". Hoy hay que hacer la resta de memoria con Planeado y el balance planeado.
- **Propuesta:** que el número grande sea ingresos − gastado − lo que falta del plan (la suma de `max(0, plan − real)` por concepto). Debajo irían "Ya gastado" y "Por pagar". Alternativa más pequeña: mantener el cálculo y agregar una línea "Aún faltan $X en pagos planeados".
- **Decisión pendiente:** cambia el significado de un número central, también en el Reporte.

## 2. Animación de entrada más corta

- **Qué pasa hoy:** el logo animado se queda al menos 1,4 s en cada apertura, aunque los datos ya estén listos (`app.js`, bloque `#intro`).
- **Propuesta:** quitarla apenas estén los datos; la animación completa solo en la primera apertura del día.

## 3. Que las alertas no desaparezcan al mirar otro mes

- **Qué pasa hoy:** si Inicio muestra otro mes, "Próximos pagos" no aparece. El mes elegido se comparte entre pantallas, así que mirar noviembre en Plan y volver a Inicio esconde los vencidos.
- **Propuesta:** mostrar siempre las alertas, que no dependen del mes, y volver al mes actual al entrar a Inicio desde la barra inferior.

## 4. Fecha correcta al registrar desde otro mes

- **Qué pasa hoy:** con otro mes en pantalla, el + propone el día 1 de ese mes. Al pagar un vencido de un mes anterior desde su alerta, el pago se fecha en ese mes y el Disponible de este mes no cambia.
- **Propuesta:** proponer siempre la fecha de hoy y mostrarla junto al monto.

## 5. Conceptos frecuentes al registrar

- **Qué pasa hoy:** hay que buscar el concepto en una lista de más de 15 opciones cada vez.
- **Propuesta:** mostrar arriba los 4 a 6 conceptos que más usa cada persona como botones de un toque, y dejar la lista completa como "Otro…".

## 6. "Ya está pagado" desde la alerta

- **Qué pasa hoy:** si un pago se hizo por fuera de la app, para marcarlo hay que ir a Plan, elegir el mes, tocar el concepto, marcar la casilla y guardar.
- **Propuesta:** al tocar una alerta, elegir entre "Registrar pago de $X" y "Solo marcar como pagado".

## 7. Deshacer y mostrar cómo quedó el mes al guardar

- **Qué pasa hoy:** el aviso dice "Movimiento guardado", sin opción de deshacer y sin decir cómo quedó el mes. Si la escritura falla, el error se pierde con la hoja ya cerrada.
- **Propuesta:** aviso "Guardado · quedan $X" con "Deshacer" por unos segundos, y reabrir la hoja con los datos si no se pudo guardar.

## 8. Que la campana cuente solo las novedades del otro

- **Qué pasa hoy:** la campana suma novedades y alertas de pago (en la demo, 6 = 1 novedad + 5 alertas), y la pestaña Más muestra un punto por lo mismo. Las alertas ya se ven en Inicio.
- **Propuesta:** la campana y el punto de Más cuentan solo los cambios que hizo la otra persona.
