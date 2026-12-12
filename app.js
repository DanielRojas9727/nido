import { init, subscribe, state, db } from './data.js';
import * as C from './calc.js';
import * as R from './respaldo.js';
import { money, short, pct, esc, icon, sheet, toast, confirmar, moneyInput, parseMonto, fmtInput } from './ui.js';

const $ = (s, el = document) => el.querySelector(s);
const app = $('#app');
const ui = { route: (location.hash.slice(1) || 'inicio'), ym: C.ymOf(), filtro: 'todos', modoSel: false, sel: new Set() };
// Selección de pagos para sumar (§4): vive aquí y no en el DOM, para sobrevivir a los repintados por datos.
// Solo es un cálculo visual: no registra pagos ni escribe nada. Se descarta al cambiar de pantalla o de mes.
const descartarSel = () => { ui.modoSel = false; ui.sel.clear(); olvidarSel(); };
const olvidarSel = () => { cifras.delete('selTot'); cifras.delete('selDesp'); };
// Región viva fija, fuera de lo que se repinta, para anunciar cambios a los lectores de pantalla.
function anunciar(txt) {
  let vivo = document.getElementById('anuncio');
  if (!vivo) { vivo = document.createElement('p'); vivo.id = 'anuncio'; vivo.className = 'sr-only'; vivo.setAttribute('aria-live', 'polite'); document.body.appendChild(vivo); }
  vivo.textContent = txt;
}
let pendingRender = false;

// v3: animación de entrada. Se retira cuando terminó (≈1,4 s) y los datos están listos (máx. 4 s).
(() => {
  const el = document.getElementById('intro'); if (!el) return;
  const t0 = Date.now(); let hecho = false;
  const quitar = () => { if (hecho) return; hecho = true; el.classList.add('out'); setTimeout(() => el.remove(), 400); };
  const revisar = () => { if (state.ready && Date.now() - t0 >= 1400) quitar(); };
  const iv = setInterval(() => { revisar(); if (hecho) clearInterval(iv); }, 100);
  setTimeout(() => { quitar(); clearInterval(iv); }, 4000);
})();

const hoy = () => new Date().toLocaleDateString('en-CA');
const yo = () => state.user?.uid;
const novSinLeer = () => state.novedades.filter((n) => n.ts > (state.perfil?.vistoHasta || 0) && n.autor !== yo()).length;
const alertas = () => (state.config ? C.alertasPago(state) : []);
const sinLeer = () => novSinLeer() + alertas().length;
const catDe = (id) => C.categorias(state).find((c) => c.id === id) || { nombre: 'Otros', color: '#8A8F98' };
const nombreConcepto = (id) => C.concepto(state, id)?.nombre || 'Sin concepto';

// Escape cierra el modo selección (si no hay una hoja abierta, que se cierra primero).
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || e.defaultPrevented || !ui.modoSel || document.querySelector('.sheet-wrap')) return;
  descartarSel(); render(); $('#sel-modo')?.focus({ preventScroll: true }); anunciar('Selección cerrada.');
});
window.addEventListener('hashchange', () => { ui.route = location.hash.slice(1) || 'inicio'; descartarSel(); if (ui.route !== 'respaldo') ui.respaldo = null; render(); window.scrollTo(0, 0); });
document.addEventListener('focusout', () => setTimeout(() => { if (pendingRender && !editing()) render(); }, 50));
const editing = () => document.activeElement?.matches?.('#app input, #app select, #app textarea');
const go = (r) => { location.hash = r; };

// Firestore guarda primero en el teléfono y lo sube cuando hay conexión; su promesa solo se resuelve cuando
// el servidor confirma (sin red, puede tardar horas). Por eso el aviso sale enseguida y no la espera.
// La novedad para el otro se emite junto con el cambio (no después de la confirmación), así ambos
// quedan en la misma cola del teléfono y no se pierde si la app se cierra antes de reconectar.
const errorNube = (e) => toast(`No se pudo guardar en la nube${e?.code === 'permission-denied' ? ': tu cuenta no tiene permiso' : ''}. Revisa que el cambio aparezca.`, 6000);
function guardado(promesas, msg = 'Guardado') {
  if (navigator.onLine) toast(msg);
  else toast(`${msg} en el teléfono. Se sincroniza al volver la conexión.`, 4000);
  Promise.all([].concat(promesas)).catch(errorNube);
}

// ------------------------------------------------------------------ shell
function render() {
  if (editing()) { pendingRender = true; return; }
  pendingRender = false;
  if (!state.ready) { app.innerHTML = `<div class="splash"><div class="logo-mark">${logo(56)}</div></div>`; return; }
  if (!state.user || (state.authError && !state.config)) { app.innerHTML = viewLogin(); bindLogin(); return; }
  if (!state.config) { app.innerHTML = viewVacio(); bindVacio(); return; }
  const views = { inicio: viewInicio, plan: viewPlan, movs: viewMovs, deudas: viewDeudas, mas: viewMas, reporte: viewReporte, novedades: viewNovedades, conceptos: viewConceptos, metas: viewMetas, respaldo: viewRespaldo, estadisticas: viewEstadisticas };
  const v = views[ui.route] || viewInicio;
  const tab = ['inicio', 'plan', 'movs', 'deudas'].includes(ui.route) ? ui.route : 'mas';
  // Animaciones (§5): la entrada corre solo al cambiar de pantalla o de mes. Un repintado por datos
  // (Firestore, el otro teléfono) nace ya en su estado final, sin animar.
  const entra = render.last !== ui.route + ui.ym, soloMes = entra && render.last?.startsWith(ui.route) && render.last.length === (ui.route + ui.ym).length;
  const y = entra ? 0 : window.scrollY; render.last = ui.route + ui.ym;
  const cuerpo = v();
  app.innerHTML = `<main class="view view-${ui.route}${ui.modoSel && ui.route === 'inicio' ? ' con-sel' : ''}${entra && mueve() ? ` anima${soloMes ? ' anima-mes' : ''}` : ''}">${cuerpo}</main>${ui.route === 'reporte' ? '' : navBar(tab)}`;
  $('#fab')?.addEventListener('click', () => movSheet());
  bind[ui.route]?.();
  bindComunes();
  if (y) window.scrollTo(0, y);
  movimiento(entra, tab);
}

// ------------------------------------------------------------------ movimiento (§5)
const mueve = () => !matchMedia('(prefers-reduced-motion: reduce)').matches;
const cifras = new Map(); // clave → último valor mostrado (los contadores van del anterior al nuevo)
const cuentasEnCurso = new Map(); // clave → { desde, hasta, t0, dur }: sigue aunque llegue otro repintado
const filasVistas = new Map(); // pantalla+mes → ids de filas ya mostradas
const filasNuevas = new Map(); // id → momento en que llegó (para no cortar su fundido si se repinta)
let tabX = null;
function movimiento(entra, tab) {
  const anima = mueve();
  // Contadores: solo de un valor anterior a uno nuevo; nunca desde cero. El texto accesible es el final.
  app.querySelectorAll('[data-cuenta]').forEach((el) => {
    const k = el.dataset.cuenta, v = +el.dataset.v, prev = cifras.get(k), ahora = performance.now();
    cifras.set(k, v);
    let c = cuentasEnCurso.get(k);
    if (c && (c.hasta !== v || ahora - c.t0 >= c.dur)) { cuentasEnCurso.delete(k); c = null; }
    if (!anima) return;
    if (!c) {
      if (prev === undefined || prev === v) return;
      c = { desde: prev, hasta: v, t0: ahora, dur: +(el.dataset.dur || 600) }; cuentasEnCurso.set(k, c);
    }
    const fmt = el.dataset.fmt === 'rotulo' ? rotulo : money, { desde, hasta, t0, dur } = c;
    const pinta = (t) => { const q = Math.max(0, Math.min(1, (t - t0) / dur)), e = 1 - (1 - q) ** 3; el.innerHTML = fmt(q < 1 ? Math.round(desde + (hasta - desde) * e) : hasta); return q < 1; };
    pinta(ahora);
    const paso = (t) => { if (el.isConnected && pinta(t)) requestAnimationFrame(paso); };
    requestAnimationFrame(paso);
  });
  // Filas nuevas que llegan por datos entran con un fundido; al entrar a la pantalla solo se registran.
  const clave = ui.route + ui.ym, ids = [...app.querySelectorAll('[data-mov], [data-pagar], [data-sel]')].map((el) => [el, el.dataset.mov || el.dataset.sel || `${el.dataset.ym}|${el.dataset.pagar}`]);
  const antes = filasVistas.get(clave);
  const t = performance.now();
  if (anima && antes && !entra) ids.forEach(([, id]) => { if (!antes.has(id)) filasNuevas.set(id, t); });
  ids.forEach(([el, id]) => {
    const t0 = filasNuevas.get(id); if (t0 === undefined) return;
    if (t - t0 > 400) { filasNuevas.delete(id); return; }
    el.classList.add('nueva'); el.style.animationDelay = `${-(t - t0)}ms`; // continúa donde iba
  });
  filasVistas.set(clave, new Set(ids.map(([, id]) => id)));
  // Gráficos y barras: crecen una vez, al entrar en pantalla, solo si se llegó a esta pantalla o mes.
  if (anima && entra && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (!e.isIntersecting) return;
      e.target.classList.replace('g-espera', 'g-ve'); io.unobserve(e.target);
    }), { threshold: 0.25 });
    app.querySelectorAll('.view > *, .view > div > *').forEach((el) => {
      if (el.querySelector('svg, .meter, .bar, .ini-avance, .ini-bar, .ini-tend-bars, .est-barra, .est-rep-b, .est-fondo-b, .est-dane-b, .est-carga-b, .est-det-bar')) { el.classList.add('g-espera'); io.observe(el); }
    });
  }
  // Pestaña activa: el indicador se desliza desde la pestaña anterior.
  const nav = app.querySelector('.tabbar'), ic = nav?.querySelector('a.on .ic');
  if (!nav || !ic) { tabX = null; return; }
  const ind = document.createElement('i'); ind.className = 'tab-ind'; ind.setAttribute('aria-hidden', 'true');
  const pon = () => { const n = nav.getBoundingClientRect(), r = ic.getBoundingClientRect(); Object.assign(ind.style, { left: `${r.left - n.left}px`, top: `${r.top - n.top}px` }); return r.left - n.left; };
  nav.prepend(ind); nav.classList.add('con-ind');
  const x = pon();
  if (anima && tabX !== null && tabX !== x) ind.animate([{ transform: `translateX(${tabX - x}px)` }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.22,.8,.2,1)' });
  tabX = x;
}
window.addEventListener('resize', () => { const nav = app.querySelector('.tabbar'), ind = nav?.querySelector('.tab-ind'), ic = nav?.querySelector('a.on .ic'); if (ind && ic) { const n = nav.getBoundingClientRect(), r = ic.getBoundingClientRect(); ind.style.left = `${r.left - n.left}px`; ind.style.top = `${r.top - n.top}px`; tabX = r.left - n.left; } });

const logo = (s = 32) => `<svg width="${s}" height="${s}" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="30" fill="#15302A" stroke="#27483F" stroke-width="1.5"/><path d="M15 36c4 9 30 9 34 0" fill="none" stroke="#E7C873" stroke-width="4" stroke-linecap="round"/><path d="M19 30c5 5 21 5 26 0" fill="none" stroke="#A8B7AF" stroke-width="3.4" stroke-linecap="round"/><circle cx="27" cy="25" r="4.2" fill="#F3EFE6"/><circle cx="37" cy="25" r="4.2" fill="#F3EFE6"/></svg>`;

// El + va dentro de la barra, al centro: nunca flota sobre montos.
function navBar(active) {
  const it = [['inicio', 'home', 'Inicio'], ['plan', 'plan', 'Plan'], ['movs', 'list', 'Movimientos'], ['deudas', 'debt', 'Deudas'], ['mas', 'more', 'Más']];
  const tab = ([r, i, t]) => `<a href="#${r}" class="${active === r ? 'on' : ''}" ${active === r ? 'aria-current="page"' : ''}>${icon(i, 22)}<span>${t}</span>${r === 'mas' && sinLeer() ? '<i class="dot"></i>' : ''}</a>`;
  return `<nav class="tabbar">${it.slice(0, 2).map(tab).join('')}<button class="fab" id="fab" aria-label="Registrar movimiento">${icon('plus', 26)}</button>${it.slice(2).map(tab).join('')}</nav>`;
}

// banda: el encabezado va pintado en añil a todo lo ancho; tras: lo que cuelga del borde de la banda.
function header(title, { back, month = false, extra = '', banda = false, tras = '' } = {}) {
  const n = sinLeer();
  const h = `<header class="top">
    ${back ? `<a class="icon-btn" href="#${back}" aria-label="Volver">${icon('left')}</a>` : ''}
    <h1>${title}</h1>
    <div class="top-act">${extra}<a class="icon-btn bell" href="#novedades" aria-label="Novedades${n ? `, ${n} sin leer` : ''}">${icon('bell')}${n ? `<b>${n}</b>` : ''}</a></div>
  </header>${month ? monthNav() : ''}`;
  return banda ? `<div class="banda${tras ? ' banda-letrero' : ''}">${h}${tras}</div>` : h + tras;
}
function monthNav() {
  return `<div class="month-nav"><button class="icon-btn" data-mes="-1" aria-label="Mes anterior">${icon('left')}</button>
    <button class="month-label" data-mes="0">${C.mesLargo(ui.ym)}${ui.ym === C.ymOf() ? '<small>Mes actual</small>' : ''}</button>
    <button class="icon-btn" data-mes="1" aria-label="Mes siguiente">${icon('right')}</button></div>`;
}
function bindComunes() {
  app.querySelectorAll('[data-mes]').forEach((b) => b.onclick = () => { const d = +b.dataset.mes, ym = d ? C.addMonths(ui.ym, d) : C.ymOf(); if (ym !== ui.ym) descartarSel(); ui.ym = ym; render(); });
  app.querySelectorAll('[data-go]').forEach((b) => b.onclick = () => go(b.dataset.go));
}

// ------------------------------------------------------------------ login
function viewLogin() {
  return `<section class="login">
    <div class="login-mark">${logo(72)}</div>
    <h1 class="brand">Nido</h1>
    <p class="muted">Finanzas del hogar · ${esc(state.config?.hogar || 'Rojas Álvarez')}</p>
    ${state.authError ? `<p class="err" role="alert">${icon('alert', 18)} ${esc(state.authError)}</p>` : ''}
    <button class="btn primary big" id="login"><svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg> ${state.user ? 'Usar otra cuenta' : 'Entrar con Google'}</button>
    <p class="fine">${icon('shield', 14)} Solo las cuentas del hogar pueden entrar.</p>
  </section>`;
}
function bindLogin() {
  $('#login').onclick = async () => {
    try { if (state.user) await db.logout(); await db.login(); } catch (e) { state.authError = e.message; render(); }
  };
}

// Base vacía: carga inicial desde el archivo de datos (se usa una sola vez)
function viewVacio() {
  return `<section class="login"><div class="login-mark">${logo(56)}</div><h1 class="brand" style="font-size:28px">Bienvenidos a Nido</h1>
    <p class="muted">El hogar aún no tiene datos. Carga el archivo <b>nido-datos.json</b> para empezar.</p>
    <label class="btn primary big" style="background:var(--brand);color:#fff">Cargar datos iniciales<input type="file" id="seed" accept=".json,application/json" hidden></label>
    <p class="fine">${esc(state.user.email)}</p></section>`;
}
function bindVacio() {
  $('#seed').onchange = async (e) => {
    try { const seed = JSON.parse(await e.target.files[0].text()); const n = await db.importar(seed); toast(`Datos cargados (${n} registros)`); }
    catch (err) { toast('No se pudo cargar: ' + err.message); }
  };
}

// ------------------------------------------------------------------ inicio
// Orden por urgencia: disponible → pagos → últimos movimientos → plan vs. real → fondo y deudas.
function viewInicio() {
  const r = C.resumenMes(state, ui.ym);
  const nombre = (state.user.displayName || '').split(' ')[0];
  const recientes = [...r.movs].sort((a, b) => (b.fecha + b.ts).localeCompare(a.fecha + a.ts)).slice(0, 4);
  return `<div class="banda banda-ini">${header(`Hola, ${esc(nombre)}`)}
  ${mesInicio()}
  <section class="ini-resumen">
    <h2 class="ini-label">Disponible del mes</h2>
    <p class="ini-num${r.disponible < 0 ? ' neg' : ''}${money(r.disponible).length > 10 ? ' largo' : ''}">${cuenta('disp', r.disponible, 'rotulo')}</p>
    <dl class="ini-resta">
      <div><dt>Ingresos</dt><dd>${cuenta('ing', r.ingresoReal)}</dd></div>
      <span class="ini-menos" aria-hidden="true">−</span>
      <div><dt>Gastado</dt><dd>${cuenta('gas', r.totalReal)}</dd></div>
    </dl>
  </section></div>

  ${tendenciaInicio()}
  ${proximosPagos()}
  ${avisoRespaldo()}

  <h2 class="sec">Últimos movimientos <a href="#movs" class="link">Ver todos</a></h2>
  <section class="card list">${recientes.length ? recientes.map(movItem).join('') : `<p class="empty">Aún no hay movimientos este mes. Toca <b>+</b> para registrar el primero.</p>`}</section>

  ${planVsReal(r)}
  ${fondoYDeudas()}`;
}
// Tarjeta Tendencia: margen de los últimos meses cerrados, con enlace a Estadísticas. Solo con 3 meses o más.
function tendenciaInicio() {
  if (ui.ym !== C.ymOf()) return ''; // la serie es la de hoy: en otro mes confundiría
  // Un mes con gastos y sin ingresos se muestra con la etiqueta "sin ingresos" (no tiene margen que calcular).
  const todos = C.margenMensual(C.serieMensual(state, 5)), ms = todos.filter((m) => m.margen !== null);
  if (todos.length < 3 || !ms.length) return '';
  const u = todos[todos.length - 1], max = Math.max(...ms.map((m) => Math.abs(m.margen))) || 1;
  const v = (x) => pct1(x).replace('\u00a0%', '');
  const hayNeg = ms.some((m) => m.margen < 0), prom = ms.reduce((a, m) => a + m.margen, 0) / ms.length;
  const mesU = mesNom(u.ym), nM = `${ms.length}\u00a0meses${ms.length < todos.length ? ' con ingresos' : ''}`;
  const lee = u.margen === null ? `En ${mesU.toLowerCase()} no se registraron ingresos: se gastaron ${money(u.gasto)}.`
    : u.margen < 0 ? `En ${mesU.toLowerCase()} se gastó más de lo que entró.`
    : u.margen >= Math.max(...ms.map((m) => m.margen)) ? `${mesU} cerró con el mejor margen de ${nM}.`
    : u.margen <= Math.min(...ms.map((m) => m.margen)) ? `${mesU} cerró con el margen más bajo de ${nM}.`
    : `${mesU} cerró ${u.margen >= prom ? 'por encima' : 'por debajo'} de tu promedio de ${nM} (${pct1(prom)}).`;
  return `<section class="card ini-tend">
    <div class="ini-tend-top"><h2>Tu margen de los últimos ${todos.length}\u00a0meses</h2>${u.margen === null ? '' : `<b>${pct1(u.margen)}</b>`}</div>
    <div class="ini-tend-bars${hayNeg ? ' con-neg' : ''}" role="img" aria-label="Margen por mes: ${todos.map((m) => `${mesNom(m.ym)} ${m.margen === null ? 'sin ingresos' : pct1(m.margen)}`).join(', ')}">${todos.map((m) => `<div class="${m === u ? 'ult' : ''}${m.margen < 0 ? ' neg' : ''}"><span class="arriba">${m.margen === null ? '<small class="sin">sin<br>ingresos</small>' : m.margen >= 0 ? `<small>${v(m.margen)}</small><i style="height:${Math.max(4, m.margen / max * 30)}px"></i>` : ''}</span><span class="abajo">${m.margen < 0 ? `<i style="height:${Math.max(4, -m.margen / max * 30)}px"></i><small>${v(m.margen)}</small>` : ''}</span><span class="mes">${mes3(m.ym)}</span></div>`).join('')}</div>
    <p>${lee} <a class="link" href="#estadisticas">Ver estadísticas ›</a></p>
  </section>`;
}
// Monto rotulado como en un letrero de tienda: el signo $ va pequeño y arriba.
const rotulo = (n) => money(n).replace(/^(−?)\$/, '$1<span class="ini-sig">$</span>');
// Cifra que puede animarse: el lector de pantalla lee siempre el valor final; lo que se anima es la copia visible.
const cuenta = (k, v, fmt = '', dur = 0) => `<span class="sr-only">${money(v)}</span><span aria-hidden="true" data-cuenta="${k}" data-v="${Math.round(v || 0)}"${fmt ? ` data-fmt="${fmt}"` : ''}${dur ? ` data-dur="${dur}"` : ''}>${fmt === 'rotulo' ? rotulo(v) : money(v)}</span>`;
// Selector de mes compacto: el nombre del mes vuelve al mes actual, como antes.
function mesInicio() {
  return `<div class="ini-mes">
    <button class="ini-mes-txt" data-mes="0">${C.mesLargo(ui.ym)}</button>
    ${ui.ym === C.ymOf() ? '<span class="ini-mes-tag">Mes actual</span>' : ''}
    <button class="icon-btn" data-mes="-1" aria-label="Mes anterior">${icon('left', 18)}</button>
    <button class="icon-btn" data-mes="1" aria-label="Mes siguiente">${icon('right', 18)}</button>
  </div>`;
}
// Plan vs. real por categoría; debajo de cada una, sus conceptos por encima del plan (los mismos 3 de mayor exceso que antes).
function planVsReal(r) {
  const avance = r.totalPlan ? r.totalReal / r.totalPlan : 0;
  const excesos = Object.entries(r.real).map(([id, v]) => ({ id, v, p: +r.plan[id] || 0 })).filter((x) => x.v > x.p).sort((a, b) => (b.v - b.p) - (a.v - a.p)).slice(0, 3);
  const cats = C.categorias(state);
  const catDeConcepto = (id) => C.concepto(state, id)?.categoria || 'otros';
  const sinCat = excesos.filter((x) => !cats.some((c) => c.id === catDeConcepto(x.id)));
  const excItem = (x) => `<li>${icon('up', 14)}<span class="ini-exc-n"><b>${esc(nombreConcepto(x.id))}</b><small>Plan ${money(x.p)}</small></span><span class="num bad">+${money(x.v - x.p)}</span></li>`;
  const excLista = (xs) => (xs.length ? `<ul class="ini-exc" aria-label="Por encima del plan">${xs.map(excItem).join('')}</ul>` : '');
  return `<h2 class="sec">Plan vs. real</h2>
  <section class="card ini-plan">
    <div class="ini-plan-top">
      <div><span>Planeado</span><b>${money(r.totalPlan)}</b></div>
      <div><span>Balance planeado</span><b>${money(r.balancePlan)}</b></div>
    </div>
    <div class="ini-avance"><span style="width:${Math.min(100, avance * 100)}%"></span></div>
    <p class="ini-avance-cap">${pct(avance)} del plan ejecutado</p>
    <div class="ini-cats">${cats.map((c) => catFila(c, r.porCat[c.id] || { plan: 0, real: 0 }, excLista(excesos.filter((x) => catDeConcepto(x.id) === c.id)))).join('')}
      ${sinCat.length ? `<div class="ini-cat">${excLista(sinCat)}</div>` : ''}</div>
  </section>`;
}
// La barra llega hasta el plan en el color de la categoría; lo que se pasa va aparte, en rojo, después de un corte.
function catFila(c, x, exc) {
  const over = x.plan > 0 && x.real > x.plan;
  const base = over ? x.real : x.plan;
  const lleno = over ? x.plan / base : x.plan ? x.real / x.plan : x.real ? 1 : 0;
  return `<div class="ini-cat">
    <div class="ini-cat-top"><span class="chip-dot" style="background:${c.color}"></span><b>${esc(c.nombre)}</b>
      <span class="ini-cat-n"><b class="num">${money(x.real)}</b><small>plan ${money(x.plan)}</small></span></div>
    <div class="ini-bar" role="img" aria-label="${pct(x.plan ? x.real / x.plan : 0)} del plan"><span style="width:${lleno * 100}%;background:${c.color}"></span>${over ? `<span class="ini-bar-exc" style="width:${(1 - lleno) * 100}%"></span>` : ''}</div>
    ${exc}
  </div>`;
}
function fondoYDeudas() {
  const f = C.fondo(state), d = C.deudas(state);
  return `<section class="card list ini-fd">
    <button class="li" data-go="deudas"><span class="li-ic plain">${icon('piggy', 18)}</span>
      <div class="li-main"><b>Fondo</b><div class="meter thin"><span style="width:${f.niveles[0].pct * 100}%"></span></div><small>${pct(f.niveles[0].pct)} del fondo semilla</small></div>
      <span class="num">${money(f.saldo)}</span>${icon('right', 16)}</button>
    <button class="li" data-go="deudas"><span class="li-ic plain">${icon('debt', 18)}</span>
      <div class="li-main"><b>Deudas</b><small class="sem ${d.semaforo.cls}"><i class="ini-dot" aria-hidden="true"></i>${d.semaforo.txt} · ${pct(d.nivel)} en cuotas</small></div>
      <span class="num">${money(d.total)}</span>${icon('right', 16)}</button>
  </section>`;
}
const bind = {};
bind.inicio = () => { bindMovItems(); bindPagos(); bindSel(); };
function bindSel() {
  const decir = () => { const r = app.querySelector('.sel-barra'); if (r) anunciar([...r.querySelectorAll('.sel-top span, .sel-tot, .sel-desp, .sel-aviso')].map((x) => [...x.childNodes].map((c) => c.textContent.trim()).filter(Boolean).join(': ')).join('. ')); };
  $('#sel-modo') && ($('#sel-modo').onclick = () => {
    // Cancelar sale del modo y borra la selección; Limpiar la borra sin salir.
    if (ui.modoSel) descartarSel(); else ui.modoSel = ui.selAbre = true;
    render(); $('#sel-modo')?.focus({ preventScroll: true });
    // Al entrar, la lista sube hasta el encabezado para que la barra no la tape.
    if (ui.modoSel) app.querySelector('.ini-pagos-h')?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); anunciar(ui.modoSel ? 'Modo selección. Toca los pagos para sumarlos.' : 'Selección cerrada.'); });
  app.querySelectorAll('[data-sel]').forEach((b) => b.onclick = () => {
    const k = b.dataset.sel; ui.sel.has(k) ? ui.sel.delete(k) : ui.sel.add(k); ui.selMarca = ui.sel.has(k) ? k : null; render(); ui.selMarca = null;
    app.querySelector(`[data-sel="${k}"]`)?.focus({ preventScroll: true }); decir();
  });
  $('#sel-limpiar') && ($('#sel-limpiar').onclick = () => { ui.sel.clear(); render(); (app.querySelector('[data-sel]') || $('#sel-modo'))?.focus({ preventScroll: true }); decir(); });
}

function movItem(m) {
  const ing = m.tipo === 'ingreso';
  const c = ing ? { color: 'var(--ok)' } : catDe(C.concepto(state, m.conceptoId)?.categoria);
  const d = new Date(m.fecha + 'T12:00');
  return `<button class="li mov" data-mov="${m.id}">
    <span class="li-ic" style="--c:${c.color}">${ing ? icon('down', 16) : `<i class="chip-dot" style="background:${c.color}"></i>`}</span>
    <div class="li-main"><b>${esc(ing ? (m.nota || 'Ingreso extra') : nombreConcepto(m.conceptoId))}</b>
    <small>${d.toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })}${m.autor && m.autor !== 'Excel' ? ` · ${esc(m.autor)}` : ''}${!ing && m.nota ? ` · ${esc(m.nota)}` : ''}</small></div>
    <span class="num ${ing ? 'ok' : ''}">${ing ? '+' : ''}${money(m.monto)}</span></button>`;
}
function bindMovItems() { app.querySelectorAll('[data-mov]').forEach((b) => b.onclick = () => movSheet(state.movimientos.find((m) => m.id === b.dataset.mov))); }

// Botones de las hojas: Cancelar y Guardar siempre; Eliminar aparte, debajo, solo al editar.
const botonesHoja = (okId, delId = '', delTxt = 'Eliminar') => `<div class="row-btns"><button class="btn ghost" data-close>Cancelar</button><button class="btn primary" id="${okId}">${icon('check', 18)} Guardar</button></div>${delId ? `<button class="btn ghost danger-t del-hoja" id="${delId}">${icon('trash', 18)} ${delTxt}</button>` : ''}`;

// ------------------------------------------------------------------ registrar movimiento
function movSheet(mov, preset = {}, titulo = '') {
  const nuevo = !mov;
  mov = mov || { tipo: 'gasto', fecha: ui.ym === C.ymOf() ? hoy() : `${ui.ym}-01`, monto: 0, conceptoId: '', ...preset };
  const cats = C.categorias(state);
  const opts = cats.map((c) => `<optgroup label="${esc(c.nombre)}">${C.conceptosActivos(state).filter((x) => x.categoria === c.id).map((x) => `<option value="${x.id}" ${x.id === mov.conceptoId ? 'selected' : ''}>${esc(x.nombre)}</option>`).join('')}</optgroup>`).join('');
  sheet(`<h3 class="sheet-title">${esc(titulo) || (nuevo ? 'Registrar' : 'Editar movimiento')}</h3>
    <div class="seg" role="tablist"><button role="tab" data-t="gasto" class="${mov.tipo === 'gasto' ? 'on' : ''}">Gasto o pago</button><button role="tab" data-t="ingreso" class="${mov.tipo === 'ingreso' ? 'on' : ''}">Ingreso extra</button></div>
    <label class="amount"><span>$</span><input id="m-monto" inputmode="numeric" autocomplete="off" placeholder="0" value="${fmtInput(mov.monto)}" aria-label="Valor"></label>
    <div class="f only-gasto"><label for="m-con">Concepto</label><select id="m-con"><option value="">Elige un concepto…</option>${opts}</select><small id="m-hint" class="hint"></small></div>
    <div class="f"><label for="m-nota" id="m-nota-l">Nota (opcional)</label><input id="m-nota" value="${esc(mov.nota && mov.nota !== 'Importado del Excel' ? mov.nota : mov.nota || '')}" placeholder="Ej: Éxito, quincena…"></div>
    <div class="f"><label for="m-fecha">Fecha</label><input id="m-fecha" type="date" value="${mov.fecha}"></div>
    ${botonesHoja('m-ok', nuevo ? '' : 'm-del', 'Eliminar movimiento')}`,
  { onMount: (el, close) => {
    let tipo = mov.tipo;
    const monto = $('#m-monto', el), con = $('#m-con', el), hint = $('#m-hint', el);
    moneyInput(monto);
    const setTipo = (t) => { tipo = t; el.querySelectorAll('.seg button').forEach((b) => b.classList.toggle('on', b.dataset.t === t)); el.classList.toggle('is-ingreso', t === 'ingreso'); $('#m-nota-l', el).textContent = t === 'ingreso' ? 'Descripción' : 'Nota (opcional)'; $('#m-nota', el).placeholder = t === 'ingreso' ? 'Ej: Prima, cesantías, bono…' : 'Ej: Éxito, quincena…'; };
    el.querySelectorAll('.seg button').forEach((b) => b.onclick = () => setTipo(b.dataset.t));
    setTipo(tipo);
    const upHint = () => {
      const id = con.value; if (!id) { hint.textContent = ''; return; }
      const ym = ($('#m-fecha', el).value || hoy()).slice(0, 7); const r = C.resumenMes(state, ym);
      const p = +r.plan[id] || 0, v = (r.real[id] || 0) - (!nuevo && mov.conceptoId === id && mov.mes === ym ? mov.monto : 0);
      hint.innerHTML = `Plan ${C.mesCorto(ym)}: <b>${money(p)}</b> · llevan <b>${money(v)}</b>${p ? ` · quedan <b>${money(p - v)}</b>` : ''}`;
    };
    con.onchange = upHint; $('#m-fecha', el).onchange = upHint; upHint();
    if (nuevo) setTimeout(() => monto.focus(), 250);
    $('#m-ok', el).onclick = async () => {
      const v = parseMonto(monto.value), fecha = $('#m-fecha', el).value || hoy(), nota = $('#m-nota', el).value.trim();
      if (!v) { monto.focus(); toast('Escribe el valor'); return; }
      if (tipo === 'gasto' && !con.value) { con.focus(); toast('Elige el concepto'); return; }
      const data = { ...(nuevo ? {} : { id: mov.id, ts: mov.ts, autor: mov.autor }), tipo, monto: v, fecha, mes: fecha.slice(0, 7), nota, conceptoId: tipo === 'gasto' ? con.value : '' };
      close();
      const que = tipo === 'gasto' ? nombreConcepto(con.value) : (nota || 'ingreso extra');
      const p = db.saveMov(data);
      guardado([p, db.novedad(`${nuevo ? 'registró' : 'editó'} ${money(v)} en ${que}${tipo === 'ingreso' ? ' (ingreso)' : ''}`)], nuevo ? 'Movimiento guardado' : 'Cambios guardados');
    };
    $('#m-del', el) && ($('#m-del', el).onclick = async () => {
      // Se confirma con la hoja abierta: si se cancela, lo escrito sigue ahí.
      if (!(await confirmar('¿Eliminar este movimiento?'))) return;
      close();
      const p = db.delMov(mov.id);
      guardado([p, db.novedad(`eliminó ${money(mov.monto)} de ${mov.tipo === 'gasto' ? nombreConcepto(mov.conceptoId) : (mov.nota || 'ingresos')}`)], 'Movimiento eliminado');
    });
  } });
}

// ------------------------------------------------------------------ fechas de pago (v2)
const fCorta = (f) => new Date(f + 'T12:00').toLocaleDateString('es-CO', { day: 'numeric', month: 'short' });
function textoEstado(e) {
  if (e.pagado) return e.manual && e.real < e.plan ? 'Pagado (marcado a mano)' : 'Pagado';
  if (!e.fecha) return '';
  if (e.dias === null) return `Paga el ${fCorta(e.fecha)}`;
  if (e.dias < 0) return `Venció el ${fCorta(e.fecha)} · hace\u00a0${-e.dias}\u00a0día${e.dias === -1 ? '' : 's'}`;
  if (e.dias === 0) return 'Vence hoy';
  if (e.dias === 1) return 'Vence mañana';
  return `Vence el ${fCorta(e.fecha)} · en\u00a0${e.dias}\u00a0días`;
}
const dotEstado = (e) => (e.color ? `<i class="sdot ${e.color}" aria-hidden="true"></i>` : '');
function planRow(x, r) {
  const e = C.estadoPago(state, ui.ym, x.id, r);
  const plan = +r.plan[x.id] || 0;
  const linea = [e.fecha || e.pagado ? dotEstado(e) + esc(textoEstado(e)) : plan ? '<span class="add-date">+ fecha de pago</span>' : '',
    r.real[x.id] ? `real ${money(r.real[x.id])}` : ''].filter(Boolean).join(' · ');
  return `<div class="pl-row ${e.color ? 'st-' + e.color : ''}">
    <button class="pl-name" data-pago="${x.id}" aria-label="${esc(x.nombre)}: fecha de pago y estado"><b>${esc(x.nombre)}</b>${linea ? `<small>${linea}</small>` : ''}</button>
    <input inputmode="numeric" data-plan="${x.id}" value="${fmtInput(plan)}" placeholder="0" aria-label="Plan ${esc(x.nombre)}"></div>`;
}
function alertaItem(a) {
  return `<button class="li alerta st-${a.color}" data-pagar="${a.id}" data-ym="${a.ym}">
    <span class="li-ic" style="--c:${a.color === 'rojo' ? 'var(--s-rojo)' : a.color === 'amarillo' ? 'var(--s-amarillo)' : 'var(--s-verde)'}">${icon(a.color === 'verde' ? 'bell' : 'alert', 16)}</span>
    <div class="li-main"><b>${esc(a.nombre)}</b><small>${dotEstado(a)}${esc(textoEstado(a))}</small></div>
    <span class="num">${money(a.falta)}</span></button>`;
}
function proximosPagos() {
  if (ui.ym !== C.ymOf()) return '';
  const r = C.resumenMes(state, ui.ym);
  const todos = C.conceptosActivos(state).map((c) => ({ ...C.estadoPago(state, ui.ym, c.id, r), nombre: c.nombre, ym: ui.ym })).filter((e) => e.fecha && e.plan > 0);
  const al = alertas();
  const verdes = todos.filter((e) => e.color === 'verde').sort((a, b) => a.dias - b.dias).slice(0, Math.max(0, 4 - al.length));
  if (!todos.length) return '';
  // Mismos pagos que antes; ahora separados en vencidos y por vencer, y el conteo es el de la lista.
  const lista = [...al, ...verdes];
  // Un pago que alguien ya pagó deja de estar en la lista: se quita también de la selección.
  const claves = new Set(lista.map(claveSel));
  ui.sel.forEach((k) => { if (!claves.has(k)) ui.sel.delete(k); });
  if (!lista.length) ui.modoSel = false;
  const grupo = (titulo, cls, items) => (items.length ? `<div class="ini-grupo ${cls}"><h3>${titulo}</h3>${items.map(pagoItem).join('')}</div>` : '');
  return `<h2 class="sec ini-pagos-h">Próximos pagos${lista.length ? ` <span class="sec-num">${lista.length} por pagar</span><button class="btn-sel" id="sel-modo">${ui.modoSel ? 'Cancelar' : 'Seleccionar'}</button>` : ''}</h2>
  <section class="card list ini-pagos${ui.modoSel ? ' en-sel' : ''}">${lista.length
    ? grupo('Vencidos', 'vencidos', lista.filter((e) => e.color === 'rojo')) + grupo('Por vencer', 'por-vencer', lista.filter((e) => e.color !== 'rojo'))
    : '<p class="empty">Todo al día. No hay pagos próximos este mes.</p>'}</section>
  ${ui.modoSel ? barraSel(lista) : ''}`;
}
const claveSel = (a) => `${a.ym}|${a.id}`;
function resumenSel(lista) {
  const elegidos = lista.filter((a) => ui.sel.has(claveSel(a)));
  const total = elegidos.reduce((t, a) => t + (a.falta || 0), 0);
  const despues = C.resumenMes(state, C.ymOf()).disponible - total;
  return { n: elegidos.length, total, despues };
}
// Barra fija sobre la barra inferior: cuántos, total a pagar y disponible después de pagar.
function barraSel(lista) {
  const { n, total, despues } = resumenSel(lista);
  const sube = ui.selAbre; ui.selAbre = false;
  return `<section class="sel-barra${sube ? ' sube' : ''}" aria-label="Suma de pagos seleccionados">
    <div class="sel-top"><span>${n ? `${n} seleccionado${n === 1 ? '' : 's'}` : 'Toca los pagos para sumarlos. No se registran.'}</span>${n ? '<button class="link" id="sel-limpiar">Limpiar</button>' : ''}</div>
    <div class="sel-tot${n ? '' : ' cero'}"><span>Total a pagar</span><b>${cuenta('selTot', total, '', 280)}</b></div>
    <div class="sel-desp${despues < 0 ? ' neg' : ''}"><span>Disponible después de pagar</span><b>${cuenta('selDesp', despues, '', 280)}</b></div>
    ${despues < 0 ? `<p class="sel-aviso">${icon('alert', 15)} No alcanza: faltan ${money(-despues)}.</p>` : ''}
  </section>`;
}
function pagoItem(a) {
  if (ui.modoSel) {
    const on = ui.sel.has(claveSel(a));
    const marca = on && ui.selMarca === claveSel(a);
    return `<button class="li ini-pago st-${a.color}${on ? ' elegido' : ''}${marca ? ' marca' : ''}" role="checkbox" aria-checked="${on}" data-sel="${claveSel(a)}" aria-label="${esc(a.nombre)}. ${esc(textoEstado(a))}. Faltan ${money(a.falta)}">
    <span class="casilla" aria-hidden="true">${icon('check', 18)}</span><span class="li-ic">${icon(a.color === 'rojo' ? 'alert' : 'clock', 16)}</span>
    <div class="li-main"><b>${esc(a.nombre)}</b><small>${dotEstado(a)}${esc(textoEstado(a))}</small></div>
    <span class="ini-falta"><small>Faltan</small><b class="num">${money(a.falta)}</b></span></button>`;
  }
  return `<button class="li ini-pago st-${a.color}" data-pagar="${a.id}" data-ym="${a.ym}" aria-label="Pagar ${esc(a.nombre)}. ${esc(textoEstado(a))}. Faltan ${money(a.falta)}">
    <span class="li-ic">${icon(a.color === 'rojo' ? 'alert' : 'clock', 16)}</span>
    <div class="li-main"><b>${esc(a.nombre)}</b><small>${dotEstado(a)}${esc(textoEstado(a))}</small></div>
    <span class="ini-falta"><small>Faltan</small><b class="num">${money(a.falta)}</b></span>${icon('right', 16)}</button>`;
}
function bindPagos() {
  app.querySelectorAll('[data-pagar]').forEach((b) => b.onclick = () => {
    const ym = b.dataset.ym, id = b.dataset.pagar, e = C.estadoPago(state, ym, id);
    movSheet(null, { conceptoId: id, monto: e.falta || e.plan, fecha: ym === C.ymOf() ? hoy() : C.fechaPago(state, ym, id) || `${ym}-01` }, `Pagar ${nombreConcepto(id)}`);
  });
}
function pagoSheet(id, ym) {
  const c = C.concepto(state, id), mes = state.meses[ym] || {};
  const e = C.estadoPago(state, ym, id);
  const diaMes = mes.diaPago?.[id];
  sheet(`<h3 class="sheet-title">${esc(c.nombre)}</h3>
    <p class="hint" style="margin:-8px 0 14px">${e.fecha || e.pagado ? dotEstado(e) + esc(textoEstado(e)) : 'Sin fecha de pago'}</p>
    <div class="f"><label for="p-dia">Día de pago (se repite cada mes)</label><input id="p-dia" type="number" inputmode="numeric" min="1" max="31" placeholder="Ej: 5" value="${c.diaPago || ''}"></div>
    <div class="f"><label for="p-mes">Solo en ${C.mesLargo(ym)} (opcional)</label><input id="p-mes" type="number" inputmode="numeric" min="1" max="31" placeholder="Igual que siempre" value="${diaMes ?? ''}"><small class="hint">Úsalo si este mes la fecha cambia.</small></div>
    <label class="check"><input type="checkbox" id="p-pag" ${mes.pagado?.[id] ? 'checked' : ''}><span>Marcar como pagado en ${C.mesLargo(ym)}<small>Se marca solo cuando lo registrado cubre lo planeado.</small></span></label>
    <div class="row-btns"><button class="btn ghost" data-close>Cancelar</button><button class="btn primary" id="p-ok">${icon('check', 18)} Guardar</button></div>`,
  { onMount: (el, close) => {
    $('#p-ok', el).onclick = async () => {
      const norm = (v) => { const n = parseInt(v, 10); return n >= 1 && n <= 31 ? n : null; };
      const dia = norm($('#p-dia', el).value), dm = norm($('#p-mes', el).value), pag = $('#p-pag', el).checked;
      close();
      const hay = (c.diaPago || null) !== dia || (diaMes ?? null) !== dm || !!mes.pagado?.[id] !== pag;
      if (!hay) return;
      const cambios = [];
      if ((c.diaPago || null) !== dia) cambios.push(dia ? `día de pago ${dia}` : 'sin fecha de pago');
      if ((diaMes ?? null) !== dm && dm) cambios.push(`día ${dm} solo en ${C.mesLargo(ym)}`);
      if (!!mes.pagado?.[id] !== pag) cambios.push(pag ? `marcado como pagado en ${C.mesLargo(ym)}` : `desmarcado como pagado en ${C.mesLargo(ym)}`);
      // Todo se emite sin esperar al servidor (sin conexión, un await dejaba los demás cambios sin enviar):
      // lo del concepto en su documento y lo del mes fusionado en una sola escritura.
      const ps = [];
      if ((c.diaPago || null) !== dia) ps.push(db.saveConcepto({ id, diaPago: dia }));
      const patchMes = {
        ...((diaMes ?? null) !== dm ? { diaPago: { [id]: dm } } : {}),
        ...(!!mes.pagado?.[id] !== pag ? { pagado: { [id]: pag } } : {}),
      };
      if (Object.keys(patchMes).length) ps.push(db.setMes(ym, patchMes));
      if (cambios.length) ps.push(db.novedad(`ajustó ${c.nombre}: ${cambios.join(', ')}`));
      guardado(ps);
    };
  } });
}

// ------------------------------------------------------------------ plan
function viewPlan() {
  const r = C.resumenMes(state, ui.ym);
  const ing = r.mes.ingresos || {};
  const cats = C.categorias(state);
  const obj = state.config.objetivos || {};
  return `${header('Plan del mes', { month: true, banda: true, tras: `<section class="sum-strip card">
    <div><span>Ingresos</span><b>${short(r.ingresoPlan)}</b></div>
    <div><span>Egresos</span><b>${short(r.totalPlan)}</b></div>
    <div><span>Balance</span><b class="${r.balancePlan < 0 ? 'bad' : 'ok'}">${short(r.balancePlan)}</b></div>
  </section>` })}
  ${r.balancePlan < 0 ? `<p class="notice bad">${icon('alert', 16)} El plan supera los ingresos en ${money(-r.balancePlan)}.</p>` : ''}

  <h2 class="sec">Ingresos</h2>
  <section class="card form-list">
    ${incomeRow('daniel', 'Ingreso Daniel', ing.daniel)}
    ${incomeRow('angye', 'Ingreso Angye', ing.angye)}
    <label class="pl-row${+r.mes.extraPlan > 0 ? ' st-ingreso' : ''}"><span>Extra esperado <small>prima, cesantías</small></span><input inputmode="numeric" data-extra value="${fmtInput(r.mes.extraPlan)}" placeholder="0"></label>
    ${r.extraReal ? `<p class="pl-foot">Extras recibidos: <b>${money(r.extraReal)}</b></p>` : ''}
  </section>

  ${cats.map((c) => { const cs = C.conceptosActivos(state).filter((x) => x.categoria === c.id); const tot = r.porCat[c.id]?.plan || 0; return `
  <h2 class="sec"><span class="chip-dot" style="background:${c.color}"></span>${esc(c.nombre)} <span class="sec-num">${money(tot)} · ${pct(r.totalPlan ? tot / r.totalPlan : 0)}${obj[c.id] != null ? ` <small>(meta ${pct(obj[c.id])})</small>` : ''}</span></h2>
  <section class="card form-list">${cs.map((x) => `
    ${planRow(x, r)}`).join('') || '<p class="empty">Sin conceptos</p>'}
  </section>`; }).join('')}
  <div class="actions">
    <button class="btn ghost" id="copiar">${icon('copy', 18)} Copiar plan de ${C.mesCorto(C.addMonths(ui.ym, -1))}</button>
    <button class="btn ghost" data-go="conceptos">${icon('tag', 18)} Conceptos y categorías</button>
  </div>`;
}
const incomeRow = (k, label, v) => `<label class="pl-row${+v > 0 ? ' st-ingreso' : ''}"><span>${label}</span><input inputmode="numeric" data-ing="${k}" value="${fmtInput(+v || 0)}" placeholder="0"></label>`;
const avisoPlan = {};
function notiPlan(txt) { // una novedad por mes cada 10 minutos, para no llenar el historial
  const k = ui.ym + txt; if (avisoPlan[k] && Date.now() - avisoPlan[k] < 6e5) return null;
  avisoPlan[k] = Date.now(); return db.novedad(txt);
}
bind.plan = () => {
  const ym = ui.ym;
  app.querySelectorAll('[data-pago]').forEach((b) => b.onclick = () => pagoSheet(b.dataset.pago, ym));
  app.querySelectorAll('[data-plan],[data-ing],[data-extra]').forEach((inp) => {
    moneyInput(inp);
    inp.addEventListener('focus', () => inp.select());
    // Edición en línea: sin aviso de éxito en cada campo (como antes), pero sí de error si la nube lo rechaza.
    inp.addEventListener('change', () => {
      const v = parseMonto(inp.value);
      const ps = inp.dataset.plan ? [db.setMes(ym, { plan: { [inp.dataset.plan]: v } }), notiPlan(`actualizó el plan de ${C.mesLargo(ym)}`)]
        : inp.dataset.ing ? [db.setMes(ym, { ingresos: { [inp.dataset.ing]: v } }), db.novedad(`ajustó ${inp.dataset.ing === 'daniel' ? 'el ingreso de Daniel' : 'el ingreso de Angye'} de ${C.mesLargo(ym)} a ${money(v)}`)]
        : [db.setMes(ym, { extraPlan: v }), notiPlan(`actualizó el plan de ${C.mesLargo(ym)}`)];
      Promise.all(ps).catch(errorNube);
    });
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); const all = [...app.querySelectorAll('.pl-row input')]; all[all.indexOf(inp) + 1]?.focus(); } });
  });
  $('#copiar').onclick = async () => {
    const prev = C.addMonths(ym, -1), src = state.meses[prev];
    if (!src) { toast('El mes anterior no tiene plan'); return; }
    if (!(await confirmar(`¿Reemplazar el plan de ${C.mesLargo(ym)} con el de ${C.mesLargo(prev)}?`, 'Copiar'))) return;
    // Se emiten en orden sin esperar: Firestore aplica en ese mismo orden las escrituras de un teléfono.
    // Los ingresos van primero porque crean el documento del mes si no existe; así el reemplazo del plan
    // (un update) lo encuentra, también si todo se envía después de estar sin conexión.
    const sinIngresos = !state.meses[ym]?.ingresos || !Object.keys(state.meses[ym].ingresos).length;
    const ps = [];
    if (sinIngresos) ps.push(db.setMes(ym, { ingresos: { ...(src.ingresos || {}) } }));
    ps.push(db.replaceMesPlan(ym, { ...(src.plan || {}) }));
    ps.push(db.novedad(`copió el plan de ${C.mesLargo(prev)} a ${C.mesLargo(ym)}`));
    guardado(ps, 'Plan copiado');
  };
};

// ------------------------------------------------------------------ movimientos
function viewMovs() {
  const r = C.resumenMes(state, ui.ym);
  let list = r.movs;
  if (ui.filtro !== 'todos') list = list.filter((m) => m.tipo === ui.filtro);
  list = [...list].sort((a, b) => (b.fecha + (b.ts || 0)).localeCompare(a.fecha + (a.ts || 0)));
  const grupos = {};
  list.forEach((m) => (grupos[m.fecha] ||= []).push(m));
  return `${header('Movimientos', { month: true, banda: true, tras: `<section class="sum-strip card">
    <div><span>Gastado</span><b>${short(r.totalReal)}</b></div>
    <div><span>Ingresos extra</span><b${r.extraReal ? ' class="ok"' : ''}>${short(r.extraReal)}</b></div>
    <div><span>Registros</span><b>${r.movs.length}</b></div>
  </section>` })}
  <div class="chips" role="tablist">${[['todos', 'Todos'], ['gasto', 'Gastos'], ['ingreso', 'Ingresos']].map(([k, t]) => `<button role="tab" aria-selected="${ui.filtro === k}" data-f="${k}" class="${ui.filtro === k ? 'on' : ''}">${t}</button>`).join('')}</div>
  ${Object.keys(grupos).length ? Object.entries(grupos).map(([f, ms]) => `
    <h2 class="day">${new Date(f + 'T12:00').toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
    <section class="card list">${ms.map(movItem).join('')}</section>`).join('') : `<section class="card"><p class="empty">No hay movimientos en ${C.mesLargo(ui.ym)}.</p></section>`}`;
}
bind.movs = () => { bindMovItems(); app.querySelectorAll('[data-f]').forEach((b) => b.onclick = () => { ui.filtro = b.dataset.f; render(); }); };

// ------------------------------------------------------------------ deudas y fondo
function viewDeudas() {
  const d = C.deudas(state), f = C.fondo(state);
  return `${header('Deudas y fondo', { banda: true, tras: `<section class="card hero small">
    <p class="eyebrow">Deuda total pendiente</p>
    <p class="hero-num">${money(d.total)}</p>
    <div class="hero-grid two">
      <div><span>Cuotas al mes</span><b>${money(d.cuotas)}</b></div>
      <div><span>Endeudamiento</span><b class="sem ${d.semaforo.cls}"><i class="ini-dot" aria-hidden="true"></i>${pct(d.nivel)} · ${d.semaforo.txt}</b></div>
    </div>
    ${d.interes ? `<p class="meter-cap">Intereses estimados: ${money(d.interes)} al mes</p>` : ''}
  </section>` })}
  <h2 class="sec">Deudas <small class="muted">ordenadas por tasa</small></h2>
  <section class="card list">${d.lista.map((x) => `
    <button class="li debt" data-deuda="${x.id}">
      <div class="li-main"><b>${esc(x.nombre)} ${x.porConfirmar ? '<em class="tag warn">por confirmar</em>' : ''}${!x.porConfirmar && !x.saldoActual ? '<em class="tag ok">pagada</em>' : ''}</b>
        <small>${esc(x.tipo || '')}${x.tasa ? ` · ${(x.tasa * 100).toFixed(2).replace('.', ',')}% m.v.` : ' · sin interés'}${x.cuota ? ` · cuota ${short(x.cuota)}` : ''}${x.mesesRestantes ? ` · ~${x.mesesRestantes} meses` : ''}</small>
        ${x.saldoOriginal ? `<div class="meter thin" role="img" aria-label="${pct(x.pct)} pagado"><span style="width:${x.pct * 100}%"></span></div>` : ''}</div>
      <span class="num">${money(x.saldoActual)}</span></button>`).join('') || '<p class="empty">No hay deudas registradas.</p>'}
  </section>
  <div class="actions"><button class="btn ghost" id="nueva-deuda">${icon('plus', 18)} Agregar deuda</button></div>

  <h2 class="sec">Fondo de emergencia</h2>
  <section class="card">
    <div class="fondo-top"><div><p class="eyebrow">Saldo actual</p><p class="big-num">${money(f.saldo)}</p></div><div class="right"><p class="eyebrow">Cubre</p><p class="big-num">${f.meses.toFixed(1).replace('.', ',')} <small>meses</small></p></div></div>
    ${f.niveles.map((n) => `<div class="lvl"><div class="cat-top"><b>${n.nombre}</b><span class="num">${pct(n.pct)} <small>de ${short(n.meta)}</small></span></div><div class="bar" role="img" aria-label="${pct(n.pct)} de la meta"><span style="width:${n.pct * 100}%;background:var(--ok)"></span></div></div>`).join('')}
    <p class="fine">Los aportes se registran como gasto en el concepto <b>${esc(nombreConcepto(state.config.fondoConceptoId))}</b>.</p>
  </section>`;
}
bind.deudas = () => {
  app.querySelectorAll('[data-deuda]').forEach((b) => b.onclick = () => deudaSheet(C.deudas(state).lista.find((x) => x.id === b.dataset.deuda)));
  $('#nueva-deuda').onclick = () => deudaSheet();
};
function deudaSheet(d) {
  const nuevo = !d;
  d = d || { nombre: '', tipo: '', saldo: 0, saldoActual: 0, tasa: 0, cuota: 0, conceptoId: '' };
  const opts = C.conceptosActivos(state).map((x) => `<option value="${x.id}" ${x.id === d.conceptoId ? 'selected' : ''}>${esc(x.nombre)}</option>`).join('');
  sheet(`<h3 class="sheet-title">${nuevo ? 'Nueva deuda' : esc(d.nombre)}</h3>
    <div class="f"><label for="d-n">Nombre</label><input id="d-n" value="${esc(d.nombre)}"></div>
    <div class="f"><label for="d-s">Saldo pendiente hoy</label><input id="d-s" inputmode="numeric" value="${fmtInput(d.saldoActual)}" placeholder="0"></div>
    <div class="f2"><div class="f"><label for="d-t">Tasa % mensual</label><input id="d-t" inputmode="decimal" value="${String(+(d.tasa * 100).toFixed(3)).replace('.', ',')}"></div>
    <div class="f"><label for="d-c">Cuota mensual</label><input id="d-c" inputmode="numeric" value="${fmtInput(d.cuota)}" placeholder="0"></div></div>
    <div class="f"><label for="d-ti">Tipo</label><input id="d-ti" value="${esc(d.tipo || '')}" placeholder="Tarjeta, familiar, crédito…"></div>
    <div class="f"><label for="d-con">Los pagos se registran en</label><select id="d-con"><option value="">Elige el concepto…</option>${opts}</select><small class="hint">Cada pago a este concepto baja el saldo automáticamente.</small></div>
    ${botonesHoja('d-ok', nuevo ? '' : 'd-del', 'Eliminar deuda')}`,
  { onMount: (el, close) => {
    ['#d-s', '#d-c'].forEach((s) => moneyInput($(s, el)));
    $('#d-ok', el).onclick = async () => {
      const nombre = $('#d-n', el).value.trim(); if (!nombre) { toast('Escribe el nombre'); return; }
      const saldoNuevo = parseMonto($('#d-s', el).value);
      const cambioSaldo = nuevo || saldoNuevo !== d.saldoActual || d.porConfirmar;
      const data = { ...(nuevo ? {} : { id: d.id }), nombre, tipo: $('#d-ti', el).value.trim(), tasa: (parseFloat($('#d-t', el).value.replace(',', '.')) || 0) / 100, cuota: parseMonto($('#d-c', el).value), conceptoId: $('#d-con', el).value };
      // El saldo digitado es el de hoy: solo los pagos registrados después de este momento lo descuentan.
      if (cambioSaldo) Object.assign(data, { saldo: saldoNuevo, fechaSaldo: hoy(), saldoTs: Date.now(), saldoOriginal: Math.max(saldoNuevo, d.porConfirmar || nuevo ? 0 : +d.saldoOriginal || 0), porConfirmar: false });
      close();
      const p = db.saveDeuda(data);
      guardado([p, db.novedad(`${nuevo ? 'agregó la deuda' : 'actualizó la deuda'} ${nombre}${cambioSaldo ? ` (saldo ${money(saldoNuevo)})` : ''}`)], 'Deuda guardada');
    };
    $('#d-del', el) && ($('#d-del', el).onclick = async () => {
      if (!(await confirmar(`¿Eliminar la deuda ${d.nombre}?`))) return;
      close();
      const p = db.delDeuda(d.id);
      guardado([p, db.novedad(`eliminó la deuda ${d.nombre}`)], 'Deuda eliminada');
    });
  } });
}

// ------------------------------------------------------------------ más
function viewMas() {
  const n = sinLeer();
  const it = (r, i, t, s, badge = '') => `<a class="li" href="#${r}"><span class="li-ic plain">${icon(i, 20)}</span><div class="li-main"><b>${t}</b><small>${s}</small></div>${badge}${icon('right', 18)}</a>`;
  return `${header('Más', { banda: true })}
  <section class="card list">
    ${it('estadisticas', 'chart', 'Estadísticas', 'Tendencias de los últimos meses cerrados')}
    ${it('reporte', 'report', 'Reporte mensual', 'Resumen ejecutivo para guardar o enviar en PDF')}
    ${it('novedades', 'bell', 'Novedades', 'Lo que ha cambiado el otro', n ? `<b class="badge">${n}</b>` : '')}
    ${it('conceptos', 'tag', 'Conceptos y categorías', 'Crear, renombrar o eliminar')}
    ${it('metas', 'gear', 'Metas y reglas', 'Fondo de emergencia, distribución objetivo')}
    ${it('respaldo', 'archive', 'Respaldo y datos', `Descargar una copia · último: ${R.textoUltimo().toLowerCase()}`)}
  </section>
  <section class="card list">
    <div class="li"><span class="li-ic plain">${state.user.photoURL ? `<img src="${esc(state.user.photoURL)}" alt="" class="avatar" referrerpolicy="no-referrer">` : icon('shield', 20)}</span><div class="li-main"><b>${esc(state.user.displayName || '')}</b><small>${esc(state.user.email)}</small></div></div>
    <button class="li" id="salir"><span class="li-ic plain">${icon('logout', 20)}</span><div class="li-main"><b>Cerrar sesión</b></div></button>
  </section>
  <p class="fine center">Nido · Finanzas del hogar ${esc(state.config.hogar || '')}</p>`;
}
bind.mas = () => { $('#salir').onclick = () => db.logout(); };

// ------------------------------------------------------------------ respaldo (solo lectura)
// El resultado vive en ui.respaldo: render() repinta en cada snapshot y no debe borrarlo.
function avisoRespaldo() {
  if (!R.necesitaRespaldo()) return '';
  const d = R.diasDesde(R.ultimoRespaldo());
  return `<a class="aviso-resp" href="#respaldo">${icon('archive', 18)}<span>${d === null ? 'Aún no hay respaldo en este teléfono' : `Último respaldo hace ${d} días`}</span><b>Hacer uno ›</b></a>`;
}
function viewRespaldo() {
  const s = ui.respaldo || {};
  const nom = { 'hogar/principal': 'Configuración del hogar', conceptos: 'Conceptos', meses: 'Meses (plan e ingresos)', movimientos: 'Movimientos', deudas: 'Deudas', novedades: 'Novedades', usuarios: 'Usuarios' };
  const res = s.listo ? `<section class="card resp-res${s.nuevo ? ' entra' : ''}" aria-live="polite">
      <p class="resp-ok">${icon('check', 20)} Respaldo verificado: ${s.conteo.total} registros</p>
      <ul class="resp-lista">${s.conteo.raiz ? `<li><span>${nom['hogar/principal']}</span><b>1</b></li>` : ''}${Object.entries(s.conteo.porCol).map(([k, n]) => `<li><span>${esc(nom[k] || k)}</span><b>${n}</b></li>`).join('')}</ul>
      ${s.errores.length ? `<p class="resp-err" role="alert">No se pudo leer: ${s.errores.map(esc).join(', ')}. El respaldo está incompleto.</p>` : ''}
      <div class="actions">
        <button class="btn primary" id="r-json">${icon('download', 18)} Descargar respaldo (.json)</button>
        <button class="btn ghost" id="r-csv">${icon('download', 18)} Descargar movimientos (.csv)</button>
        ${s.share ? `<button class="btn ghost" id="r-share">${icon('share', 18)} Compartir</button>` : ''}
      </div>
      ${s.share ? '<p class="fine">Compartir abre el menú del teléfono para enviarlo a Drive, WhatsApp o correo.</p>' : ''}
      <p class="fine">${esc(s.nJson)}${s.nCsv ? ` · ${esc(s.nCsv)}` : ''}</p>
    </section>` : '';
  return `${header('Respaldo y datos', { back: 'mas', banda: true })}
  <section class="card resp-intro">
    <p class="resp-ult"><span>Último respaldo</span><b>${R.textoUltimo()}</b></p>
    <p class="fine">Se recuerda por dispositivo: el otro teléfono lleva su propia cuenta.</p>
  </section>
  <p class="resp-aviso" role="note">${icon('shield', 18)}<span>Este archivo contiene tus finanzas reales. Guárdalo en un lugar privado.${new URLSearchParams(location.search).has('demo') ? ' <b>(Modo demo: datos inventados.)</b>' : ''}</span></p>
  ${s.error ? `<p class="resp-err" role="alert">${esc(s.error)}</p>` : ''}
  ${res}
  <div class="actions"><button class="btn ${s.listo ? 'ghost' : 'primary'}" id="r-prep" ${s.cargando ? 'disabled aria-busy="true"' : ''}>${icon('archive', 18)} ${s.cargando ? 'Leyendo tus datos…' : s.listo ? 'Preparar de nuevo' : 'Preparar respaldo'}</button></div>
  <p class="fine">Solo lee tus datos: no cambia nada en Nido. Necesita conexión, para copiar lo que está en la nube y no solo lo guardado en el teléfono.</p>
  <p class="fine">Restaurar desde un respaldo llegará más adelante, con vista previa y confirmación.</p>`;
}
bind.respaldo = () => {
  const s = ui.respaldo;
  $('#r-prep').onclick = async () => {
    ui.respaldo = { cargando: true }; render();
    try {
      const datos = await db.exportar();
      const { obj, json, conteo } = R.construirRespaldo(datos, { usuario: state.user?.email });
      const { csv, filas } = R.csvMovimientos(obj);
      const d = new Date();
      const nJson = R.nombreArchivo('nido-respaldo', 'json', d), nCsv = R.nombreArchivo('nido-movimientos', 'csv', d);
      const fJson = new File([json], nJson, { type: 'application/json' });
      const fCsv = new File([csv], nCsv, { type: 'text/csv;charset=utf-8' });
      await R.verificar(fJson, conteo.total, fCsv, filas);
      const files = R.puedeCompartir([fJson, fCsv]) ? [fJson, fCsv] : R.puedeCompartir([fJson]) ? [fJson] : null;
      ui.respaldo = { listo: true, nuevo: true, conteo, errores: datos.errores, fJson, fCsv, nJson, nCsv, files, share: !!files };
    } catch (e) {
      ui.respaldo = { error: `No se pudo preparar el respaldo: ${e.code === 'unavailable' || /offline|network/i.test(e.message) ? 'no hay conexión.' : e.message}` };
    }
    if (ui.route === 'respaldo') render();
  };
  if (!s?.listo) return;
  s.nuevo = false; // la entrada anima una sola vez, no en cada repintado por datos
  const hecho = (msg) => { R.marcarRespaldo(); toast(msg); render(); };
  $('#r-json').onclick = () => { R.descargar(s.fJson, s.nJson); hecho('Respaldo descargado'); };
  $('#r-csv').onclick = () => { R.descargar(s.fCsv, s.nCsv); toast('Movimientos descargados'); };
  $('#r-share') && ($('#r-share').onclick = async () => {
    try { await R.compartir(s.files); hecho('Respaldo compartido'); }
    catch (e) { if (e.name !== 'AbortError') toast('No se pudo compartir: ' + e.message); }
  });
};

// ------------------------------------------------------------------ novedades
function viewNovedades() {
  const visto = state.perfil?.vistoHasta || 0;
  setTimeout(() => novSinLeer() && db.marcarVisto(), 1200);
  const fmt = (ts) => { const d = new Date(ts); const dif = (Date.now() - ts) / 6e4; return dif < 1 ? 'ahora' : dif < 60 ? `hace ${Math.round(dif)} min` : dif < 1440 ? `hace ${Math.round(dif / 60)} h` : d.toLocaleDateString('es-CO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }); };
  const al = alertas();
  return `${header('Novedades', { back: 'mas', banda: true })}
  ${al.length ? `<h2 class="sec">Alertas de pago</h2><section class="card list">${al.map(alertaItem).join('')}</section><h2 class="sec">Cambios recientes</h2>` : ''}
  <section class="card list">${state.novedades.length ? state.novedades.map((n) => `
    <div class="li nov ${n.ts > visto && n.autor !== yo() ? 'unread' : ''}"><span class="av">${esc((n.nombre || '?')[0])}</span><div class="li-main"><p><b>${n.autor === yo() ? 'Tú' : esc(n.nombre)}</b> ${esc(n.texto)}</p><small>${fmt(n.ts)}</small></div></div>`).join('') : '<p class="empty">Todavía no hay novedades.</p>'}</section>`;
}

bind.novedades = () => bindPagos();

// ------------------------------------------------------------------ conceptos y categorías
function viewConceptos() {
  const cats = C.categorias(state);
  return `${header('Conceptos', { back: 'mas', banda: true })}
  ${cats.map((c) => `<h2 class="sec"><span class="chip-dot" style="background:${c.color}"></span>${esc(c.nombre)} <button class="link" data-cat="${c.id}">Editar</button></h2>
  <section class="card list">${C.conceptosActivos(state).filter((x) => x.categoria === c.id).map((x) => `<button class="li" data-con="${x.id}"><div class="li-main"><b>${esc(x.nombre)}</b></div>${icon('edit', 16)}</button>`).join('') || '<p class="empty">Sin conceptos</p>'}</section>`).join('')}
  <div class="actions"><button class="btn primary" id="n-con">${icon('plus', 18)} Nuevo concepto</button><button class="btn ghost" id="n-cat">${icon('plus', 18)} Nueva categoría</button></div>`;
}
bind.conceptos = () => {
  app.querySelectorAll('[data-con]').forEach((b) => b.onclick = () => conceptoSheet(C.concepto(state, b.dataset.con)));
  app.querySelectorAll('[data-cat]').forEach((b) => b.onclick = () => categoriaSheet(C.categorias(state).find((c) => c.id === b.dataset.cat)));
  $('#n-con').onclick = () => conceptoSheet();
  $('#n-cat').onclick = () => categoriaSheet();
};
function conceptoSheet(c) {
  const nuevo = !c; c = c || { nombre: '', categoria: C.categorias(state)[0]?.id };
  sheet(`<h3 class="sheet-title">${nuevo ? 'Nuevo concepto' : 'Editar concepto'}</h3>
    <div class="f"><label for="c-n">Nombre</label><input id="c-n" value="${esc(c.nombre)}" placeholder="Ej: Mascotas"></div>
    <div class="f"><label for="c-c">Categoría</label><select id="c-c">${C.categorias(state).map((k) => `<option value="${k.id}" ${k.id === c.categoria ? 'selected' : ''}>${esc(k.nombre)}</option>`).join('')}</select></div>
    ${nuevo ? '' : '<p class="fine">Si lo eliminas, el historial se conserva en reportes y movimientos anteriores.</p>'}
    ${botonesHoja('c-ok', nuevo ? '' : 'c-del', 'Eliminar concepto')}`,
  { onMount: (el, close) => {
    $('#c-ok', el).onclick = async () => {
      const nombre = $('#c-n', el).value.trim(); if (!nombre) { toast('Escribe el nombre'); return; }
      const orden = nuevo ? Math.max(0, ...state.conceptos.map((x) => x.orden || 0)) + 1 : c.orden;
      close();
      const p = db.saveConcepto({ ...(nuevo ? {} : { id: c.id }), nombre, categoria: $('#c-c', el).value, orden, activo: true });
      guardado([p, db.novedad(nuevo ? `creó el concepto ${nombre}` : `editó el concepto ${nombre}`)], 'Concepto guardado');
    };
    $('#c-del', el) && ($('#c-del', el).onclick = async () => {
      if (!(await confirmar(`¿Eliminar el concepto ${c.nombre}?`))) return;
      close();
      const p = db.saveConcepto({ id: c.id, activo: false });
      guardado([p, db.novedad(`eliminó el concepto ${c.nombre}`)], 'Concepto eliminado');
    });
  } });
}
const COLORES = ['#3B6EA8', '#C2553D', '#B8892A', '#2F8F6B', '#7A5BA6', '#3E8E9E', '#A3566F', '#6B7A3A'];
function categoriaSheet(k) {
  const nuevo = !k; k = k || { nombre: '', color: COLORES[C.categorias(state).length % COLORES.length] };
  sheet(`<h3 class="sheet-title">${nuevo ? 'Nueva categoría' : 'Editar categoría'}</h3>
    <div class="f"><label for="k-n">Nombre</label><input id="k-n" value="${esc(k.nombre)}"></div>
    <div class="f"><label>Color</label><div class="swatches">${COLORES.map((c) => `<button class="sw ${c === k.color ? 'on' : ''}" data-c="${c}" style="background:${c}" aria-label="Color ${c}"></button>`).join('')}</div></div>
    ${botonesHoja('k-ok', nuevo ? '' : 'k-del', 'Eliminar categoría')}`,
  { onMount: (el, close) => {
    let color = k.color;
    el.querySelectorAll('.sw').forEach((b) => b.onclick = () => { color = b.dataset.c; el.querySelectorAll('.sw').forEach((x) => x.classList.toggle('on', x === b)); });
    const cats = () => [...(state.config.categorias || [])];
    $('#k-ok', el).onclick = async () => {
      const nombre = $('#k-n', el).value.trim(); if (!nombre) { toast('Escribe el nombre'); return; }
      let list = cats();
      if (nuevo) list.push({ id: 'cat-' + Date.now().toString(36), nombre, color, orden: list.length + 1 });
      else list = list.map((x) => (x.id === k.id ? { ...x, nombre, color } : x));
      close();
      const p = db.saveConfig({ categorias: list });
      guardado([p, db.novedad(`${nuevo ? 'creó' : 'editó'} la categoría ${nombre}`)], 'Categoría guardada');
    };
    $('#k-del', el) && ($('#k-del', el).onclick = async () => {
      if (C.conceptosActivos(state).some((x) => x.categoria === k.id)) { toast('Primero mueve o elimina sus conceptos'); return; }
      if (!(await confirmar(`¿Eliminar la categoría ${k.nombre}?`))) return;
      close();
      const p = db.saveConfig({ categorias: cats().filter((x) => x.id !== k.id) });
      guardado([p, db.novedad(`eliminó la categoría ${k.nombre}`)], 'Categoría eliminada');
    });
  } });
}

// ------------------------------------------------------------------ metas
function viewMetas() {
  const c = state.config, o = c.objetivos || {};
  const opts = C.conceptosActivos(state).map((x) => `<option value="${x.id}" ${x.id === c.fondoConceptoId ? 'selected' : ''}>${esc(x.nombre)}</option>`).join('');
  return `${header('Metas y reglas', { back: 'mas', banda: true })}
  <h2 class="sec">Fondo de emergencia</h2>
  <section class="card form-list">
    <label class="pl-row"><span>Meta Nivel 1 <small>fondo semilla</small></span><span class="money-in">$<input inputmode="numeric" data-cfg="metaN1" value="${fmtInput(c.metaN1)}"></span></label>
    <label class="pl-row"><span>Saldo inicial <small>lo que ya estaba ahorrado</small></span><span class="money-in">$<input inputmode="numeric" data-cfg="fondoInicial" value="${fmtInput(c.fondoInicial)}"></span></label>
    <div class="pl-row"><span>Concepto de aportes</span><select data-cfgsel="fondoConceptoId" aria-label="Concepto de aportes">${opts}</select></div>
    <p class="pl-foot">Los niveles 2 y 3 se calculan solos: 3 y 6 meses del gasto esencial promedio.</p>
  </section>
  <h2 class="sec">Distribución objetivo</h2>
  <section class="card form-list">${C.categorias(state).map((k) => `<label class="pl-row"><span><i class="chip-dot" style="background:${k.color}"></i> ${esc(k.nombre)}</span><span class="pct-in"><input inputmode="numeric" data-obj="${k.id}" value="${Math.round((o[k.id] || 0) * 100)}">%</span></label>`).join('')}
    ${totalObjetivos(C.categorias(state).map((k) => Math.round((o[k.id] || 0) * 100)))}</section>
  <h2 class="sec">Hogar</h2>
  <section class="card form-list"><label class="pl-row"><span>Nombre del hogar</span><input data-txt="hogar" value="${esc(c.hogar || '')}"></label></section>`;
}
// Total de la distribución: avisa si no suma 100 %, pero no impide guardar.
function totalObjetivos(vals) {
  const t = vals.reduce((a, b) => a + (+b || 0), 0);
  return `<p class="pl-foot obj-total${t === 100 ? '' : ' warn'}" id="obj-total" aria-live="polite"><span>Total</span><b>${t} %</b>${t === 100 ? '' : `<small>${icon('alert', 14)} No suma 100 %: ${t > 100 ? 'sobran' : 'faltan'} ${Math.abs(100 - t)} puntos. Se guarda igual.</small>`}</p>`;
}
bind.metas = () => {
  const objs = [...app.querySelectorAll('[data-obj]')];
  objs.forEach((i) => i.addEventListener('input', () => { $('#obj-total').outerHTML = totalObjetivos(objs.map((x) => parseFloat(x.value) || 0)); }));
  app.querySelectorAll('[data-cfg]').forEach((i) => { moneyInput(i); i.onchange = () => guardado(db.saveConfig({ [i.dataset.cfg]: parseMonto(i.value) })); });
  app.querySelectorAll('[data-cfgsel]').forEach((i) => i.onchange = () => guardado(db.saveConfig({ [i.dataset.cfgsel]: i.value })));
  app.querySelectorAll('[data-obj]').forEach((i) => i.onchange = () => guardado(db.saveConfig({ objetivos: { ...(state.config.objetivos || {}), [i.dataset.obj]: (parseFloat(i.value) || 0) / 100 } })));
  app.querySelectorAll('[data-txt]').forEach((i) => i.onchange = () => guardado(db.saveConfig({ [i.dataset.txt]: i.value.trim() })));
};

// ------------------------------------------------------------------ estadísticas (v4)
// Todo sobre los meses cerrados (anteriores al de hoy). Fuentes y límites de cada cifra, en el pie de su tarjeta.
const pct1 = (x) => `${((x || 0) * 100).toFixed(1).replace('.', ',').replace('-', '−')}\u00a0%`;
const mesNom = (ym) => { const m = C.mesLargo(ym).split(' ')[0]; return m[0].toUpperCase() + m.slice(1); };
const pc = (x) => pct(x).replace('%', '\u00a0%');
const mes3 = (ym) => mesNom(ym).slice(0, 3);
// Millones siempre con 2 decimales ("$7,50M"), como en las maquetas.
const m2 = (n) => (Math.abs(n) >= 1e6 ? `${n < 0 ? '−' : ''}$${(Math.round(Math.abs(n) / 1e4) / 100).toFixed(2).replace('.', ',')}M` : short(n));
const corta = (n) => m2(n).replace('$', '');
const estTarjeta = (pill, titulo, sub, cuerpo, nota = '') => `<section class="card est">
  <p class="est-pill">${pill}</p><h2 class="est-t">${titulo}</h2>${sub ? `<p class="est-sub">${sub}</p>` : ''}
  ${cuerpo}${nota ? `<p class="est-nota">${nota}</p>` : ''}</section>`;
const estVacio = (txt) => `<p class="est-vacio">${icon('alert', 16)}<span>${txt}</span></p>`;

function viewEstadisticas() {
  const serie = C.serieMensual(state, 5);
  const ymHoy = C.ymOf(), ultimo = C.addMonths(ymHoy, -1);
  return `${header('Estadísticas', { back: 'mas', banda: true, tras: `<p class="est-cab">${mesNom(ymHoy)} ${ymHoy.slice(0, 4)} · ${serie.length === 5 ? 'últimos 5 meses cerrados' : !serie.length ? 'aún sin meses cerrados' : serie.length === 1 ? '1 mes cerrado' : `${serie.length} meses cerrados`}</p>` })}
  ${estCuerpo(serie, ymHoy, ultimo)}`;
}
// Sin meses cerrados: un solo aviso arriba y solo las tarjetas que ya tienen algo que mostrar.
function estCuerpo(serie, ymHoy, ultimo) {
  const tarjetas = [estTendencia(serie, ymHoy), estAnillo(ultimo), estMargen(serie), estReparto(ultimo), estDeudas(), estFondo(), estRitmo(ymHoy), estDane(ultimo)];
  if (serie.length) return tarjetas.join('\n  ');
  return `<section class="card est est-aviso">${estVacio('Aún no hay meses cerrados. Las estadísticas comparan meses terminados: aparecen cuando cierre el primer mes con movimientos.')}
    <button class="btn primary" id="est-registrar">${icon('plus', 18)} Registrar un movimiento</button></section>
  ${tarjetas.filter((t) => !t.includes('class="est-vacio"')).join('\n  ')}`;
}

// 1. Tendencia con franja de gasto normal
function estTendencia(serie, ymHoy) {
  const nota = '<b>Cómo se calcula:</b> promedio de gasto ± 1 desviación estándar de los meses cerrados. Es una técnica de gráficos de control, no un estudio de finanzas del hogar.';
  const titulo = '¿Tu gasto va dentro de lo normal?', pill = 'Técnica de control estadístico';
  if (serie.length < 3) return estTarjeta(pill, titulo, '', estVacio(`Hacen falta al menos 3 meses cerrados para calcular la franja; hoy hay ${serie.length}.`), nota);
  const b = C.bandaNormal(serie), u = serie[serie.length - 1];
  const vals = [...serie.flatMap((m) => [m.ingresos, m.gasto]), b.min, b.max];
  const rango = Math.max(...vals) - Math.min(...vals), paso = [5e5, 1e6, 2e6, 5e6, 1e7].find((x) => rango / x <= 3) || 2e7;
  const lo = Math.floor(Math.min(...vals) / paso) * paso, hi = Math.ceil(Math.max(...vals) / paso) * paso || paso;
  const W = 320, H = 150, x0 = 38, x1 = 250, y = (v) => 8 + (H - 16) * (1 - (v - lo) / (hi - lo || 1)), x = (i) => x0 + (serie.length > 1 ? i * (x1 - x0) / (serie.length - 1) : 0);
  const linea = (k) => serie.map((m, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(m[k]).toFixed(1)}`).join(' ');
  const puntos = (k, cls) => serie.map((m, i) => `<circle class="${cls}" cx="${x(i).toFixed(1)}" cy="${y(m[k]).toFixed(1)}" r="3.5"/>`).join('');
  const ticks = []; for (let v = lo; v <= hi + 1; v += paso) ticks.push(v);
  const fin = (k, cls, txt) => `<text class="${cls}" x="${x1 + 8}" y="${y(u[k]) + (k === 'gasto' && y(u.gasto) - y(u.ingresos) < 26 ? 10 : 0)}"><tspan x="${x1 + 8}" class="est-fin">${txt}</tspan><tspan x="${x1 + 8}" dy="13">${corta(u[k])}</tspan></text>`;
  const svg = `<svg class="est-svg" viewBox="0 0 ${W} ${H + 22}" role="img" aria-label="Ingresos y gastos de ${mesNom(serie[0].ym)} a ${mesNom(u.ym)}. Franja normal de gasto entre ${m2(b.min)} y ${m2(b.max)}.">
    ${ticks.map((v) => `<line class="est-grid" x1="${x0}" x2="${x1}" y1="${y(v)}" y2="${y(v)}"/><text class="est-eje" x="${x0 - 6}" y="${y(v) + 4}" text-anchor="end">${(v / 1e6).toFixed(1).replace('.', ',')}M</text>`).join('')}
    <rect class="est-banda" x="${x0}" width="${x1 - x0}" y="${y(b.max)}" height="${Math.max(1, y(b.min) - y(b.max))}"/>
    <text class="est-banda-t" x="${x0 + 6}" y="${y(b.min) - 6}">rango normal de gasto</text>
    <path class="est-l-ing" d="${linea('ingresos')}"/>${puntos('ingresos', 'est-p-ing')}
    <path class="est-l-gas" d="${linea('gasto')}"/>${puntos('gasto', 'est-p-gas')}
    ${fin('ingresos', 'est-t-ing', 'Ingresos')}${fin('gasto', 'est-t-gas', 'Gastos')}
    <rect class="g-cortina" x="${x0 - 5}" y="0" width="${x1 - x0 + 10}" height="${H + 4}"/>
    ${serie.map((m, i) => `<text class="est-eje" x="${x(i)}" y="${H + 18}" text-anchor="middle">${mes3(m.ym)}</text>`).join('')}
  </svg><table class="sr-only"><caption>Ingresos y gastos por mes</caption><tr><th>Mes</th><th>Ingresos</th><th>Gastos</th></tr>${serie.map((m) => `<tr><td>${mesNom(m.ym)}</td><td>${money(m.ingresos)}</td><td>${money(m.gasto)}</td></tr>`).join('')}</table>`;
  const hoyM = C.datosMes(state, ymHoy), dia = +C.hoyStr().slice(8, 10);
  const curso = hoyM.plan ? `<div class="est-curso"><span>${mesNom(ymHoy)} en curso · día ${dia}</span><b>${m2(hoyM.gasto)} de ${m2(hoyM.plan)}</b></div>
    <div class="est-barra" role="img" aria-label="${pc(hoyM.gasto / hoyM.plan)} del plan del mes gastado"><span style="width:${Math.min(100, hoyM.gasto / hoyM.plan * 100)}%"></span></div>` : '';
  const pos = C.posicionEnBanda(b, u.gasto);
  const lee = `Tu gasto normal está entre <b>${m2(b.min)}</b> y <b>${m2(b.max)}</b>. ${mesNom(u.ym)} (${m2(u.gasto)}) ${pos === 'dentro' ? 'quedó dentro de esa franja.' : pos === 'arriba' ? 'quedó por encima de esa franja: gastaste más de lo habitual.' : 'quedó por debajo de esa franja: gastaste menos de lo habitual.'}`;
  return estTarjeta(pill, titulo, `Ingresos y gastos de los últimos ${serie.length} meses cerrados.`, `${svg}${curso}<p class="est-lee">${lee}</p>`, nota);
}

// 2. Anillo de categorías del último mes cerrado; al tocar una porción se ven sus conceptos principales
function estAnillo(ym) {
  const rp = C.repartoPorCategoria(state, ym);
  const pill = `Vista de Nido · gastos de ${C.mesLargo(ym).split(' ')[0]}`, titulo = '¿En qué se va tu dinero?';
  if (!rp.total) return estTarjeta(pill, titulo, '', estVacio(`En ${C.mesLargo(ym)} no hay gastos registrados.`));
  const cats = rp.cats.filter((c) => c.monto > 0);
  const sel = cats.find((c) => c.id === ui.estCat) || [...cats].sort((a, b) => b.monto - a.monto)[0];
  const R = 46, L = 2 * Math.PI * R, gap = cats.length > 1 ? 2 : 0;
  let acc = 0;
  const arcos = cats.map((c, i) => { const len = c.pctGasto * L; const a = `<circle class="est-arco${c.id === sel.id ? ' on' : ''}" style="--i:${i}" data-estcat="${c.id}" r="${R}" cx="60" cy="60" stroke="${c.color}" stroke-dasharray="${Math.max(0.1, len - gap).toFixed(2)} ${L.toFixed(2)}" stroke-dashoffset="${(-acc).toFixed(2)}"/>`; acc += len; return a; }).join('');
  const svg = `<svg class="est-anillo" viewBox="0 0 120 120" role="img" aria-label="Gasto de ${C.mesLargo(ym)}: ${m2(rp.total)}. ${cats.map((c) => `${c.nombre} ${pct1(c.pctGasto)}`).join(', ')}."><g transform="rotate(-90 60 60)">${arcos}</g>
    <text x="60" y="55" text-anchor="middle" class="est-an-mes">${mesNom(ym)}</text><text x="60" y="73" text-anchor="middle" class="est-an-tot">${m2(rp.total)}</text></svg>`;
  const ley = `<ul class="est-ley" aria-label="Categorías">${cats.map((c) => `<li><button class="est-ley-b" data-estcat="${c.id}" aria-pressed="${c.id === sel.id}"><i class="chip-dot" style="background:${c.color}"></i><span><b>${esc(c.nombre)}</b><small>${money(c.monto)}</small></span><em>${pct1(c.pctGasto)}</em></button></li>`).join('')}</ul>`;
  const top = C.topConceptos(state, sel.id, ym, 4), maxT = Math.max(1, ...top.map((t) => t.monto));
  const det = `<div class="est-det"><p class="est-det-h"><i class="chip-dot" style="background:${sel.color}"></i><b>${esc(sel.nombre)}</b><span>${money(sel.monto)}</span></p>
    <ul>${top.map((t) => `<li><span class="est-det-bar" style="width:${(t.monto / maxT) * 100}%"></span><span>${esc(t.nombre)}</span><b>${money(t.monto)}</b></li>`).join('')}</ul></div>`;
  return estTarjeta(pill, titulo, 'Toca una porción del anillo para ver sus conceptos.', `<div class="est-an-wrap">${svg}${ley}</div>${det}<p class="est-lee">En ${esc(sel.nombre.toLowerCase())} se va el <b>${pct1(sel.pctGasto)}</b> de lo que gastas${sel.id === 'necesidad' && cats.some((c) => c.id === 'deuda') ? `; con las deudas, el <b>${pct1(sel.pctGasto + cats.find((c) => c.id === 'deuda').pctGasto)}</b>` : ''}.</p>`);
}

// 3. Margen mensual
function estMargen(serie) {
  const pill = 'Margen = ingresos − gastos', titulo = '¿Cuánto te sobra cada mes?';
  const nota = '<b>Ojo:</b> Nido cuenta lo que apartas al fondo como gasto, así que este margen no lo incluye.';
  // Un mes con gastos y sin ingresos aparece con la etiqueta "sin ingresos" (no tiene margen que calcular).
  const todos = C.margenMensual(serie), ms = todos.filter((m) => m.margen !== null);
  if (todos.length < 3 || !ms.length) return estTarjeta(pill, titulo, '', estVacio(todos.length < 3 ? `Hacen falta al menos 3 meses cerrados; hoy hay ${todos.length}.` : 'Ninguno de los meses cerrados tiene ingresos registrados.'), nota);
  const top = Math.max(0.01, ...ms.map((m) => m.margen)), piso = -Math.max(0.3, top * 2), bot = Math.max(piso, Math.min(0, ...ms.map((m) => m.margen)));
  // Alto del área de barras: 80; arriba, espacio para las cifras; abajo, para las cifras negativas y los meses.
  const W = 320, P = 80, base = 22 + P * top / (top - bot), esc_ = P / (top - bot), cw = W / todos.length, H = 22 + P + (bot < 0 ? 36 : 20);
  const u = ms[ms.length - 1], p = ms[0], uT = todos[todos.length - 1];
  const svg = `<svg class="est-svg" viewBox="0 0 ${W} ${H + 2}" role="img" aria-label="Margen por mes: ${todos.map((m) => `${mesNom(m.ym)} ${m.margen === null ? 'sin ingresos' : pct1(m.margen)}`).join(', ')}.">
    <line class="est-grid" x1="0" x2="${W}" y1="${base}" y2="${base}"/>
    ${todos.map((m, i) => { if (m.margen === null) { const cx = i * cw + cw / 2; return `<text class="est-mg-sin" x="${cx}" y="${base - 22}" text-anchor="middle"><tspan x="${cx}">sin</tspan><tspan x="${cx}" dy="14">ingresos</tspan></text>
      <text class="est-eje" x="${cx}" y="${H}" text-anchor="middle">${mes3(m.ym)}</text>`; }
      const corte = m.margen < bot, h = Math.max(3, Math.abs(Math.max(m.margen, bot)) * esc_), neg = m.margen < 0, bx = i * cw + cw / 2 - 26;
      return `<rect class="est-mg${m === u ? ' ult' : ''}${neg ? ' neg' : ''}" x="${bx}" y="${neg ? base : base - h}" width="52" height="${h}" rx="6"/>${corte ? `<path class="est-corte" d="M${bx - 2} ${base + h - 12} l14 -6 l14 6 l14 -6 l14 6"/>` : ''}
      <text class="est-mg-v" x="${bx + 26}" y="${neg ? base + h + 14 : base - h - 6}" text-anchor="middle">${pct1(m.margen).replace('\u00a0%', ' %').replace('-', '−')}</text>
      <text class="est-eje" x="${bx + 26}" y="${H}" text-anchor="middle">${mes3(m.ym)}</text>`; }).join('')}
  </svg>`;
  const lee = uT.margen === null ? `En ${C.mesLargo(uT.ym).split(' ')[0]} no se registraron ingresos: se gastaron <b>${money(uT.gasto)}</b>.${ms.length > 1 ? ` El último margen fue <b>${pct1(u.margen)}</b>, en ${C.mesLargo(u.ym).split(' ')[0]}.` : ''}`
    : u.margen < 0 ? `En ${C.mesLargo(u.ym).split(' ')[0]} se gastó más de lo que entró: faltaron <b>${money(-u.libre)}</b>.`
    : `El margen ${u.margen > p.margen ? 'subió' : u.margen < p.margen ? 'bajó' : 'se mantuvo'} de <b>${pct1(p.margen)}</b> en ${C.mesLargo(p.ym).split(' ')[0]} a <b>${pct1(u.margen)}</b> en ${C.mesLargo(u.ym).split(' ')[0]}: ${money(u.libre)} libres ese mes.`;
  return estTarjeta(pill, titulo, 'Parte de tus ingresos que no se gastó.', `${svg}<p class="est-lee">${lee}</p>`, nota);
}

// 4. Reparto del ingreso frente a las metas del hogar
function estReparto(ym) {
  const rp = C.repartoPorCategoria(state, ym), obj = state.config.objetivos || {};
  const pill = 'Referencia: regla 50/30/20', titulo = '¿Cómo se reparte tu ingreso?';
  const nota = '<b>Referencia:</b> la regla 50/30/20 (50 % necesidades, 30 % deseos, 20 % ahorro) la popularizaron Elizabeth Warren y Amelia Warren Tyagi en <i>All Your Worth</i> (2005). Es una guía popular, sin evaluación académica formal. Las rayas son las metas de tu hogar (Metas y reglas), no las de la regla.';
  if (!rp.ingresos) return estTarjeta(pill, titulo, '', estVacio(`En ${C.mesLargo(ym)} no hay ingresos registrados.`), nota);
  const filas = [...rp.cats.map((c) => ({ ...c, meta: obj[c.id] })), { id: 'sin', nombre: 'Sin asignar', pctIngreso: rp.sinAsignar, sin: true }];
  const escala = Math.max(0.1, ...filas.map((f) => f.pctIngreso), ...filas.map((f) => f.meta || 0)) * 1.12;
  const cuerpo = `<ul class="est-rep">${filas.map((f) => `<li><span>${esc(f.nombre)}</span>
    <span class="est-rep-b" role="img" aria-label="${pct1(f.pctIngreso)} del ingreso${f.meta != null ? `; meta ${pc(f.meta)}` : ''}"><i class="${f.sin ? 'sin' : ''}" style="width:${(f.pctIngreso / escala) * 100}%;${f.sin ? '' : `background:${f.color}`}"></i>${f.meta != null ? `<em style="left:${(f.meta / escala) * 100}%"></em>` : ''}</span>
    <b aria-hidden="true">${pct1(f.pctIngreso)}</b></li>`).join('')}</ul>`;
  const ah = rp.cats.find((c) => c.id === 'ahorro'), mAh = obj.ahorro;
  let lee = '';
  if (rp.total > rp.ingresos) lee = `${ah ? `Apartaste <b>${pct1(ah.pctIngreso)}</b> al ahorro, pero ese` : 'Ese'} mes los gastos superaron los ingresos en ${money(rp.total - rp.ingresos)}: no quedó nada sin asignar.`;
  else if (ah && mAh != null) lee = ah.pctIngreso >= mAh ? `Ahorras <b>${pct1(ah.pctIngreso)}</b>: cumples tu meta de <b>${pc(mAh)}</b>.`
    : `Ahorras <b>${pct1(ah.pctIngreso)}</b> y tu meta es <b>${pc(mAh)}</b>.${rp.sinAsignar >= mAh - ah.pctIngreso ? ` El ${pct1(rp.sinAsignar)} sin asignar alcanzaría para cerrar esa brecha.` : ''}`;
  return estTarjeta(pill, titulo, `${mesNom(ym)}, en % de los ingresos. La raya clara es la meta de tu hogar.`, `${cuerpo}${lee ? `<p class="est-lee">${lee}</p>` : ''}`, nota);
}

// 5. Carga de deudas con los umbrales de Nido
function estDeudas() {
  const d = C.deudas(state), pill = 'Umbrales propios de Nido', titulo = '¿Pesan mucho tus deudas?';
  const nota = '<b>Umbrales:</b> 30 % (alto) y 40 % (crítico) son los que ya usa Nido; ningún estudio los fija. No usamos el 43 % de la CFPB (EE. UU.): su regla de 2020 lo reemplazó por un criterio de precio del préstamo. El ingreso promedio incluye los ingresos extra planeados de todos los meses registrados.';
  if (!C.ingresoPromedio(state)) return estTarjeta(pill, titulo, '', estVacio('Sin ingresos registrados no se puede calcular la carga de deudas.'), nota);
  const pos = Math.min(1, d.nivel / 0.5) * 100;
  const cuerpo = `<div class="est-carga" role="img" aria-label="Carga de deudas ${pct1(d.nivel)}: ${d.semaforo.txt.toLowerCase()}">
      <b class="est-carga-v" style="left:${pos}%">${pct1(d.nivel)}</b>
      <div class="est-carga-b"><i class="ok"></i><i class="warn"></i><i class="bad"></i><em style="left:${pos}%"></em></div>
      <div class="est-escala"><span style="left:0">0</span><span style="left:60%">30 %</span><span style="left:80%">40 %</span><span style="left:100%">50 %</span></div></div>
    <p class="est-lee">Pagas <b>${money(d.cuotas)}</b> en cuotas al mes: nivel <b class="sem ${d.semaforo.cls}">${d.semaforo.txt.toLowerCase()}</b>. Te quedan ${m2(d.total)} por pagar.</p>`;
  return estTarjeta(pill, titulo, 'Cuotas al mes frente a tu ingreso promedio.', cuerpo, nota);
}

// 6. Fondo de emergencia en meses de gasto esencial
function estFondo() {
  const f = C.fondo(state), e = C.esencialPromedio(state), pill = 'Referencia: 3 a 6 meses de gastos', titulo = '¿Cuántos meses aguanta tu fondo?';
  const nota = '<b>Referencia:</b> la Fed de St. Louis recomienda guardar de 3 a 6 meses de gastos esenciales. Son datos y consejos de EE. UU.; los niveles 2 y 3 son los de Nido.';
  if (!e) return estTarjeta(pill, titulo, '', estVacio('Sin gasto esencial planeado no se puede calcular cuántos meses cubre el fondo.'), nota);
  const cuerpo = `<div class="est-fondo" role="img" aria-label="El fondo cubre ${f.meses.toFixed(1).replace('.', ',')} meses de gasto esencial">
      <div class="est-fondo-b"><i style="width:${Math.min(100, f.meses / 6 * 100)}%"></i><em style="left:50%"></em><em style="left:100%"></em></div>
      <div class="est-escala dos"><span style="left:0">0</span><span style="left:50%">Nivel 2<br>3 meses</span><span style="left:100%">Nivel 3<br>6 meses</span></div></div>
    <p class="est-lee">Tienes <b>${money(f.saldo)}</b>: cubre <b>${f.meses.toFixed(1).replace('.', ',')} meses</b> de gastos esenciales (${money(e)} al mes).</p>`;
  return estTarjeta(pill, titulo, 'Fondo de emergencia frente a tus gastos esenciales.', cuerpo, nota);
}

// 7. Ritmo del gasto variable del mes en curso (idea propia de Nido)
function estRitmo(ym) {
  const rv = C.ritmoVariable(state, ym), pill = 'Idea de Nido', titulo = '¿Vas rápido con el gasto del día a día?';
  const nombres = rv.conceptos.map((c) => c.nombre.toLowerCase());
  const nota = `<b>Por qué separarlo:</b> el arriendo y las cuotas se pagan en fechas fijas y distorsionan cualquier ritmo mensual. Esta medida no viene de un estudio; es una propuesta para este hogar y supone un gasto parejo durante el mes.${nombres.length ? ` Incluye: ${esc(nombres.join('; '))}.` : ''}`;
  if (!rv.conceptos.length) return estTarjeta(pill, titulo, '', estVacio('No hay conceptos sin fecha fija de pago: no hay gasto variable que seguir.'), nota);
  if (!rv.plan) return estTarjeta(pill, titulo, '', estVacio(`El plan de ${C.mesLargo(ym)} no tiene gasto variable.`), nota);
  const av = rv.avance, t = rv.tiempo;
  const cuerpo = `<div class="est-curso"><span>Gastado del plan variable</span><b>${money(rv.real)} de ${money(rv.plan)}</b></div>
    <div class="est-ritmo" role="img" aria-label="${pc(av)} del plan variable gastado; ha pasado el ${pc(t)} del mes">
      <div class="est-barra${av > 1 ? ' pasa' : ''}"><span style="width:${Math.min(100, av * 100)}%"></span><em style="left:${t * 100}%"></em></div>
      <div class="est-escala">${t > 0.14 ? '<span style="left:0">0</span>' : '<span></span>'}<span class="${t < 0.14 ? 'ini' : t > 0.84 ? 'fin' : ''}" style="left:${t * 100}%">día ${rv.dia}</span>${t <= 0.84 ? `<span style="left:100%">día ${rv.dias}</span>` : '<span></span>'}</div></div>
    <p class="est-lee">Llevas <b>${pc(av)}</b> del plan variable y va <b>${pc(t)}</b> del mes: ${rv.estado === 'rapido' ? 'vas más rápido de lo que marca el calendario.' : rv.estado === 'lento' ? 'vas más despacio de lo que marca el calendario.' : 'vas al ritmo del calendario.'}</p>`;
  return estTarjeta(pill, titulo, 'Solo gastos sin fecha fija de pago.', cuerpo, nota);
}

// 8. Referencia nacional (DANE)
function estDane(ym) {
  const dn = C.comparaDane(state, ym), pill = 'Referencia nacional · DANE', titulo = '¿Cómo te comparas con otros hogares?';
  const nota = `<b>Fuente:</b> DANE, Encuesta Nacional de Presupuestos de los Hogares 2016-2017. Es el promedio nacional, tiene ${+C.ymOf().slice(0, 4) - 2017} años de antigüedad y no es una meta: sirve de contexto. Tu hogar: parte del gasto de consumo (necesidades y estilo de vida) de ${C.mesLargo(ym).split(' ')[0]}. Los grupos del DANE no coinciden del todo con tus conceptos.`;
  if (!dn.total) return estTarjeta(pill, titulo, '', estVacio(`En ${C.mesLargo(ym)} no hay gasto de consumo registrado.`), nota);
  const escala = Math.max(0.1, ...dn.grupos.flatMap((g) => [g.hogar, g.nacional])) * 1.15;
  const cuerpo = `<p class="est-ley2"><span><i class="h"></i>Tu hogar en ${C.mesLargo(ym).split(' ')[0]}</span><span><i class="n"></i>Promedio nacional</span></p>
    ${dn.grupos.map((g) => `<div class="est-dane"><b>${g.nombre}</b>
      <div><span class="est-dane-b h" aria-hidden="true"><i style="width:${(g.hogar / escala) * 100}%"></i></span><em><span class="sr-only">Tu hogar: </span>${pct1(g.hogar)}</em></div>
      <div><span class="est-dane-b n" aria-hidden="true"><i style="width:${(g.nacional / escala) * 100}%"></i></span><em class="n"><span class="sr-only">Promedio nacional: </span>${pct1(g.nacional)}</em></div></div>`).join('')}`;
  const mas = dn.grupos.filter((g) => g.hogar > g.nacional).map((g) => g.nombre.split(' ')[0].toLowerCase()), menos = dn.grupos.filter((g) => g.hogar < g.nacional).map((g) => g.nombre.split(' ')[0].toLowerCase());
  const y_ = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}` : xs[0]);
  const lee = `Tu hogar destina ${mas.length ? `más que el promedio a ${y_(mas)}` : ''}${mas.length && menos.length ? ', y ' : ''}${menos.length ? `menos a ${y_(menos)}` : ''}.`;
  return estTarjeta(pill, titulo, '', `${cuerpo}<p class="est-lee">${lee}</p>`, nota);
}
bind.estadisticas = () => {
  $('#est-registrar') && ($('#est-registrar').onclick = () => movSheet());
  app.querySelectorAll('[data-estcat]').forEach((b) => b.onclick = () => {
    ui.estCat = b.dataset.estcat; render();
    app.querySelector(`button[data-estcat="${ui.estCat}"]`)?.focus({ preventScroll: true });
    anunciar([...app.querySelectorAll('.est-det-h, .est-det li')].map((x) => [...x.children].map((c) => c.textContent.trim()).filter(Boolean).join(' ')).join('. '));
  });
};

// ------------------------------------------------------------------ reporte
function viewReporte() {
  const r = C.resumenMes(state, ui.ym), d = C.deudas(state), f = C.fondo(state);
  const cats = C.categorias(state);
  const ejec = r.totalPlan ? r.totalReal / r.totalPlan : 0;
  // Tendencia: últimos 6 meses
  const hist = Object.fromEntries((state.config.historico || []).map((h) => [h.mes, h]));
  const meses = Array.from({ length: 6 }, (_, i) => C.addMonths(ui.ym, i - 5)).map((ym) => {
    const x = C.resumenMes(state, ym);
    if (!x.movs.length && hist[ym]) return { ym, ingresoReal: hist[ym].ingresos, totalReal: hist[ym].gasto, totalPlan: hist[ym].plan };
    return { ym, ...x };
  });
  const maxT = Math.max(1, ...meses.map((m) => Math.max(m.ingresoReal, m.totalReal, m.totalPlan)));
  const W = 300, H = 120, bw = 16;
  const trend = `<svg viewBox="0 0 ${W} ${H + 2}" class="trend" role="img" aria-label="Ingresos y gasto de los últimos 6 meses">
    ${[0.5, 1].map((g) => `<line x1="0" x2="${W}" y1="${H - g * H}" y2="${H - g * H}" class="grid"/>`).join('')}
    ${meses.map((m, i) => { const x = i * (W / 6) + (W / 6 - bw * 2 - 3) / 2; const hi = (m.ingresoReal / maxT) * H, hg = (m.totalReal / maxT) * H; return `
      <rect x="${x}" y="${H - hi}" width="${bw}" height="${hi}" rx="3" fill="var(--c-ing)"><title>Ingresos ${money(m.ingresoReal)}</title></rect>
      <rect x="${x + bw + 3}" y="${H - hg}" width="${bw}" height="${hg}" rx="3" fill="var(--c-gas)"><title>Gasto ${money(m.totalReal)}</title></rect>`; }).join('')}
  </svg>`;
  const desv = Object.keys({ ...r.plan, ...r.real }).map((id) => ({ id, p: +r.plan[id] || 0, v: r.real[id] || 0 })).filter((x) => x.p || x.v).map((x) => ({ ...x, d: x.v - x.p })).sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).slice(0, 8);
  // Pagar menos de lo planeado en una cuota o en un ahorro no es un ahorro: esa diferencia va neutra, no en verde.
  const sinFavor = (id) => ['deuda', 'ahorro'].includes(C.concepto(state, id)?.categoria);
  const maxC = Math.max(1, ...cats.map((c) => Math.max(r.porCat[c.id]?.plan || 0, r.porCat[c.id]?.real || 0)));
  // Un mes que no ha terminado se rotula como tal y se describe en presente.
  const enCurso = ui.ym === C.ymOf();
  const hallazgos = [];
  if (r.disponible < 0) hallazgos.push(`${enCurso ? 'Por ahora, el gasto supera' : 'El gasto superó'} los ingresos del mes en ${money(-r.disponible)}.`);
  else hallazgos.push(`${enCurso ? 'Por ahora queda' : 'Quedó'} un disponible de ${money(r.disponible)} (${pct(r.ingresoReal ? r.disponible / r.ingresoReal : 0)} del ingreso).`);
  const top = desv.filter((x) => x.d > 0)[0]; if (top) hallazgos.push(`La mayor desviación fue ${nombreConcepto(top.id)}: ${money(top.d)} por encima del plan.`);
  const deudaCat = r.porCat.deuda?.real || 0; if (r.ingresoReal) hallazgos.push(`A deudas se destinó el ${pct(deudaCat / r.ingresoReal)} del ingreso; nivel de endeudamiento ${d.semaforo.txt.toLowerCase()} (${pct(d.nivel)}).`);
  hallazgos.push(`Fondo de emergencia en ${money(f.saldo)}: ${pct(f.niveles[0].pct)} de la meta Nivel 1.`);

  return `<div class="report-bar no-print"><a class="icon-btn" href="#inicio" aria-label="Volver">${icon('left')}</a>${monthNav()}<button class="btn primary" id="pdf">${icon('report', 18)} Imprimir / guardar PDF</button></div>
  <article class="report">
    <header class="r-head"><div class="r-brand">${logo(30)}<div><b>Nido</b><span>Finanzas del hogar · ${esc(state.config.hogar || '')}</span></div></div>
      <div class="r-title"><span>Reporte mensual</span><b>${C.mesLargo(ui.ym)}</b></div></header>
    ${enCurso ? `<p class="r-curso">Mes en curso · corte al ${fCorta(hoy())}</p>` : ''}
    <section class="r-kpis">
      <div><span>Ingresos</span><b>${money(r.ingresoReal)}</b><small>plan ${money(r.ingresoPlan)}</small></div>
      <div><span>Gasto ejecutado</span><b>${money(r.totalReal)}</b><small>plan ${money(r.totalPlan)}</small></div>
      <div><span>Balance real</span><b class="${r.disponible < 0 ? 'bad' : 'ok'}">${money(r.disponible)}</b><small>plan ${money(r.balancePlan)}</small></div>
      <div><span>Ejecución</span><b>${pct(ejec)}</b><small>del presupuesto</small></div>
    </section>
    <section class="r-grid">
      <div class="r-box"><h3>Plan vs. real por categoría</h3>
        ${cats.map((c) => { const x = r.porCat[c.id] || { plan: 0, real: 0 }; return `<div class="r-cat"><div class="r-cat-l"><i class="chip-dot" style="background:${c.color}"></i>${esc(c.nombre)}</div>
          <div class="r-bars"><span class="pl" style="width:${(x.plan / maxC) * 100}%"></span><span class="re" style="width:${(x.real / maxC) * 100}%;background:${c.color}"></span></div>
          <div class="r-cat-n">${short(x.real)}<small>/${short(x.plan)}</small></div></div>`; }).join('')}
        <p class="legend"><i class="lg pl"></i>Plan <i class="lg re"></i>Real</p></div>
      <div class="r-box"><h3>Tendencia 6 meses</h3>${trend}
        <table class="r-trend-t"><caption class="sr-only">Ingresos y gasto por mes</caption><thead><tr>${meses.map((m) => `<th scope="col">${C.mesCorto(m.ym).split(' ')[0]}</th>`).join('')}</tr></thead>
          <tbody><tr class="ing">${meses.map((m) => `<td><span class="sr-only">Ingresos </span>${short(m.ingresoReal)}</td>`).join('')}</tr>
          <tr class="gas">${meses.map((m) => `<td><span class="sr-only">Gasto </span>${short(m.totalReal)}</td>`).join('')}</tr></tbody></table>
        <p class="legend"><i class="lg" style="background:var(--c-ing)"></i>Ingresos <i class="lg" style="background:var(--c-gas)"></i>Gasto</p></div>
    </section>
    <section class="r-box"><h3>Principales desviaciones</h3>
      <div class="r-scroll"><table class="r-table"><thead><tr><th>Concepto</th><th>Plan</th><th>Real</th><th>Diferencia</th></tr></thead><tbody>
      ${desv.map((x) => `<tr><td>${esc(nombreConcepto(x.id))}</td><td>${money(x.p)}</td><td>${money(x.v)}</td><td class="${x.d > 0 ? 'bad' : x.d < 0 && !sinFavor(x.id) ? 'ok' : ''}">${x.d > 0 ? '+' : ''}${money(x.d)}</td></tr>`).join('') || '<tr><td colspan="4">Sin datos</td></tr>'}
      </tbody></table></div></section>
    <section class="r-grid">
      <div class="r-box"><h3>Deudas</h3><p class="r-big">${money(d.total)}</p><p class="r-sub">Cuotas ${money(d.cuotas)}/mes · <span class="sem ${d.semaforo.cls}"><i class="ini-dot" aria-hidden="true"></i>${d.semaforo.txt} ${pct(d.nivel)}</span></p>
        <ul class="r-list">${d.lista.filter((x) => x.saldoActual || x.porConfirmar).slice(0, 6).map((x) => `<li><span>${esc(x.nombre)}${x.porConfirmar && x.saldoActual ? ' *' : ''}</span>${x.porConfirmar && !x.saldoActual ? '<b class="r-pend">Por confirmar</b>' : `<b>${short(x.saldoActual)}</b>`}</li>`).join('')}</ul>
        ${d.lista.some((x) => x.porConfirmar && x.saldoActual) ? '<p class="r-note">* saldo por confirmar</p>' : ''}</div>
      <div class="r-box"><h3>Fondo de emergencia</h3><p class="r-big">${money(f.saldo)}</p><p class="r-sub">Cubre ${f.meses.toFixed(1).replace('.', ',')} meses de gasto esencial</p>
        ${f.niveles.map((n) => `<div class="r-lvl"><span>${n.nombre.split(' · ')[0]}</span><div class="bar"><span style="width:${n.pct * 100}%;background:var(--ok)"></span></div><b>${pct(n.pct)}</b></div>`).join('')}</div>
    </section>
    <section class="r-box"><h3>Conclusiones</h3><ul class="r-find">${hallazgos.map((h) => `<li>${esc(h)}</li>`).join('')}</ul></section>
    <footer class="r-foot">Generado el ${new Date().toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' })} · Nido</footer>
  </article>`;
}
bind.reporte = () => { $('#pdf').onclick = () => { document.title = `Nido - Reporte ${C.mesLargo(ui.ym)}`; window.print(); setTimeout(() => (document.title = 'Nido'), 1000); }; };

// ------------------------------------------------------------------ arranque
subscribe(() => render());
render();
init();
if ('serviceWorker' in navigator && !location.search.includes('demo')) navigator.serviceWorker.register('sw.js');
