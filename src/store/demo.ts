import { hoje, somarDias } from '../domain/datas';
import type { Dados, Parametros } from '../domain/types';

export const PARAMETROS_PADRAO: Parametros = {
  precoArrobaVenda: 310,
  rendimentoCarcacaEntradaPct: 50,
  rendimentoCarcacaSaidaPct: 53,
  custoFixoCabDia: 1.6,
  consumoForragemPctPV: 2.3,
  eficienciaPastejoPct: 50,
  toleranciaConsumoPct: 25,
  diasMaxSemPesagem: 60,
};

export function dadosVazios(): Dados {
  return {
    versao: 2,
    fazenda: { nome: 'Minha Fazenda', cidade: '' },
    parametros: { ...PARAMETROS_PADRAO },
    pastos: [], avaliacoes: [], lotes: [], ajustes: [], pesagens: [], ocupacoes: [], alimentos: [], suplementos: [], logsSuplementos: [], fornecimentos: [],
  };
}

/** Dados de exemplo com datas relativas a hoje, para a demo nunca "envelhecer". */
export function dadosDemo(): Dados {
  const h = hoje();
  const d = (n: number) => somarDias(h, n);
  return {
    versao: 2,
    fazenda: { nome: 'Fazenda Demonstração', cidade: 'Redenção - PA' },
    parametros: { ...PARAMETROS_PADRAO },
    pastos: [
      { id: 'p1', nome: 'Pasto da Sede', retiro: 'Sede', areaHa: 42, capim: 'Marandu', residuoKgMSHa: 1800, taxaAcumuloKgMSHaDia: 45 },
      { id: 'p2', nome: 'Grotão', retiro: 'Sede', areaHa: 30, capim: 'Mombaça', residuoKgMSHa: 2200, taxaAcumuloKgMSHaDia: 20 },
      { id: 'p3', nome: 'Invernada Nova', retiro: 'Retiro Norte', areaHa: 65, capim: 'Piatã', residuoKgMSHa: 1800, taxaAcumuloKgMSHaDia: 55 },
      { id: 'p4', nome: 'Beira-Rio', retiro: 'Retiro Norte', areaHa: 25, capim: 'Humidícola', residuoKgMSHa: 1500, taxaAcumuloKgMSHaDia: 35 },
    ],
    avaliacoes: [
      { id: 'a1', pastoId: 'p1', data: d(-20), massaKgMSHa: 3600, alturaCm: 30 },
      { id: 'a2', pastoId: 'p2', data: d(-25), massaKgMSHa: 3300, alturaCm: 45 },
      { id: 'a3', pastoId: 'p3', data: d(-10), massaKgMSHa: 4200, alturaCm: 35 },
      { id: 'a4', pastoId: 'p4', data: d(-45), massaKgMSHa: 3800 },
    ],
    lotes: [
      { id: 'l1', nome: 'Garrotes Nelore 01', categoria: 'garrote', dataEntrada: d(-150), cabecasEntrada: 120, pesoEntradaKg: 255, custoAquisicaoCab: 2900, gmdPrevistoKg: 0.55, pesoAlvoKg: 480 },
      { id: 'l2', nome: 'Garrotes Nelore 02', categoria: 'garrote', dataEntrada: d(-90), cabecasEntrada: 85, pesoEntradaKg: 290, custoAquisicaoCab: 3150, gmdPrevistoKg: 0.6, pesoAlvoKg: 480 },
      { id: 'l3', nome: 'Bois Terminação', categoria: 'boi', dataEntrada: d(-70), cabecasEntrada: 60, pesoEntradaKg: 410, custoAquisicaoCab: 4100, gmdPrevistoKg: 0.75, pesoAlvoKg: 540 },
    ],
    ajustes: [
      { id: 'aj1', loteId: 'l1', data: d(-100), delta: -2, motivo: 'morte', obs: 'Picada de cobra / tristeza' },
      { id: 'aj2', loteId: 'l2', data: d(-40), delta: -1, motivo: 'morte' },
    ],
    pesagens: [
      { id: 'w1', loteId: 'l1', data: d(-95), pesoMedioKg: 286, cabecasPesadas: 118 },
      { id: 'w2', loteId: 'l1', data: d(-40), pesoMedioKg: 318, cabecasPesadas: 117 },
      { id: 'w3', loteId: 'l2', data: d(-35), pesoMedioKg: 312, cabecasPesadas: 84 },
      { id: 'w4', loteId: 'l3', data: d(-20), pesoMedioKg: 446, cabecasPesadas: 60 },
    ],
    ocupacoes: [
      { id: 'o1', loteId: 'l1', pastoId: 'p3', inicio: d(-150), fim: d(-60) },
      { id: 'o2', loteId: 'l1', pastoId: 'p1', inicio: d(-60) },
      { id: 'o3', loteId: 'l2', pastoId: 'p2', inicio: d(-90) },
      { id: 'o4', loteId: 'l3', pastoId: 'p3', inicio: d(-55) },
    ],
    alimentos: [
      { id: 'al1', nome: 'Milho moído', categoria: 'energetico', precoKgMN: 1.2, msPct: 88, nutrientes: { ndt: 85, pb: 9, ee: 4, fdn: 12, fda: 3.5, ca: 0.3, p: 2.8, k: 3.5, s: 1.1, mg: 1.2 }, precos: [{ data: d(-20), precoKgMN: 1.35 }] },
      { id: 'al2', nome: 'Farelo de soja', categoria: 'proteico', precoKgMN: 2.5, msPct: 89, nutrientes: { ndt: 81, pb: 48, ee: 2, fdn: 14, fda: 9, ca: 3.5, p: 6.5, k: 22, s: 4.4, mg: 3 }, precos: [] },
      { id: 'al3', nome: 'Ureia pecuária', categoria: 'nnp', precoKgMN: 3.8, msPct: 99, nutrientes: { pb: 281, nnp: 281 }, precos: [] },
      { id: 'al4', nome: 'Sal branco', categoria: 'mineral', precoKgMN: 0.9, msPct: 99, nutrientes: { na: 390, cl: 600 }, precos: [] },
      { id: 'al5', nome: 'Núcleo mineral', categoria: 'mineral', precoKgMN: 6.5, msPct: 98, nutrientes: { ca: 150, p: 60, na: 100, s: 20, mg: 10, co: 80, cu: 1500, i: 70, mn: 1200, se: 20, zn: 4000 }, aditivo: 'Monensina', precos: [] },
    ],
    suplementos: [
      { id: 's1', nome: 'Mineral 80 P', tipo: 'mineral', modo: 'comercial', precoKgMN: 4.1, msPct: 97, nutrientes: { ca: 160, p: 80, na: 120, s: 20, co: 80, cu: 1500, i: 75, mn: 1300, se: 18, zn: 4500 }, ingredientes: [], consumoAlvoPctPV: 0.025, fornecidoEmSacos: true, pesoSacoKg: 25, ativo: true },
      { id: 's2', nome: 'Proteinado Águas 0,1%', tipo: 'proteinado', modo: 'mistura', precoKgMN: 0, msPct: 0, ingredientes: [
        { alimentoId: 'al1', inclusaoMSPct: 40 }, { alimentoId: 'al2', inclusaoMSPct: 25 }, { alimentoId: 'al3', inclusaoMSPct: 8 },
        { alimentoId: 'al4', inclusaoMSPct: 17 }, { alimentoId: 'al5', inclusaoMSPct: 10 },
      ], consumoAlvoPctPV: 0.1, gmdEsperadoKg: 0.6, fornecidoEmSacos: true, pesoSacoKg: 30, ativo: true },
      { id: 's3', nome: 'Proteico-energético 0,3%', tipo: 'proteico-energetico', modo: 'comercial', precoKgMN: 1.95, msPct: 89, nutrientes: { ndt: 72, pb: 30 }, ingredientes: [], consumoAlvoPctPV: 0.3, gmdSazonal: { aguas: 0.8, transicaoAguasSeca: 0.6, seca: 0.45, transicaoSecaAguas: 0.55 }, fornecidoEmSacos: true, pesoSacoKg: 40, ativo: true },
    ],
    logsSuplementos: [],
    fornecimentos: [
      // Pasto da Sede — proteinado, consumo subindo acima do alvo
      { id: 'f1', pastoId: 'p1', suplementoId: 's2', data: d(-56), kgMN: 600 },
      { id: 'f2', pastoId: 'p1', suplementoId: 's2', data: d(-42), kgMN: 630 },
      { id: 'f3', pastoId: 'p1', suplementoId: 's2', data: d(-30), kgMN: 570 },
      { id: 'f4', pastoId: 'p1', suplementoId: 's2', data: d(-19), kgMN: 570 },
      { id: 'f5', pastoId: 'p1', suplementoId: 's2', data: d(-8), kgMN: 540 },
      // Grotão — mineral, abaixo do alvo no último período
      { id: 'f6', pastoId: 'p2', suplementoId: 's1', data: d(-60), kgMN: 100 },
      { id: 'f7', pastoId: 'p2', suplementoId: 's1', data: d(-46), kgMN: 100 },
      { id: 'f8', pastoId: 'p2', suplementoId: 's1', data: d(-32), kgMN: 100 },
      { id: 'f9', pastoId: 'p2', suplementoId: 's1', data: d(-18), kgMN: 75 },
      { id: 'f10', pastoId: 'p2', suplementoId: 's1', data: d(-4), kgMN: 100 },
      // Invernada — proteico-energético para terminação
      { id: 'f11', pastoId: 'p3', suplementoId: 's3', data: d(-50), kgMN: 800 },
      { id: 'f12', pastoId: 'p3', suplementoId: 's3', data: d(-40), kgMN: 800 },
      { id: 'f13', pastoId: 'p3', suplementoId: 's3', data: d(-30), kgMN: 800 },
      { id: 'f14', pastoId: 'p3', suplementoId: 's3', data: d(-20), kgMN: 800 },
      { id: 'f15', pastoId: 'p3', suplementoId: 's3', data: d(-10), kgMN: 800 },
    ],
  };
}
