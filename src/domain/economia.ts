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

export interface ConsumoJanela {
  /** kg MN de suplemento por cabeça na janela. */
  kgMN: number;
  /** R$ por cabeça na janela (preço vigente na data de cada abastecimento). */
  custo: number;
  suplementoIds: Set<string>;
}

/**
 * Consumo e custo de suplemento POR CABEÇA de um lote numa janela [ini, fim).
 * Cada abastecimento é rateado entre os lotes do pasto pelo peso vivo × dias, e o quinhão
 * do lote é dividido pelas cabeças do dia. Base do relatório individual do animal.
 */
export function consumoPorCabecaNaJanela(lote: Lote, d: Dados, ini: ISODate, fim: ISODate, hojeISO: ISODate): ConsumoJanela {
  const out: ConsumoJanela = { kgMN: 0, custo: 0, suplementoIds: new Set() };
  if (fim <= ini) return out;
  const porCocho = new Map<string, typeof d.fornecimentos>();
  for (const f of d.fornecimentos) {
    if (!d.ocupacoes.some((o) => o.loteId === lote.id && o.pastoId === f.pastoId)) continue;
    const k = `${f.pastoId}|${f.suplementoId}`;
    porCocho.set(k, [...(porCocho.get(k) ?? []), f]);
  }
  for (const lista of porCocho.values()) {
    lista.sort((a, b) => a.data.localeCompare(b.data));
    lista.forEach((f, i) => {
      const fimPeriodo = lista[i + 1]?.data ?? (hojeISO > f.data ? hojeISO : somarDias(f.data, 1));
      const a = f.data > ini ? f.data : ini;
      const b = fimPeriodo < fim ? fimPeriodo : fim;
      if (b <= a) return;
      const diasPeriodo = Math.max(1, diasEntre(f.data, fimPeriodo));
      let pvPasto = 0;
      for (let k = 0; k < diasPeriodo; k++) pvPasto += cargaNoPasto(f.pastoId, d, somarDias(f.data, k)).pesoVivoTotalKg;
      if (pvPasto <= 0) return;
      const sup = d.suplementos.find((s) => s.id === f.suplementoId);
      const preco = sup ? precoSuplemento(sup, d, f.data) : 0;
      for (let k = 0; k < diasEntre(a, b); k++) {
        const dia = somarDias(a, k);
        const oc = ocupacaoNaData(lote.id, d.ocupacoes, dia);
        if (oc?.pastoId !== f.pastoId) continue;
        const cab = cabecasNaData(lote, d.ajustes, dia);
        if (cab <= 0) continue;
        const kgLote = (f.kgMN * cab * pesoEstimado(lote, d.pesagens, dia)) / pvPasto;
        out.kgMN += kgLote / cab;
        out.custo += (kgLote * preco) / cab;
        out.suplementoIds.add(f.suplementoId);
      }
    });
  }
  return out;
}

/** Ficha diária do lote (custos operacionais da estratégia vigente, como na versão antiga). */
export function fichaDiariaLote(lote: Lote, d: Dados, hojeISO: ISODate) {
  const cab = cabecasNaData(lote, d.ajustes, hojeISO);
  const peso = pesoEstimado(lote, d.pesagens, hojeISO);
  const supId = [...lote.estrategias].sort((a, b) => a.inicio.localeCompare(b.inicio)).filter((e) => e.inicio <= hojeISO).pop()?.suplementoId;
  const sup = d.suplementos.find((s) => s.id === supId);
  const consumoMNkg = sup ? (peso * sup.consumoAlvoPctPV) / 100 : 0;
  const preco = sup ? precoSuplemento(sup, d, hojeISO) : 0;
  return {
    cab,
    peso,
    suplemento: sup,
    investimentoTotal: cab * lote.custoAquisicaoCab,
    consumoMNkgCab: consumoMNkg,
    diariaCab: consumoMNkg * preco,
    diariaLote: consumoMNkg * preco * cab,
  };
}
