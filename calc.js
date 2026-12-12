// Cálculos financieros: todo se deriva del estado, nada se guarda calculado.
export const ymOf = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
export const addMonths = (ym, n) => { const [y, m] = ym.split('-').map(Number); return ymOf(new Date(y, m - 1 + n, 1)); };
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const mesLargo = (ym) => { const [y, m] = ym.split('-').map(Number); return `${MESES[m - 1]} ${y}`; };
export const mesCorto = (ym) => { const [y, m] = ym.split('-').map(Number); return `${MESES[m - 1].slice(0, 3)} ${String(y).slice(2)}`; };

export const categorias = (s) => [...(s.config?.categorias || [])].sort((a, b) => a.orden - b.orden);
export const conceptosActivos = (s) => s.conceptos.filter((c) => c.activo !== false).sort((a, b) => (a.orden ?? 99) - (b.orden ?? 99));
export const concepto = (s, id) => s.conceptos.find((c) => c.id === id);

export function resumenMes(s, ym) {
  const mes = s.meses[ym] || { plan: {}, ingresos: {}, extraPlan: 0 };
  const movs = s.movimientos.filter((m) => m.mes === ym);
  const gastos = movs.filter((m) => m.tipo === 'gasto');
  const extras = movs.filter((m) => m.tipo === 'ingreso');
  const base = Object.values(mes.ingresos || {}).reduce((a, b) => a + (+b || 0), 0);
  const extraReal = extras.reduce((a, m) => a + m.monto, 0);
  const real = {}; gastos.forEach((m) => (real[m.conceptoId] = (real[m.conceptoId] || 0) + m.monto));
  const plan = mes.plan || {};
  const porCat = {};
  for (const cat of categorias(s)) porCat[cat.id] = { plan: 0, real: 0 };
  const ids = new Set([...Object.keys(plan), ...Object.keys(real)]);
  ids.forEach((id) => {
    const c = concepto(s, id); const k = c?.categoria || 'otros';
    porCat[k] ||= { plan: 0, real: 0 };
    porCat[k].plan += +plan[id] || 0; porCat[k].real += real[id] || 0;
  });
  const totalPlan = Object.values(plan).reduce((a, b) => a + (+b || 0), 0);
  const totalReal = gastos.reduce((a, m) => a + m.monto, 0);
  const ingresoPlan = base + (+mes.extraPlan || 0);
  const ingresoReal = base + extraReal;
  return { ym, mes, movs, gastos, extras, plan, real, porCat, totalPlan, totalReal, ingresoPlan, ingresoReal, extraReal,
    balancePlan: ingresoPlan - totalPlan, disponible: ingresoReal - totalReal };
}

// Promedio mensual de gasto esencial planeado (para metas del fondo)
export function esencialPromedio(s) {
  const ms = Object.values(s.meses); if (!ms.length) return 0;
  const tot = ms.reduce((a, m) => a + Object.entries(m.plan || {}).reduce((x, [id, v]) => x + (concepto(s, id)?.categoria === 'necesidad' ? +v || 0 : 0), 0), 0);
  return tot / ms.length;
}
export function ingresoPromedio(s) {
  const ms = Object.values(s.meses); if (!ms.length) return 0;
  return ms.reduce((a, m) => a + Object.values(m.ingresos || {}).reduce((x, v) => x + (+v || 0), 0) + (+m.extraPlan || 0), 0) / ms.length;
}

export function fondo(s) {
  const cid = s.config?.fondoConceptoId;
  const aportes = s.movimientos.filter((m) => m.tipo === 'gasto' && m.conceptoId === cid);
  const saldo = (+s.config?.fondoInicial || 0) + aportes.reduce((a, m) => a + m.monto, 0);
  const n2 = 3 * esencialPromedio(s);
  const niveles = [
    { nombre: 'Nivel 1 · Fondo semilla', meta: +s.config?.metaN1 || 0 },
    { nombre: 'Nivel 2 · 3 meses esenciales', meta: n2 },
    { nombre: 'Nivel 3 · 6 meses esenciales', meta: 2 * n2 },
  ].map((n) => ({ ...n, pct: n.meta ? Math.min(1, saldo / n.meta) : 0 }));
  const esencial = esencialPromedio(s);
  return { saldo, niveles, aportes, meses: esencial ? saldo / esencial : 0 };
}

export function deudas(s) {
  const lista = s.deudas.map((d) => {
    const pagos = s.movimientos.filter((m) => m.tipo === 'gasto' && m.conceptoId === d.conceptoId && m.fecha >= (d.fechaSaldo || '0000') && (!d.saldoTs || (m.ts || 0) > d.saldoTs));
    const pagado = pagos.reduce((a, m) => a + m.monto, 0);
    const saldo = Math.max(0, (+d.saldo || 0) - pagado);
    const original = +d.saldoOriginal || +d.saldo || 0;
    const interes = saldo * (+d.tasa || 0);
    return { ...d, pagado, saldoActual: saldo, pct: original ? 1 - saldo / original : 0, interes,
      mesesRestantes: d.cuota > interes && saldo ? Math.ceil(-Math.log(1 - (saldo * (d.tasa || 0)) / d.cuota) / Math.log(1 + (d.tasa || 0)) || saldo / d.cuota) : null };
  }).sort((a, b) => (b.tasa - a.tasa) || (b.saldoActual - a.saldoActual));
  const total = lista.reduce((a, d) => a + d.saldoActual, 0);
  const cuotas = lista.filter((d) => d.saldoActual > 0 || d.porConfirmar).reduce((a, d) => a + (+d.cuota || 0), 0);
  const ing = ingresoPromedio(s);
  const nivel = ing ? cuotas / ing : 0;
  const semaforo = nivel > 0.4 ? { txt: 'Crítico', cls: 'bad' } : nivel > 0.3 ? { txt: 'Alto', cls: 'warn' } : { txt: 'Saludable', cls: 'ok' };
  return { lista, total, cuotas, nivel, semaforo, interes: lista.reduce((a, d) => a + d.interes, 0) };
}

// Meses existentes (para selectores), extendiendo hasta 3 meses después de hoy
export function mesesDisponibles(s) {
  const set = new Set(Object.keys(s.meses));
  const hoy = ymOf();
  for (let i = -1; i <= 3; i++) set.add(addMonths(hoy, i));
  return [...set].sort();
}

// ---------- Fechas de pago y semáforo (v2) ----------
// Día de pago: fijo por concepto (concepto.diaPago) y se puede cambiar solo para un mes (mes.diaPago[id]).
// Estado: pagado (manual o lo registrado cubre el plan) · verde (> 2 días) · amarillo (0 a 2 días) · rojo (vencido).
export const hoyStr = () => new Date().toLocaleDateString('en-CA');
const diasEntre = (a, b) => Math.round((new Date(b + 'T12:00') - new Date(a + 'T12:00')) / 864e5);
export function fechaPago(s, ym, id) {
  const c = concepto(s, id); const mes = s.meses[ym] || {};
  const dia = +(mes.diaPago?.[id] ?? c?.diaPago) || 0;
  if (!dia) return null;
  const [y, m] = ym.split('-').map(Number);
  const ult = new Date(y, m, 0).getDate();
  return `${ym}-${String(Math.min(dia, ult)).padStart(2, '0')}`;
}
export function estadoPago(s, ym, id, r = resumenMes(s, ym), hoy = hoyStr()) {
  const plan = +r.plan[id] || 0, real = r.real[id] || 0;
  const manual = !!r.mes.pagado?.[id];
  const pagado = manual || (plan > 0 && real >= plan);
  const fecha = fechaPago(s, ym, id);
  if (pagado) return { id, fecha, plan, real, pagado: true, manual, color: 'pagado', dias: fecha ? diasEntre(hoy, fecha) : null };
  // Meses anteriores al inicio de las alertas (ago-sep 2026, ya cerrados) no se colorean
  if (!fecha || plan <= 0 || ym < (s.config?.alertasDesde || '2026-10')) return { id, fecha, plan, real, pagado: false, color: null, dias: null };
  const dias = diasEntre(hoy, fecha);
  const color = dias < 0 ? 'rojo' : dias <= 2 ? 'amarillo' : 'verde';
  return { id, fecha, plan, real, pagado: false, color, dias, falta: Math.max(0, plan - real) };
}
// Alertas: pagos en amarillo o rojo del mes actual y vencidos sin pagar de meses anteriores (hasta 2 meses atrás)
export function alertasPago(s, hoy = hoyStr()) {
  const ymHoy = hoy.slice(0, 7), out = [];
  for (const ym of [addMonths(ymHoy, -2), addMonths(ymHoy, -1), ymHoy]) {
    if (!s.meses[ym] || ym < (s.config?.alertasDesde || '2026-10')) continue;
    const r = resumenMes(s, ym);
    for (const c of conceptosActivos(s)) {
      const e = estadoPago(s, ym, c.id, r, hoy);
      if (e.color === 'amarillo' || e.color === 'rojo') out.push({ ...e, ym, nombre: c.nombre });
    }
  }
  return out.sort((a, b) => a.dias - b.dias);
}

// ---------- Estadísticas (v4) ----------
// Todo se calcula sobre meses cerrados: los anteriores al mes de hoy. Los meses sin movimientos usan el
// histórico importado (config.historico: ingresos y gasto totales, sin detalle por concepto).
export function datosMes(s, ym) {
  const r = resumenMes(s, ym);
  const h = (s.config?.historico || []).find((x) => x.mes === ym);
  if (!r.movs.length && h) return { ym, ingresos: +h.ingresos || 0, gasto: +h.gasto || 0, plan: +h.plan || 0, detalle: false };
  const hay = r.movs.length || s.meses[ym];
  return { ym, ingresos: r.ingresoReal, gasto: r.totalReal, plan: r.totalPlan, detalle: true, vacio: !hay };
}
// Los n meses cerrados más recientes, del más antiguo al más reciente. Los que no tienen datos se omiten.
export function serieMensual(s, n = 5, hoy = hoyStr()) {
  const ymHoy = hoy.slice(0, 7);
  return Array.from({ length: n }, (_, i) => addMonths(ymHoy, i - n)).map((ym) => datosMes(s, ym)).filter((m) => !m.vacio && (m.gasto || m.ingresos));
}
// Franja de gasto normal: promedio ± 1 desviación estándar muestral (n − 1) de los meses de la serie.
export function bandaNormal(serie) {
  const xs = serie.map((m) => m.gasto); if (!xs.length) return null;
  const media = xs.reduce((a, b) => a + b, 0) / xs.length;
  const desv = xs.length > 1 ? Math.sqrt(xs.reduce((a, x) => a + (x - media) ** 2, 0) / (xs.length - 1)) : 0;
  return { media, desv, min: media - desv, max: media + desv };
}
export const posicionEnBanda = (b, x) => (!b ? null : x > b.max ? 'arriba' : x < b.min ? 'debajo' : 'dentro');
// Margen = (ingresos − gastos) / ingresos. Lo apartado al fondo cuenta como gasto.
export const margenMensual = (serie) => serie.map((m) => ({ ym: m.ym, ingresos: m.ingresos, gasto: m.gasto, libre: m.ingresos - m.gasto, margen: m.ingresos ? (m.ingresos - m.gasto) / m.ingresos : null }));
// Gasto real de un mes por categoría, en % del gasto y en % del ingreso; "sin asignar" es lo que no se gastó.
export function repartoPorCategoria(s, ym) {
  const r = resumenMes(s, ym);
  const total = r.totalReal, ing = r.ingresoReal;
  const cats = categorias(s).map((c) => ({ id: c.id, nombre: c.nombre, color: c.color, monto: r.porCat[c.id]?.real || 0 }));
  const otros = r.porCat.otros?.real || 0;
  if (otros) cats.push({ id: 'otros', nombre: 'Otros', color: '#8A8F98', monto: otros });
  return { ym, total, ingresos: ing, cats: cats.map((c) => ({ ...c, pctGasto: total ? c.monto / total : 0, pctIngreso: ing ? c.monto / ing : 0 })),
    sinAsignar: ing ? Math.max(0, ing - total) / ing : 0 };
}
export function topConceptos(s, categoria, ym, n = 4) {
  const r = resumenMes(s, ym);
  return Object.entries(r.real).filter(([id]) => (concepto(s, id)?.categoria || 'otros') === categoria)
    .map(([id, monto]) => ({ id, nombre: concepto(s, id)?.nombre || 'Sin concepto', monto })).sort((a, b) => b.monto - a.monto).slice(0, n);
}
// Gasto variable: conceptos sin día fijo de pago, sin el ahorro para metas. Compara lo gastado del plan
// variable con la parte del mes que ya pasó. Idea propia de Nido, no de un estudio.
export function conceptosVariables(s) {
  return conceptosActivos(s).filter((c) => !c.diaPago && c.id !== 'metas' && c.id !== s.config?.fondoConceptoId);
}
export function ritmoVariable(s, ym, hoy = hoyStr()) {
  const r = resumenMes(s, ym), vs = conceptosVariables(s);
  const plan = vs.reduce((a, c) => a + (+r.plan[c.id] || 0), 0);
  const real = vs.reduce((a, c) => a + (r.real[c.id] || 0), 0);
  const [y, m] = ym.split('-').map(Number), dias = new Date(y, m, 0).getDate();
  const dia = hoy.slice(0, 7) === ym ? +hoy.slice(8, 10) : hoy.slice(0, 7) > ym ? dias : 0;
  const avance = plan ? real / plan : null, tiempo = dia / dias;
  return { ym, conceptos: vs, plan, real, dia, dias, avance, tiempo,
    estado: avance === null ? null : avance > tiempo + 0.1 ? 'rapido' : avance < tiempo - 0.1 ? 'lento' : 'parejo' };
}
// Grupos de la Encuesta Nacional de Presupuestos de los Hogares (DANE, 2016-2017), por nombre de concepto.
export const DANE = [
  { id: 'vivienda', nombre: 'Vivienda y servicios', nacional: 0.287, re: /arriendo|servicios p[uú]blicos|administraci[oó]n|hipoteca/i },
  { id: 'alimentos', nombre: 'Alimentos', nacional: 0.159, re: /mercado|alimenta|supermercado/i },
  { id: 'transporte', nombre: 'Transporte', nacional: 0.095, re: /transporte|gasolina|combustible/i },
];
// Parte del gasto de consumo (necesidades y estilo de vida) que va a cada grupo del DANE.
export function comparaDane(s, ym) {
  const r = resumenMes(s, ym);
  const consumo = Object.entries(r.real).filter(([id]) => ['necesidad', 'estilo'].includes(concepto(s, id)?.categoria));
  const total = consumo.reduce((a, [, v]) => a + v, 0);
  return { ym, total, grupos: DANE.map((g) => { const monto = consumo.filter(([id]) => g.re.test(concepto(s, id)?.nombre || '')).reduce((a, [, v]) => a + v, 0); return { ...g, monto, hogar: total ? monto / total : 0 }; }) };
}
