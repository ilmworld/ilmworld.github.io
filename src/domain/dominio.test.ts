import { diasEntre, hoje, somarDias } from './datas';
import { projetar } from './economia';
import { situacaoPasto } from './pastos';
import { consumoNoCocho } from './suplementacao';
import type { Dados } from './types';
import { cabecasNaData, gmdReal, pesoEstimado } from './zootecnia';

function base(): Dados {
  return {
    versao: 1,
    fazenda: { nome: 'Teste', cidade: '' },
    parametros: {
      precoArrobaVenda: 300,
      rendimentoCarcacaEntradaPct: 50,
      rendimentoCarcacaSaidaPct: 52,
      custoFixoCabDia: 1,
      consumoForragemPctPV: 2.5,
      eficienciaPastejoPct: 50,
      toleranciaConsumoPct: 25,
      diasMaxSemPesagem: 60,
    },
    pastos: [{ id: 'p1', nome: 'P1', retiro: 'R', areaHa: 10, capim: 'Marandu', residuoKgMSHa: 1500, taxaAcumuloKgMSHaDia: 0 }],
    avaliacoes: [{ id: 'a1', pastoId: 'p1', data: '2026-01-01', massaKgMSHa: 3000 }],
    lotes: [{ id: 'l1', nome: 'L1', categoria: 'garrote', dataEntrada: '2026-01-01', cabecasEntrada: 10, pesoEntradaKg: 300, custoAquisicaoCab: 2500, gmdPrevistoKg: 0.5, pesoAlvoKg: 450 }],
    ajustes: [],
    pesagens: [],
    ocupacoes: [{ id: 'o1', loteId: 'l1', pastoId: 'p1', inicio: '2026-01-01' }],
    suplementos: [{ id: 's1', nome: 'Mineral', tipo: 'mineral', precoKgMN: 4, msPct: 95, consumoAlvoPctPV: 0.03, pesoSacoKg: 25 }],
    fornecimentos: [],
  };
}

describe('datas', () => {
  it('hoje() usa data local, não UTC', () => {
    // 23h de 31/12 no horário local continua sendo 31/12
    expect(hoje(new Date(2026, 11, 31, 23, 0))).toBe('2026-12-31');
  });
  it('diasEntre e somarDias são inversos', () => {
    expect(diasEntre('2026-02-27', '2026-03-01')).toBe(2);
    expect(somarDias('2026-02-27', 2)).toBe('2026-03-01');
  });
});

describe('zootecnia', () => {
  it('cabeças consideram ajustes até a data', () => {
    const d = base();
    d.ajustes.push({ id: 'x', loteId: 'l1', data: '2026-02-01', delta: -1, motivo: 'morte' });
    expect(cabecasNaData(d.lotes[0]!, d.ajustes, '2026-01-31')).toBe(10);
    expect(cabecasNaData(d.lotes[0]!, d.ajustes, '2026-02-01')).toBe(9);
  });
  it('GMD por regressão e peso projetado', () => {
    const d = base();
    d.pesagens.push({ id: 'w1', loteId: 'l1', data: '2026-03-02', pesoMedioKg: 330, cabecasPesadas: 10 }); // 60 dias
    d.pesagens.push({ id: 'w2', loteId: 'l1', data: '2026-05-01', pesoMedioKg: 360, cabecasPesadas: 10 }); // 120 dias
    expect(gmdReal(d.lotes[0]!, d.pesagens)).toBeCloseTo(0.5, 5);
    expect(pesoEstimado(d.lotes[0]!, d.pesagens, '2026-05-11')).toBeCloseTo(365, 5);
  });
  it('sem pesagem usa GMD previsto', () => {
    const d = base();
    expect(pesoEstimado(d.lotes[0]!, d.pesagens, '2026-01-11')).toBeCloseTo(305, 5);
  });
});

describe('pastos', () => {
  it('dias de capim com carga e sem crescimento', () => {
    const d = base();
    d.lotes[0]!.gmdPrevistoKg = 0; // peso constante: 3000 kg PV
    // consumo 75 kg MS/dia; eficiência 50% → some 150 kg/dia → 15 kg/ha/dia
    // massa 3000 − resíduo 1500 = 1500 kg/ha → 100 dias
    const s = situacaoPasto(d.pastos[0]!, d, '2026-01-01');
    expect(s.saldoDiarioKgMSHa).toBeCloseTo(-15, 5);
    expect(s.diasDeCapim).toBeCloseTo(100, 5);
    // 40 dias depois restam 60
    const s40 = situacaoPasto(d.pastos[0]!, d, '2026-02-10');
    expect(s40.diasDeCapim).toBeCloseTo(60, 5);
  });
  it('crescimento maior que consumo = pasto estável', () => {
    const d = base();
    d.pastos[0]!.taxaAcumuloKgMSHaDia = 50;
    expect(situacaoPasto(d.pastos[0]!, d, '2026-01-10').diasDeCapim).toBe(Infinity);
  });
});

describe('suplementação', () => {
  it('consumo real g/cab/dia e desvio do alvo', () => {
    const d = base();
    d.lotes[0]!.gmdPrevistoKg = 0;
    d.fornecimentos.push({ id: 'f1', pastoId: 'p1', suplementoId: 's1', data: '2026-01-01', kgMN: 15 });
    d.fornecimentos.push({ id: 'f2', pastoId: 'p1', suplementoId: 's1', data: '2026-01-11', kgMN: 15 });
    const c = consumoNoCocho('p1', 's1', d, '2026-01-15')!;
    // 15 kg / (10 cab × 10 dias) = 150 g/cab/dia; alvo 0,03% de 300 kg = 90 g → +66,7%
    expect(c.periodos[0]!.gCabDia).toBeCloseTo(150, 5);
    expect(c.periodos[0]!.desvioPct).toBeCloseTo(66.67, 1);
  });
});

describe('economia', () => {
  it('custo da @ produzida inclui custo fixo', () => {
    const p = projetar({
      pesoEntradaKg: 300, pesoAtualKg: 300, pesoAlvoKg: 450, diasDecorridos: 0, gmdKg: 0.5,
      custoAquisicaoCab: 2500, custoSuplementoRealizadoCab: 0, custoSuplementoCabDia: 0.5, custoFixoCabDia: 1,
      rendEntradaPct: 50, rendSaidaPct: 50, precoArroba: 300,
    });
    expect(p.diasRestantes).toBe(300);
    expect(p.arrobasProduzidas).toBeCloseTo(5, 5); // (450−300)×0,5/15
    expect(p.custoArrobaProduzida).toBeCloseTo(90, 5); // (150 + 300) / 5
    expect(p.margemCab).toBeCloseTo(15 * 300 - 2500 - 450, 5);
  });
});
