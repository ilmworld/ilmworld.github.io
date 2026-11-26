import type { ISODate } from './types';

/**
 * Datas como 'YYYY-MM-DD' em horário LOCAL.
 * Atenção: `new Date().toISOString().split('T')[0]` devolve a data em UTC —
 * no Brasil, depois das 21h, isso já é "amanhã". Use sempre `hoje()`.
 */
export function hoje(ref: Date = new Date()): ISODate {
  const y = ref.getFullYear();
  const m = String(ref.getMonth() + 1).padStart(2, '0');
  const d = String(ref.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function toUTC(d: ISODate): number {
  const [y, m, day] = d.split('-').map(Number);
  return Date.UTC(y ?? 1970, (m ?? 1) - 1, day ?? 1);
}

/** Dias corridos de `a` até `b` (b - a). */
export function diasEntre(a: ISODate, b: ISODate): number {
  return Math.round((toUTC(b) - toUTC(a)) / 86_400_000);
}

export function somarDias(d: ISODate, dias: number): ISODate {
  const t = new Date(toUTC(d) + dias * 86_400_000);
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`;
}

export function fmtData(d: ISODate | undefined): string {
  if (!d) return '—';
  const [y, m, day] = d.split('-');
  return `${day}/${m}/${y}`;
}

export function maxData(a: ISODate, b: ISODate): ISODate {
  return a > b ? a : b;
}
export function minData(a: ISODate, b: ISODate): ISODate {
  return a < b ? a : b;
}
