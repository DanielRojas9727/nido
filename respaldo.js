// Respaldo de datos: arma el JSON completo y el CSV de movimientos, los verifica y los entrega.
// Nunca escribe en Firestore: solo usa lo que devuelve db.exportar() (lectura).
export const VERSION_APP = 'nido-v9'; // mantener igual a la constante V de sw.js

const DEMO = new URLSearchParams(location.search).has('demo');
const CLAVE = 'nido.respaldo.ultimo' + (DEMO ? '.demo' : ''); // la demo no cuenta como respaldo real
const DIA = 864e5;

export const fechaArchivo = (d = new Date()) => d.toLocaleDateString('en-CA'); // AAAA-MM-DD en hora local
export const nombreArchivo = (prefijo, ext, d) => `${prefijo}-${fechaArchivo(d)}.${ext}`;

// Firestore puede devolver Timestamp u otros objetos: se pasan a valores JSON simples.
const plano = (v) => {
  if (v && typeof v === 'object') {
    if (typeof v.toDate === 'function') return v.toDate().toISOString();
    if (Array.isArray(v)) return v.map(plano);
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plano(x)]));
  }
  return v;
};

// Registros = documento principal + cada documento de cada colección.
export function contarRegistros(obj) {
  const c = obj?.colecciones || {};
  const porCol = Object.fromEntries(Object.entries(c).filter(([k]) => k !== 'hogar/principal').map(([k, v]) => [k, Object.keys(v || {}).length]));
  const raiz = c['hogar/principal'] ? 1 : 0;
  return { total: raiz + Object.values(porCol).reduce((a, b) => a + b, 0), raiz, porCol };
}

export function construirRespaldo(datos, { usuario, ahora = new Date() } = {}) {
  const obj = {
    app: 'nido', formato: 1, version_app: VERSION_APP,
    exportado_en: ahora.toISOString(),
    exportado_por: usuario || '',
    ...(DEMO ? { demo: true } : {}),
    colecciones: { ...(datos.raiz?.datos ? { 'hogar/principal': plano(datos.raiz.datos) } : {}), ...plano(datos.colecciones) },
  };
  return { obj, json: JSON.stringify(obj, null, 2), conteo: contarRegistros(obj) };
}

// CSV para Excel en español: UTF-8 con BOM, separador ';', montos como números enteros sin puntos de miles.
export function csvMovimientos(obj) {
  const c = obj.colecciones || {};
  const conceptos = c.conceptos || {};
  const cats = Object.fromEntries((c['hogar/principal']?.categorias || []).map((k) => [k.id, k.nombre]));
  // Texto escrito por personas: se neutraliza lo que Excel tomaría como fórmula y se citan ; " y saltos de línea.
  const txt = (s) => {
    let v = String(s ?? '');
    if (/^[=+\-@\t\r]/.test(v)) v = "'" + v;
    return /[;"\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
  };
  const filas = Object.values(c.movimientos || {})
    .sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)) || (a.ts || 0) - (b.ts || 0))
    .map((m) => {
      const k = conceptos[m.conceptoId];
      const concepto = m.tipo === 'ingreso' ? 'Ingreso extra' : (k?.nombre || 'Sin concepto');
      const categoria = m.tipo === 'ingreso' ? 'Ingreso' : (cats[k?.categoria] || k?.categoria || '');
      return [txt(m.fecha), txt(m.tipo === 'ingreso' ? 'Ingreso' : 'Gasto'), txt(concepto), txt(categoria), Math.round(+m.monto || 0), txt(m.autor), txt(m.nota)].join(';');
    });
  const csv = '﻿' + ['Fecha;Tipo;Concepto;Categoría;Monto;Quién;Nota', ...filas].join('\r\n') + '\r\n';
  return { csv, filas: filas.length };
}

// Verificación: se relee el archivo ya generado (no el objeto en memoria) y se vuelve a contar.
export async function verificar(blobJson, esperado, blobCsv, filasEsperadas) {
  const leido = JSON.parse(await blobJson.text());
  const n = contarRegistros(leido).total;
  if (leido.app !== 'nido' || leido.formato !== 1) throw new Error('El archivo generado no tiene el formato esperado');
  if (n !== esperado) throw new Error(`El archivo tiene ${n} registros y se leyeron ${esperado}`);
  if (blobCsv) {
    // Se cuentan registros, no líneas: una nota con salto de línea va entre comillas.
    const t = await blobCsv.text();
    let dentro = false, registros = 0;
    for (let i = 0; i < t.length; i++) {
      if (t[i] === '"') dentro = !dentro;
      else if (!dentro && t[i] === '\r' && t[i + 1] === '\n') registros++;
    }
    if (registros - 1 !== filasEsperadas) throw new Error('El CSV no coincide con los movimientos'); // menos el encabezado
  }
  return n;
}

// ---------- entrega ----------
export function descargar(blob, nombre) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: nombre });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
export const puedeCompartir = (files) => { try { return !!navigator.canShare?.({ files }); } catch { return false; } };
export const compartir = (files) => navigator.share({ files, title: 'Respaldo de Nido' });

// ---------- recordatorio (por dispositivo) ----------
export function ultimoRespaldo() { try { return +localStorage.getItem(CLAVE) || 0; } catch { return 0; } }
export function marcarRespaldo(ts = Date.now()) { try { localStorage.setItem(CLAVE, String(ts)); } catch { /* almacenamiento bloqueado: solo se pierde el recordatorio */ } }
export const diasDesde = (ts, ahora = Date.now()) => (ts ? Math.floor((ahora - ts) / DIA) : null);
export const necesitaRespaldo = (ahora = Date.now()) => { const d = diasDesde(ultimoRespaldo(), ahora); return d === null || d > 30; };
export const textoUltimo = (ts = ultimoRespaldo()) => {
  const d = diasDesde(ts);
  return d === null ? 'Nunca en este dispositivo' : d === 0 ? 'Hoy' : d === 1 ? 'Ayer' : `Hace ${d} días`;
};
