import { diasEntre, somarDias } from './datas';
import { precoSuplemento } from './nutricao';
import { cargaNoPasto } from './pastos';
import type { Dados, ISODate, Lote } from './types';
import { cabecasNaData, gmdEfetivo, KG_POR_ARROBA, ocupacaoNaData, pesoEstimado } from './zootecnia';

export interface EntradaProjecao {
  pesoEntradaKg: number;
  pesoAtualKg: number;
  pesoAlvoKg: number;
  diasDecorridos: number;
  gmdKg: number;
  custoAquisicaoCab: number;
  custoSuplementoRealizadoCab: number;
  /** Custo futuro de suplemento por cabeça/dia (R$). */
  custoSuplementoCabDia: number;
  custoFixoCabDia: number;
  rendEntradaPct: number;
  rendSaidaPct: number;
  precoArroba: number;
}

export interface Projecao {
  diasRestantes: number;
  diasTotais: number;
  arrobasEntrada: number;
  arrobasSaida: number;
  arrobasProduzidas: number;
  custoSuplementoTotalCab: number;
  custoFixoTotalCab: number;
  custoProducaoCab: number; // suplemento + fixo
  custoTotalCab: number; // + aquisição
  custoArrobaProduzida: number;
  receitaCab: number;
  margemCab: number;
  /** Rentabilidade sobre o capital, ao mês (%). */
  rentabilidadeMesPct: number;
  /** Preço da @ que zera a margem. */
  precoEquilibrioArroba: number;
}

export function projetar(e: EntradaProjecao): Projecao {
  const faltaKg = Math.max(0, e.pesoAlvoKg - e.pesoAtualKg);
  const diasRestantes = e.gmdKg > 0 ? Math.ceil(faltaKg / e.gmdKg) : Infinity;
  const diasTotais = e.diasDecorridos + diasRestantes;

  const arrobasEntrada = (e.pesoEntradaKg * e.rendEntradaPct) / 100 / KG_POR_ARROBA;
  const arrobasSaida = (e.pesoAlvoKg * e.rendSaidaPct) / 100 / KG_POR_ARROBA;
  const arrobasProduzidas = arrobasSaida - arrobasEntrada;

  const custoSuplementoTotalCab = e.custoSuplementoRealizadoCab + e.custoSuplementoCabDia * diasRestantes;
  const custoFixoTotalCab = e.custoFixoCabDia * diasTotais;
  const custoProducaoCab = custoSuplementoTotalCab + custoFixoTotalCab;
  const custoTotalCab = custoProducaoCab + e.custoAquisicaoCab;
  const receitaCab = arrobasSaida * e.precoArroba;
  const margemCab = receitaCab - custoTotalCab;
  const meses = diasTotais / 30.4;

  return {
    diasRestantes,
    diasTotais,
    arrobasEntrada,
    arrobasSaida,
    arrobasProduzidas,
    custoSuplementoTotalCab,
    custoFixoTotalCab,
    custoProducaoCab,
    custoTotalCab,
    custoArrobaProduzida: arrobasProduzidas > 0 ? custoProducaoCab / arrobasProduzidas : Infinity,
    receitaCab,
    margemCab,
    rentabilidadeMesPct: custoTotalCab > 0 && meses > 0 ? (margemCab / custoTotalCab / meses) * 100 : 0,
    precoEquilibrioArroba: arrobasSaida > 0 ? custoTotalCab / arrobasSaida : Infinity,
  };
}

/**
 * Custo de suplemento já gasto com o lote, por cabeça.
 * Cada abastecimento é rateado entre os lotes do pasto pelo peso vivo × dias (quem é
 * maior e ficou mais tempo comeu mais).
 */
export function custoSuplementoRealizadoCab(lote: Lote, d: Dados, hojeISO: ISODate): number {
  let custoLote = 0;
  const porCocho = new Map<string, typeof d.fornecimentos>();
  for (const f of d.fornecimentos) {
    const k = `${f.pastoId}|${f.suplementoId}`;
    porCocho.set(k, [...(porCocho.get(k) ?? []), f]);
  }
  for (const lista of porCocho.values()) {
    lista.sort((a, b) => a.data.localeCompare(b.data));
    lista.forEach((f, i) => {
      const fim = lista[i + 1]?.data ?? hojeISO;
      const dias = Math.max(1, diasEntre(f.data, fim));
      let pvLote = 0;
      let pvTotal = 0;
      for (let k = 0; k < dias; k++) {
        const dia = somarDias(f.data, k);
        const c = cargaNoPasto(f.pastoId, d, dia);
        pvTotal += c.pesoVivoTotalKg;
        if (c.loteIds.includes(lote.id)) pvLote += cabecasNaData(lote, d.ajustes, dia) * pesoEstimado(lote, d.pesagens, dia);
      }
      const sup = d.suplementos.find((s) => s.id === f.suplementoId);
      if (pvTotal > 0 && sup) custoLote += f.kgMN * precoSuplemento(sup, d, f.data) * (pvLote / pvTotal);
    });
  }
  const cab = cabecasNaData(lote, d.ajustes, hojeISO);
  return cab > 0 ? custoLote / cab : 0;
}

/** Suplemento atualmente fornecido no pasto do lote (último abastecimento). */
export function suplementoAtualDoLote(lote: Lote, d: Dados, hojeISO: ISODate) {
  const oc = ocupacaoNaData(lote.id, d.ocupacoes, hojeISO);
  if (!oc) return undefined;
  const ult = d.fornecimentos
    .filter((f) => f.pastoId === oc.pastoId)
    .sort((a, b) => b.data.localeCompare(a.data))[0];
  return ult ? d.suplementos.find((s) => s.id === ult.suplementoId) : undefined;
}

export function entradaDoLote(lote: Lote, d: Dados, hojeISO: ISODate): EntradaProjecao {
  const pesoAtual = pesoEstimado(lote, d.pesagens, hojeISO);
  const sup = suplementoAtualDoLote(lote, d, hojeISO);
  const pesoMedioFuturo = (pesoAtual + Math.max(pesoAtual, lote.pesoAlvoKg)) / 2;
  const p = d.parametros;
  return {
    pesoEntradaKg: lote.pesoEntradaKg,
    pesoAtualKg: pesoAtual,
    pesoAlvoKg: lote.pesoAlvoKg,
    diasDecorridos: Math.max(0, diasEntre(lote.dataEntrada, hojeISO)),
    gmdKg: gmdEfetivo(lote, d.pesagens),
    custoAquisicaoCab: lote.custoAquisicaoCab,
    custoSuplementoRealizadoCab: custoSuplementoRealizadoCab(lote, d, hojeISO),
    custoSuplementoCabDia: sup ? pesoMedioFuturo * (sup.consumoAlvoPctPV / 100) * precoSuplemento(sup, d, hojeISO) : 0,
    custoFixoCabDia: p.custoFixoCabDia,
    rendEntradaPct: p.rendimentoCarcacaEntradaPct,
    rendSaidaPct: p.rendimentoCarcacaSaidaPct,
    precoArroba: p.precoArrobaVenda,
  };
}
