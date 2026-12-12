// Pruebas rápidas de calc.js con los datos de la demo (local/seed.json, que no va en el repositorio).
// Uso: node pruebas/calc.test.mjs
import { readFileSync, existsSync } from 'node:fs';
const raiz = new URL('../', import.meta.url);
const C = await import('data:text/javascript,' + encodeURIComponent(readFileSync(new URL('calc.js', raiz), 'utf8')));
const semilla = new URL('local/seed.json', raiz);
if (!existsSync(semilla)) { console.log('Sin local/seed.json: no hay datos demo para probar.'); process.exit(0); }
const seed = JSON.parse(readFileSync(semilla, 'utf8'));
const s = { config: seed.config, conceptos: seed.conceptos, meses: seed.meses, movimientos: seed.movimientos, deudas: seed.deudas };
const HOY = '2026-12-10';
let fallos = 0;
const cerca = (nombre, real, esperado, tol) => { const ok = Math.abs(real - esperado) <= tol; if (!ok) fallos++; console.log(`${ok ? 'ok ' : 'MAL'} ${nombre}: ${real} (esperado ${esperado} ± ${tol})`); };
const igual = (nombre, real, esperado) => { const ok = JSON.stringify(real) === JSON.stringify(esperado); if (!ok) fallos++; console.log(`${ok ? 'ok ' : 'MAL'} ${nombre}: ${JSON.stringify(real)}${ok ? '' : ` (esperado ${JSON.stringify(esperado)})`}`); };

const serie = C.serieMensual(s, 5, HOY);
igual('meses de la serie', serie.map((m) => m.ym), ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11']);
[7.9e6, 8.35e6, 8.05e6, 7.641e6, 7.497e6].forEach((g, i) => cerca(`gasto ${serie[i].ym}`, serie[i].gasto, g, 1000));
const b = C.bandaNormal(serie);
cerca('media de gasto', b.media, 7887612, 1);
cerca('desviación estándar', b.desv, 336777, 1);
igual('noviembre frente a la franja', C.posicionEnBanda(b, serie[4].gasto), 'debajo');
const mg = C.margenMensual(serie);
[0.071, 0.029, 0.075, 0.122, 0.138].forEach((x, i) => cerca(`margen ${mg[i].ym}`, Math.round(mg[i].margen * 1000) / 1000, x, 0.0005));
const rp = C.repartoPorCategoria(s, '2026-11');
cerca('necesidades, % del gasto', Math.round(rp.cats[0].pctGasto * 1000) / 1000, 0.600, 0.0005);
cerca('necesidades, % del ingreso', Math.round(rp.cats[0].pctIngreso * 1000) / 1000, 0.517, 0.0005);
cerca('sin asignar', Math.round(rp.sinAsignar * 1000) / 1000, 0.138, 0.0005);
igual('top 4 de necesidades', C.topConceptos(s, 'necesidad', '2026-11').map((x) => x.id), ['arriendo', 'mercado', 'transporte', 'servicios']);
const d = C.deudas(s);
cerca('cuotas', d.cuotas, 1730000, 0);
cerca('carga de deudas', Math.round(d.nivel * 1000) / 1000, 0.185, 0.0005);
const f = C.fondo(s);
cerca('fondo', f.saldo, 2200000, 0);
cerca('meses del fondo', Math.round(f.meses * 100) / 100, 0.49, 0.005);
const rv = C.ritmoVariable(s, '2026-12', HOY);
cerca('plan variable de diciembre', rv.plan, 3300000, 0);
igual('variables sin metas ni fondo', rv.conceptos.some((c) => c.id === 'metas' || c.id === 'fondo'), false);
cerca('avance del mes', Math.round(rv.tiempo * 100) / 100, 0.32, 0.005);
const dn = C.comparaDane(s, '2026-11');
[0.422, 0.287, 0.083].forEach((x, i) => cerca(`DANE ${dn.grupos[i].id}`, Math.round(dn.grupos[i].hogar * 1000) / 1000, x, 0.0005));
// Casos borde
igual('serie sin datos', C.serieMensual({ ...s, meses: {}, movimientos: [], config: { ...s.config, historico: [] } }, 5, HOY), []);
igual('banda vacía', C.bandaNormal([]), null);
igual('margen con ingreso 0', C.margenMensual([{ ym: 'x', ingresos: 0, gasto: 5 }])[0].margen, null);
igual('reparto de un mes sin datos', C.repartoPorCategoria(s, '2030-01').total, 0);
igual('ritmo sin plan', C.ritmoVariable(s, '2030-01', HOY).avance, null);
console.log(fallos ? `\n${fallos} fallos` : '\nTodo bien');
process.exit(fallos ? 1 : 0);
