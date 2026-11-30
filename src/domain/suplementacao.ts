import { diasEntre, somarDias } from './datas';
import { precoSuplemento } from './nutricao';
import { cargaNoPasto } from './pastos';
import type { Dados, Fornecimento, ISODate, Suplemento } from './types';

export interface PeriodoConsumo {
  inicio: ISODate;
  fim: ISODate; // exclusivo (data do abastecimento seguinte)
  dias: number;
  kgMN: number;
  cabecaDias: number;
  gCabDia: number;
  /** Consumo em % do PV (MN). */
  pctPV: number;
  /** Desvio relativo ao alvo (%). +30 = comendo 30% acima. */
  desvioPct: number;
  custoCabDia: number;
}

export interface ConsumoCocho {
  pastoId: string;
  suplemento: Suplemento;
  periodos: PeriodoConsumo[];
  /** Último abastecimento, ainda em consumo. */
  emAberto?: Fornecimento;
  /** Data prevista para acabar o suplemento do último abastecimento (pelo consumo-alvo). */
  previsaoReabastecer?: ISODate;
  mediaGCabDia: number | null;
  mediaPctPV: number | null;
  mediaDesvioPct: number | null;
}

/**
 * Consumo real de suplemento: cada abastecimento é considerado consumido até o
 * abastecimento seguinte. Cabeças e pesos são integrados dia a dia, então
 * entradas/saídas de lotes no meio do período são consideradas corretamente.
 */
export function consumoNoCocho(pastoId: string, suplementoId: string, d: Dados, hojeISO: ISODate): ConsumoCocho | null {
  const sup = d.suplementos.find((s) => s.id === suplementoId);
  if (!sup) return null;
  const forn = d.fornecimentos
    .filter((f) => f.pastoId === pastoId && f.suplementoId === suplementoId)
    .sort((a, b) => a.data.localeCompare(b.data));
  if (forn.length === 0) return null;

  const periodos: PeriodoConsumo[] = [];
  for (let i = 0; i < forn.length - 1; i++) {
    const f = forn[i]!;
    const prox = forn[i + 1]!;
    const dias = diasEntre(f.data, prox.data);
    if (dias <= 0) continue;
    let cabecaDias = 0;
    let pvDias = 0;
    for (let k = 0; k < dias; k++) {
      const c = cargaNoPasto(pastoId, d, somarDias(f.data, k));
      cabecaDias += c.cabecas;
      pvDias += c.pesoVivoTotalKg;
    }
    // Cabeças informadas no lançamento substituem a contagem automática (peso médio mantido).
    if (f.cabecasInformadas && f.cabecasInformadas > 0) {
      const pesoMedio = cabecaDias > 0 ? pvDias / cabecaDias : NaN;
      cabecaDias = f.cabecasInformadas * dias;
      pvDias = Number.isFinite(pesoMedio) ? cabecaDias * pesoMedio : NaN;
    }
    if (cabecaDias === 0) continue;
    const pctPV = Number.isFinite(pvDias) && pvDias > 0 ? (f.kgMN / pvDias) * 100 : NaN;
    periodos.push({
      inicio: f.data,
      fim: prox.data,
      dias,
      kgMN: f.kgMN,
      cabecaDias,
      gCabDia: (f.kgMN * 1000) / cabecaDias,
      pctPV,
      desvioPct: sup.consumoAlvoPctPV > 0 && Number.isFinite(pctPV) ? (pctPV / sup.consumoAlvoPctPV - 1) * 100 : 0,
      custoCabDia: (f.kgMN * precoSuplemento(sup, d, f.data)) / cabecaDias,
    });
  }

  const emAberto = forn[forn.length - 1];
  let previsaoReabastecer: ISODate | undefined;
  if (emAberto) {
    const c = cargaNoPasto(pastoId, d, hojeISO);
    const consumoAlvoDia = c.pesoVivoTotalKg * (sup.consumoAlvoPctPV / 100);
    if (consumoAlvoDia > 0) previsaoReabastecer = somarDias(emAberto.data, Math.floor(emAberto.kgMN / consumoAlvoDia));
  }

  // Médias ponderadas por cabeça-dia (períodos longos pesam mais).
  const totCD = periodos.reduce((s, p) => s + p.cabecaDias, 0);
  const media = (f: (p: PeriodoConsumo) => number) =>
    totCD > 0 ? periodos.reduce((s, p) => s + f(p) * p.cabecaDias, 0) / totCD : null;

  return {
    pastoId,
    suplemento: sup,
    periodos,
    emAberto,
    previsaoReabastecer,
    mediaGCabDia: media((p) => p.gCabDia),
    mediaPctPV: media((p) => p.pctPV),
    mediaDesvioPct: media((p) => p.desvioPct),
  };
}

/** Todas as combinações pasto × suplemento que têm abastecimento. */
export function todosCochos(d: Dados, hojeISO: ISODate): ConsumoCocho[] {
  const pares = new Set(d.fornecimentos.map((f) => `${f.pastoId}|${f.suplementoId}`));
  const out: ConsumoCocho[] = [];
  for (const par of pares) {
    const [pastoId, supId] = par.split('|') as [string, string];
    const c = consumoNoCocho(pastoId, supId, d, hojeISO);
    if (c) out.push(c);
  }
  return out;
}
