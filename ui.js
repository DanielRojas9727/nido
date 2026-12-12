// Utilidades de interfaz: formato, íconos SVG, hojas modales, avisos.
const nf = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 });
export const money = (n) => (n < 0 ? '−$' : '$') + nf.format(Math.abs(Math.round(n || 0)));
export const short = (n) => {
  const a = Math.abs(n || 0), s = n < 0 ? '−' : '';
  // Se redondea en enteros (decenas o centenas de miles) para que 8.325.000 dé 8,33 y no 8,32 por el error de coma flotante.
  if (a >= 1e6) { const d = a >= 1e7 ? 1 : 2, q = Math.round(a / 10 ** (6 - d)) / 10 ** d; return `${s}$${q.toFixed(d).replace('.', ',').replace(/,?0+$/, '')}M`; }
  if (a >= 1e3) return `${s}$${Math.round(a / 1e3)}k`;
  return s + '$' + a;
};
export const pct = (x) => `${Math.round((x || 0) * 100)}%`;
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const parseMonto = (s) => +String(s).replace(/[^\d]/g, '') || 0;
export const fmtInput = (n) => (n ? nf.format(n) : '');

const P = {
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/><path d="M10 20v-6h4v6"/>',
  plan: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>',
  debt: '<rect x="2.5" y="5" width="19" height="14" rx="2"/><path d="M2.5 10h19M6 15h4"/>',
  more: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  bell: '<path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
  left: '<path d="m15 18-6-6 6-6"/>', right: '<path d="m9 18 6-6-6-6"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>', check: '<path d="M20 6 9 17l-5-5"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>',
  report: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 17v-3M12 17v-6M16 17v-2"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 1 1 3 3L7 19l-4 1 1-4z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  alert: '<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>',
  up: '<path d="M7 17 17 7M8 7h9v9"/>', down: '<path d="M7 7l10 10M17 8v9H8"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  tag: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/>',
  share: '<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="m8.2 10.8 7.6-4.4M8.2 13.2l7.6 4.4"/>',
  archive: '<rect x="3" y="4" width="18" height="5" rx="1.5"/><path d="M5 9v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9M10 13h4"/>',
  chart: '<path d="M3 20h18"/><path d="M7 16v-5M12 16V6M17 16v-8"/>',
  piggy: '<path d="M19 9c1 0 2 1 2 2v2h-2l-1 3h-2v2h-3v-2h-3v2H7v-2.5A6 6 0 0 1 9 5h4a6 6 0 0 1 6 4z"/><circle cx="15" cy="10" r=".8"/>',
};
export const icon = (n, s = 20) => `<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] || ''}</svg>`;

// Hoja inferior (bottom sheet)
export function sheet(html, { onMount, onClose, hist = true } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `<div class="sheet-bg"></div><div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div>`;
  const titulo = wrap.querySelector('.sheet-title');
  if (titulo) { titulo.id ||= 'sheet-titulo'; wrap.querySelector('.sheet').setAttribute('aria-labelledby', titulo.id); }
  const previo = document.activeElement;
  document.body.appendChild(wrap);
  wrap.classList.add('open-pending');
  requestAnimationFrame(() => wrap.classList.add('open'));
  let cerrada = false;
  const devolverFoco = () => { if (previo && document.contains(previo)) previo.focus({ preventScroll: true }); };
  const quitar = () => { document.removeEventListener('keydown', onKey); wrap.classList.remove('open', 'open-pending'); setTimeout(() => wrap.remove(), 220); devolverFoco(); };
  const close = () => { if (cerrada) return; cerrada = true; quitar(); onClose?.(); hist && history.state?.sheet && history.back(); };
  // Escape cierra solo la hoja de más arriba (una confirmación puede estar encima de otra hoja).
  const onKey = (e) => { if (e.key === 'Escape' && [...document.querySelectorAll('.sheet-wrap.open-pending')].pop() === wrap) { e.preventDefault(); close(); } };
  document.addEventListener('keydown', onKey);
  wrap.querySelector('.sheet-bg').onclick = close;
  wrap.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) close(); });
  if (hist) history.pushState({ sheet: 1 }, '');
  const onPop = () => { window.removeEventListener('popstate', onPop); if (!cerrada && document.body.contains(wrap)) { cerrada = true; quitar(); onClose?.(); } };
  if (hist) window.addEventListener('popstate', onPop);
  const hoja = wrap.querySelector('.sheet');
  onMount?.(hoja, close);
  if (!hoja.contains(document.activeElement)) { hoja.tabIndex = -1; hoja.focus({ preventScroll: true }); }
  return close;
}

export function toast(msg, ms = 2200) {
  const t = document.createElement('div');
  t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg;
  document.body.appendChild(t);
  requestAnimationFrame(() => t.classList.add('show'));
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, ms);
}

export function confirmar(msg, okTxt = 'Eliminar') {
  return new Promise((res) => {
    sheet(`<h3 class="sheet-title">${esc(msg)}</h3><div class="row-btns"><button class="btn ghost" data-close>Cancelar</button><button class="btn danger" id="okc">${okTxt}</button></div>`,
      { onMount: (el, close) => { el.querySelector('#okc').onclick = () => { res(true); close(); }; }, onClose: () => res(false), hist: false });
  });
}

// Enlaza un input de dinero con formato de miles mientras se escribe
export function moneyInput(el) {
  el.addEventListener('input', () => {
    const v = parseMonto(el.value);
    el.value = fmtInput(v);
  });
}
