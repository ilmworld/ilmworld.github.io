import { dadosDemo } from '../store/demo';
import { hoje } from './datas';
import { consumoPorCabecaNaJanela, custoSuplementoRealizadoCab } from './economia';
import { composicaoBatida, precoMedioItem, saldoItem } from './estoque';
import { apartar, mediaPonderada, unificar } from './operacoes';
import { estacaoDaData, resultadoCenario } from './planejamento';
import { categoriaAnimal, idadeMeses, trajetoriaAnimal } from './animais';
import { consumoNoCocho } from './suplementacao';
import type { Dados } from './types';
import { cabecasNaData, gmdReal, pesoEstimado } from './zootecnia';

let n = 0;
const id = () => `t${++n}`;
function aplicar(d: Dados, alt: ReturnType<typeof unificar>): Dados {
  const up = <T extends { id: string }>(lista: T[], novos: T[]) => [...lista.filter((x) => !novos.some((y) => y.id === x.id)), ...novos];
  return { ...d, ajustes: up(d.ajustes, alt.ajustes), pesagens: up(d.pesagens, alt.pesagens), lotes: up(d.lotes, alt.lotes), ocupacoes: up(d.ocupacoes, alt.ocupacoes), alocacoesAnimais: up(d.alocacoesAnimais, alt.alocacoes), logsLotes: up(d.logsLotes, alt.logs) };
}

describe('operações com lotes', () => {
  it('média ponderada', () => {
    expect(mediaPonderada(10, 300, 30, 400)).toBeCloseTo(375, 6);
  });

  it('unificar 100% encerra a origem, soma cabeças e recalcula a média', () => {
    const d = dadosDemo();
    const h = hoje();
    const [l2, l3] = [d.lotes[1]!, d.lotes[2]!];
    const c2 = cabecasNaData(l2, d.ajustes, h), c3 = cabecasNaData(l3, d.ajustes, h);
    const p2 = pesoEstimado(l2, d.pesagens, h), p3 = pesoEstimado(l3, d.pesagens, h);
    const nd = aplicar(d, unificar(d, l2, l3, c2, h, id));
    const l3n = nd.lotes.find((l) => l.id === l3.id)!;
    expect(cabecasNaData(l3n, nd.ajustes, h)).toBe(c2 + c3);
    expect(cabecasNaData(nd.lotes.find((l) => l.id === l2.id)!, nd.ajustes, h)).toBe(0);
    expect(nd.lotes.find((l) => l.id === l2.id)!.encerrado).toBe(true);
    expect(pesoEstimado(l3n, nd.pesagens, h)).toBeCloseTo((c2 * p2 + c3 * p3) / (c2 + c3), 4);
    // GMD recomeça na média recalculada: com só esse ponto, não há GMD medido
    expect(gmdReal(l3n, nd.pesagens)).toBeNull();
  });

  it('apartar mais leves: matriz fica mais pesada, total de peso se conserva', () => {
    const d = dadosDemo();
    const h = hoje();
    const m = d.lotes[0]!;
    const cab = cabecasNaData(m, d.ajustes, h);
    const pm = pesoEstimado(m, d.pesagens, h);
    const novo = { ...m, id: 'novo', nome: 'Fundo de lote', pesoEntradaKg: pm - 40, estrategias: [] };
    const nd = aplicar(d, apartar(d, m, novo, 20, h, id));
    const mNovo = nd.lotes.find((l) => l.id === m.id)!;
    const pRestante = pesoEstimado(mNovo, nd.pesagens, h);
    expect(cabecasNaData(mNovo, nd.ajustes, h)).toBe(cab - 20);
    expect(pRestante).toBeGreaterThan(pm);
    expect(pRestante * (cab - 20) + (pm - 40) * 20).toBeCloseTo(pm * cab, 3);
    expect(nd.ocupacoes.some((o) => o.loteId === 'novo' && !o.fim)).toBe(true);
    expect(() => apartar(d, m, novo, cab, h, id)).toThrow();
  });
});

describe('salga', () => {
  it('cabeças informadas substituem a contagem automática', () => {
    const d = dadosDemo();
    const h = hoje();
    const base = consumoNoCocho('p2', 's1', d, h)!.periodos.at(-1)!;
    const f = d.fornecimentos.find((x) => x.pastoId === 'p2' && x.data === base.inicio)!;
    f.cabecasInformadas = 42; // metade
    const novo = consumoNoCocho('p2', 's1', d, h)!.periodos.at(-1)!;
    expect(novo.gCabDia).toBeCloseTo((f.kgMN * 1000) / (42 * novo.dias), 4);
  });

  it('consumo por cabeça na janela bate com o custo realizado do lote', () => {
    const d = dadosDemo();
    const h = hoje();
    const l = d.lotes[2]!; // lote sozinho no pasto, sem mudanças de cabeças
    const c = consumoPorCabecaNaJanela(l, d, l.dataEntrada, h, h);
    expect(c.custo).toBeCloseTo(custoSuplementoRealizadoCab(l, d, h), 2);
    expect(c.kgMN).toBeGreaterThan(0);
  });
});

describe('animais', () => {
  it('idade e categoria', () => {
    expect(idadeMeses('2025-01', '2026-11-30')).toBe(22);
    expect(categoriaAnimal('M', 22)).toBe('Garrote');
    expect(categoriaAnimal('F', 30)).toBe('Vaca');
  });
  it('trajetória do animal tem dias e custo', () => {
    const d = dadosDemo();
    const t = trajetoriaAnimal(d.animais[0]!, d, hoje());
    expect(t.length).toBeGreaterThan(0);
    expect(t[0]!.dias).toBe(90);
    expect(t[0]!.custo).toBeGreaterThan(0);
  });
});

describe('estoque e misturador', () => {
  it('saldo e preço médio ponderado', () => {
    const movs = [
      { id: '1', itemId: 'x', data: '2026-01-01', tipo: 'entrada' as const, kg: 100, precoKg: 1, motivo: 'Compra' },
      { id: '2', itemId: 'x', data: '2026-01-02', tipo: 'entrada' as const, kg: 300, precoKg: 2, motivo: 'Compra' },
      { id: '3', itemId: 'x', data: '2026-01-03', tipo: 'saida' as const, kg: 50, motivo: 'Uso' },
    ];
    expect(saldoItem('x', movs)).toBe(350);
    expect(precoMedioItem('x', movs)).toBeCloseTo(1.75, 6);
  });
  it('batida: soma da MN = tamanho da batida; MS = MN × MS global', () => {
    const d = dadosDemo();
    const b = composicaoBatida(d.suplementos.find((s) => s.id === 's2')!, d, 1000, hoje());
    expect(b.linhas.reduce((s, l) => s + l.kgMN, 0)).toBeCloseTo(1000, 6);
    expect(b.linhas.reduce((s, l) => s + l.kgMS, 0)).toBeCloseTo(1000 * b.msPct / 100, 6);
    expect(b.linhas[0]!.kgMN).toBeGreaterThanOrEqual(b.linhas[1]!.kgMN);
  });
});

describe('planejamento', () => {
  const ini = { aguas: 11, transicaoAguasSeca: 4, seca: 6, transicaoSecaAguas: 10 };
  it('estação pela data', () => {
    expect(estacaoDaData('2026-01-15', ini)).toBe('aguas');
    expect(estacaoDaData('2026-04-01', ini)).toBe('transicaoAguasSeca');
    expect(estacaoDaData('2026-08-10', ini)).toBe('seca');
    expect(estacaoDaData('2026-10-31', ini)).toBe('transicaoSecaAguas');
    expect(estacaoDaData('2026-11-01', ini)).toBe('aguas');
  });
  it('cenário: peso final, @ produzidas e lucro', () => {
    const r = resultadoCenario({ id: 'c', nome: 'c', cabecas: 10, idadeMeses: 10, pesoInicialKg: 300, precoArrobaCompra: 300, precoArrobaVenda: 300, rendEntradaPct: 50, rendSaidaPct: 50,
      periodos: [{ id: 'p', dias: 100, gmdKg: 1, consumoPctPV: 1, precoKgMN: 1, msPct: 90 }] }, { suplementos: [], alimentos: [] }, '2026-01-01');
    expect(r.pesoFinal).toBe(400);
    expect(r.arrobasProduzidas).toBeCloseTo(50 / 15, 6);
    expect(r.custoNutriCab).toBeCloseTo(350 * 0.01 * 100, 6); // peso médio 350 × 1% × 100 dias × R$1
    expect(r.lucroCab).toBeCloseTo((400 - 300) * 0.5 / 15 * 300 - 350, 6);
  });
});

