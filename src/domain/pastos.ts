import { diasEntre, somarDias } from './datas';
import type { AvaliacaoForragem, Dados, ISODate, Pasto } from './types';
import { cabecasNaData, KG_POR_UA, lotesNoPasto, pesoEstimado } from './zootecnia';

export interface Carga {
  loteIds: string[];
  cabecas: number;
  pesoVivoTotalKg: number;
  ua: number;
}

export function cargaNoPasto(pastoId: string, d: Dados, data: ISODate): Carga {
  const loteIds = lotesNoPasto(pastoId, d.ocupacoes, data);
  let cabecas = 0;
  let pv = 0;
  for (const id of loteIds) {
    const lote = d.lotes.find((l) => l.id === id);
    if (!lote) continue;
    const cab = cabecasNaData(lote, d.ajustes, data);
    cabecas += cab;
    pv += cab * pesoEstimado(lote, d.pesagens, data);
  }
  return { loteIds, cabecas, pesoVivoTotalKg: pv, ua: pv / KG_POR_UA };
}

export function ultimaAvaliacao(pastoId: string, avaliacoes: AvaliacaoForragem[], ate: ISODate): AvaliacaoForragem | undefined {
  return avaliacoes
    .filter((a) => a.pastoId === pastoId && a.data <= ate)
    .sort((a, b) => b.data.localeCompare(a.data))[0];
}

export type StatusPasto = 'sem-avaliacao' | 'vazio' | 'critico' | 'atencao' | 'ok' | 'sobra';

export interface SituacaoPasto {
  pasto: Pasto;
  carga: Carga;
  uaHa: number;
  avaliacao?: AvaliacaoForragem;
  /** Massa estimada hoje, descontando o consumo e somando o crescimento desde a avaliação. */
  massaAtualKgMSHa: number | null;
  /** Variação diária da massa (kg MS/ha/dia) com a carga atual. Negativo = pasto baixando. */
  saldoDiarioKgMSHa: number | null;
  /** Dias até atingir o resíduo com a carga atual. Infinity = pasto estável ou crescendo. */
  diasDeCapim: number | null;
  /** Lotação que o crescimento atual sustenta indefinidamente (UA/ha). */
  lotacaoEquilibrioUaHa: number;
  status: StatusPasto;
}

/** Variação diária da massa por ha: crescimento − (consumo / eficiência). */
function saldoDiario(pasto: Pasto, pvKg: number, d: Dados): number {
  const p = d.parametros;
  const consumoKgMS = pvKg * (p.consumoForragemPctPV / 100);
  const efic = Math.max(0.05, p.eficienciaPastejoPct / 100);
  const desapareceHa = pasto.areaHa > 0 ? consumoKgMS / efic / pasto.areaHa : 0;
  return pasto.taxaAcumuloKgMSHaDia - desapareceHa;
}

export function situacaoPasto(pasto: Pasto, d: Dados, data: ISODate): SituacaoPasto {
  const carga = cargaNoPasto(pasto.id, d, data);
  const uaHa = pasto.areaHa > 0 ? carga.ua / pasto.areaHa : 0;
  const p = d.parametros;
  const consumoUA = KG_POR_UA * (p.consumoForragemPctPV / 100);
  const lotacaoEquilibrioUaHa = consumoUA > 0 ? (pasto.taxaAcumuloKgMSHaDia * (p.eficienciaPastejoPct / 100)) / consumoUA : 0;

  const avaliacao = ultimaAvaliacao(pasto.id, d.avaliacoes, data);
  if (!avaliacao) {
    return { pasto, carga, uaHa, massaAtualKgMSHa: null, saldoDiarioKgMSHa: null, diasDeCapim: null, lotacaoEquilibrioUaHa, status: 'sem-avaliacao' };
  }

  // Simula dia a dia desde a avaliação (a carga pode ter mudado no período).
  let massa = avaliacao.massaKgMSHa;
  const n = diasEntre(avaliacao.data, data);
  for (let i = 0; i < n; i++) {
    const dia = somarDias(avaliacao.data, i);
    massa = Math.max(0, massa + saldoDiario(pasto, cargaNoPasto(pasto.id, d, dia).pesoVivoTotalKg, d));
  }

  const saldo = saldoDiario(pasto, carga.pesoVivoTotalKg, d);
  const acimaResiduo = massa - pasto.residuoKgMSHa;
  const diasDeCapim = saldo >= 0 ? Infinity : Math.max(0, acimaResiduo / -saldo);

  let status: StatusPasto;
  if (carga.cabecas === 0) status = 'vazio';
  else if (diasDeCapim < 15) status = 'critico';
  else if (diasDeCapim < 30) status = 'atencao';
  else if (saldo > 0 && uaHa < lotacaoEquilibrioUaHa * 0.6) status = 'sobra';
  else status = 'ok';

  return { pasto, carga, uaHa, avaliacao, massaAtualKgMSHa: massa, saldoDiarioKgMSHa: saldo, diasDeCapim, lotacaoEquilibrioUaHa, status };
}

/** Capim predominante (maior proporção) — para listas e filtros. */
export function capimPrincipal(p: Pasto): string {
  return [...p.capins].sort((a, b) => b.proporcao - a.proporcao)[0]?.nome ?? '—';
}

export function descricaoCapins(p: Pasto): string {
  if (p.capins.length === 0) return '—';
  if (p.capins.length === 1) return p.capins[0]!.nome;
  return p.capins.map((c) => `${c.nome} ${c.proporcao}%`).join(' · ');
}

export const NOME_AGUA: Record<Pasto['tipoAgua'], string> = {
  bebedouro: 'Bebedouro artificial',
  represa: 'Represa natural',
  rio_corrego: 'Córrego / rio',
};
