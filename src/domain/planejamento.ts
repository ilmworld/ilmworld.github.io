import { diasEntre, somarDias } from './datas';
import { msSuplemento, precoSuplemento } from './nutricao';
import type { Cenario, Dados, Estacao, ISODate, Lote, Parametros, Suplemento } from './types';
import { KG_POR_ARROBA } from './zootecnia';

export const ESTACOES: { id: Estacao; nome: string; cor: string }[] = [
  { id: 'aguas', nome: 'Águas', cor: '#4c8f3c' },
  { id: 'transicaoAguasSeca', nome: 'Transição águas→seca', cor: '#c9a227' },
  { id: 'seca', nome: 'Seca', cor: '#b5652b' },
  { id: 'transicaoSecaAguas', nome: 'Transição seca→águas', cor: '#5f9bb3' },
];
export const nomeEstacao = (e: Estacao) => ESTACOES.find((x) => x.id === e)?.nome ?? e;

/** Estação do ano numa data, pelos meses de início configurados. */
export function estacaoDaData(data: ISODate, inicio: Parametros['inicioEstacoes']): Estacao {
  const mes = Number(data.slice(5, 7));
  const ordem = (Object.entries(inicio) as [Estacao, number][]).sort((a, b) => a[1] - b[1]);
  let atual = ordem[ordem.length - 1]![0]; // antes do 1º início do ano, vale a última estação do ano anterior
  for (const [e, m] of ordem) if (mes >= m) atual = e;
  return atual;
}

/** GMD esperado de uma estratégia numa estação. */
export function gmdDaEstrategia(s: Suplemento | undefined, e: Estacao, padrao: number): number {
  if (!s) return padrao;
  if (s.gmdSazonal) return s.gmdSazonal[e];
  return s.gmdEsperadoKg ?? padrao;
}

export interface TrechoPlano {
  estacao: Estacao;
  inicio: ISODate;
  dias: number;
  suplemento?: Suplemento;
  gmd: number;
  pesoInicial: number;
  ganhoKg: number;
  custoCab: number;
}

/**
 * Projeção de 12 meses do lote seguindo a estratégia definida para cada estação.
 * Os trechos seguem o calendário real a partir da data inicial.
 */
export function projecaoAnual(lote: Lote, estrategias: Partial<Record<Estacao, string>>, d: Dados, inicio: ISODate, pesoInicial: number) {
  const trechos: TrechoPlano[] = [];
  let peso = pesoInicial;
  let dia = inicio;
  const fimAno = somarDias(inicio, 365);
  while (dia < fimAno) {
    const e = estacaoDaData(dia, d.parametros.inicioEstacoes);
    let fim = dia;
    while (fim < fimAno && estacaoDaData(fim, d.parametros.inicioEstacoes) === e) fim = somarDias(fim, 1);
    const dias = diasEntre(dia, fim);
    const sup = d.suplementos.find((s) => s.id === estrategias[e]);
    const gmd = gmdDaEstrategia(sup, e, lote.gmdPrevistoKg);
    const ganho = gmd * dias;
    const pesoMedio = peso + ganho / 2;
    const custo = sup ? pesoMedio * (sup.consumoAlvoPctPV / 100) * precoSuplemento(sup, d, dia) * dias : 0;
    trechos.push({ estacao: e, inicio: dia, dias, suplemento: sup, gmd, pesoInicial: peso, ganhoKg: ganho, custoCab: custo });
    peso += ganho;
    dia = fim;
  }
  const ganhoTotal = peso - pesoInicial;
  const p = d.parametros;
  const arrobasGanhas = (peso * p.rendimentoCarcacaSaidaPct) / 100 / KG_POR_ARROBA - (pesoInicial * p.rendimentoCarcacaSaidaPct) / 100 / KG_POR_ARROBA;
  const custoNutricaoCab = trechos.reduce((s, t) => s + t.custoCab, 0);
  return {
    trechos,
    pesoFinal: peso,
    ganhoTotal,
    arrobasGanhas,
    custoNutricaoCab,
    custoArrobaProduzida: arrobasGanhas > 0 ? custoNutricaoCab / arrobasGanhas : Infinity,
    faturamentoArrobasGanhas: arrobasGanhas * p.precoArrobaVenda,
    margemCab: arrobasGanhas * p.precoArrobaVenda - custoNutricaoCab,
  };
}

/* ---------------- Comparador de cenários ---------------- */

export function resultadoCenario(c: Cenario, d: Pick<Dados, 'suplementos' | 'alimentos'>, hojeISO: ISODate) {
  let peso = c.pesoInicialKg;
  let dias = 0;
  let custoNutriCab = 0;
  let consumoKgCab = 0;
  const periodos = c.periodos.map((p) => {
    const sup = p.suplementoId ? d.suplementos.find((s) => s.id === p.suplementoId) : undefined;
    const preco = sup ? precoSuplemento(sup, d, hojeISO) : p.precoKgMN;
    const ms = sup ? msSuplemento(sup, d, hojeISO) : p.msPct;
    const ganho = p.gmdKg * p.dias;
    const pesoMedio = peso + ganho / 2;
    const consumo = pesoMedio * (p.consumoPctPV / 100) * p.dias;
    const custo = consumo * preco;
    const r = { ...p, preco, ms, pesoInicial: peso, ganho, consumoKg: consumo, custo, nomeSuplemento: sup?.nome };
    peso += ganho;
    dias += p.dias;
    custoNutriCab += custo;
    consumoKgCab += consumo;
    return r;
  });
  const arrobaEntrada = (c.pesoInicialKg * c.rendEntradaPct) / 100 / KG_POR_ARROBA;
  const arrobaSaida = (peso * c.rendSaidaPct) / 100 / KG_POR_ARROBA;
  const arrobasProduzidas = arrobaSaida - arrobaEntrada;
  const custoCompraCab = arrobaEntrada * c.precoArrobaCompra;
  const receitaCab = arrobaSaida * c.precoArrobaVenda;
  const custoFixoCab = (c.custoFixoCabDia ?? 0) * dias;
  const lucroCab = receitaCab - custoCompraCab - custoNutriCab - custoFixoCab;
  return {
    periodos,
    diasTotais: dias,
    gmdMedio: dias > 0 ? (peso - c.pesoInicialKg) / dias : 0,
    pesoFinal: peso,
    carcacaFinalKg: (peso * c.rendSaidaPct) / 100,
    arrobasProduzidas,
    custoNutriCab,
    custoNutriLote: custoNutriCab * c.cabecas,
    consumoKgCab,
    custoFixoCab,
    custoArrobaProduzida: arrobasProduzidas > 0 ? (custoNutriCab + custoFixoCab) / arrobasProduzidas : Infinity,
    custoCompraCab,
    receitaCab,
    lucroCab,
    lucroLote: lucroCab * c.cabecas,
  };
}
