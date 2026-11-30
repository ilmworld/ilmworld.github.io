import { diasEntre } from './datas';
import type { AjusteCabecas, ISODate, Lote, Ocupacao, Pesagem } from './types';

export const KG_POR_UA = 450;
export const KG_POR_ARROBA = 15;

export function cabecasNaData(lote: Lote, ajustes: AjusteCabecas[], data: ISODate): number {
  if (data < lote.dataEntrada) return 0;
  const delta = ajustes
    .filter((a) => a.loteId === lote.id && a.data <= data)
    .reduce((s, a) => s + a.delta, 0);
  return Math.max(0, lote.cabecasEntrada + delta);
}

export interface PontoPeso {
  data: ISODate;
  dia: number; // dias desde a entrada
  peso: number;
  origem: 'entrada' | 'pesagem' | 'recalculo';
}

/** Série de pesos reais do lote: entrada + pesagens, em ordem cronológica. */
export function seriePesos(lote: Lote, pesagens: Pesagem[]): PontoPeso[] {
  const pts: PontoPeso[] = [
    { data: lote.dataEntrada, dia: 0, peso: lote.pesoEntradaKg, origem: 'entrada' },
  ];
  pesagens
    .filter((p) => p.loteId === lote.id && p.data >= lote.dataEntrada)
    .sort((a, b) => a.data.localeCompare(b.data))
    .forEach((p) =>
      pts.push({ data: p.data, dia: diasEntre(lote.dataEntrada, p.data), peso: p.pesoMedioKg, origem: p.tipo === 'calculada' ? 'recalculo' : 'pesagem' }),
    );
  return pts;
}

/**
 * Pontos usados no GMD: a partir da última média recalculada (unificação/apartação muda a
 * composição do lote — misturar pesos de antes e depois distorce o ganho).
 */
function pontosParaGmd(lote: Lote, pesagens: Pesagem[]): PontoPeso[] {
  const pts = seriePesos(lote, pesagens);
  let ini = 0;
  pts.forEach((p, i) => { if (p.origem === 'recalculo') ini = i; });
  return pts.slice(ini);
}

/**
 * GMD real do lote (kg/dia) por regressão linear sobre todos os pontos de peso.
 * A regressão é menos sensível a uma pesagem "ruim" (animal cheio/vazio) do que
 * pegar só o primeiro e o último ponto. Retorna null sem pesagens.
 */
export function gmdReal(lote: Lote, pesagens: Pesagem[]): number | null {
  const pts = pontosParaGmd(lote, pesagens);
  if (pts.length < 2) return null;
  const n = pts.length;
  const mx = pts.reduce((s, p) => s + p.dia, 0) / n;
  const my = pts.reduce((s, p) => s + p.peso, 0) / n;
  let num = 0;
  let den = 0;
  for (const p of pts) {
    num += (p.dia - mx) * (p.peso - my);
    den += (p.dia - mx) ** 2;
  }
  return den === 0 ? null : num / den;
}

/** GMD entre as duas últimas pesagens — mostra a tendência recente (efeito da época). */
export function gmdUltimoPeriodo(lote: Lote, pesagens: Pesagem[]): number | null {
  const pts = pontosParaGmd(lote, pesagens);
  if (pts.length < 2) return null;
  const a = pts[pts.length - 2]!;
  const b = pts[pts.length - 1]!;
  const d = b.dia - a.dia;
  return d > 0 ? (b.peso - a.peso) / d : null;
}

/** GMD usado nas projeções: real (se houver pesagem) ou previsto. */
export function gmdEfetivo(lote: Lote, pesagens: Pesagem[]): number {
  return gmdReal(lote, pesagens) ?? lote.gmdPrevistoKg;
}

/** Peso médio estimado numa data: último peso medido + GMD efetivo × dias. */
export function pesoEstimado(lote: Lote, pesagens: Pesagem[], data: ISODate): number {
  const pts = seriePesos(lote, pesagens).filter((p) => p.data <= data);
  const ult = pts[pts.length - 1] ?? { data: lote.dataEntrada, peso: lote.pesoEntradaKg };
  return ult.peso + gmdEfetivo(lote, pesagens) * Math.max(0, diasEntre(ult.data, data));
}

export function ultimaPesagem(loteId: string, pesagens: Pesagem[]): Pesagem | undefined {
  return pesagens
    .filter((p) => p.loteId === loteId)
    .sort((a, b) => b.data.localeCompare(a.data))[0];
}

/** Ocupação vigente de um lote numa data. */
export function ocupacaoNaData(loteId: string, ocupacoes: Ocupacao[], data: ISODate): Ocupacao | undefined {
  return ocupacoes.find((o) => o.loteId === loteId && o.inicio <= data && (!o.fim || o.fim > data));
}

export function lotesNoPasto(pastoId: string, ocupacoes: Ocupacao[], data: ISODate): string[] {
  return ocupacoes
    .filter((o) => o.pastoId === pastoId && o.inicio <= data && (!o.fim || o.fim > data))
    .map((o) => o.loteId);
}

/** Estratégia nutricional vigente do lote numa data. */
export function estrategiaVigente(lote: Lote, data: ISODate): string | undefined {
  return [...lote.estrategias].sort((a, b) => a.inicio.localeCompare(b.inicio)).filter((e) => e.inicio <= data).pop()?.suplementoId;
}

export function lotesAtivos(lotes: Lote[]): Lote[] {
  return lotes.filter((l) => !l.encerrado);
}

/** UA de uma quantidade de cabeças com dado peso médio. */
export const ua = (cabecas: number, pesoKg: number) => (cabecas * pesoKg) / KG_POR_UA;
