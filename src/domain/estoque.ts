import { composicaoMistura } from './nutricao';
import type { Dados, ISODate, ItemEstoque, MovEstoque, Suplemento } from './types';

export function saldoItem(itemId: string, movs: MovEstoque[], ate?: ISODate): number {
  return movs.filter((m) => m.itemId === itemId && (!ate || m.data <= ate)).reduce((s, m) => s + (m.tipo === 'entrada' ? m.kg : -m.kg), 0);
}

/** Preço médio ponderado das entradas com preço (R$/kg). */
export function precoMedioItem(itemId: string, movs: MovEstoque[]): number | null {
  const ent = movs.filter((m) => m.itemId === itemId && m.tipo === 'entrada' && m.precoKg && m.precoKg > 0);
  const kg = ent.reduce((s, m) => s + m.kg, 0);
  return kg > 0 ? ent.reduce((s, m) => s + m.kg * (m.precoKg ?? 0), 0) / kg : null;
}

export function itemDoSuplemento(supId: string, itens: ItemEstoque[]) {
  return itens.find((i) => i.suplementoId === supId);
}
export function itemDoAlimento(alimentoId: string, itens: ItemEstoque[]) {
  return itens.find((i) => i.alimentoId === alimentoId);
}

export interface LinhaBatida {
  alimentoId: string;
  nome: string;
  inclusaoMSPct: number;
  msPct: number;
  kgMS: number;
  /** Peso a colocar na balança (matéria natural). */
  kgMN: number;
  item?: ItemEstoque;
  saldo?: number;
  falta: boolean;
  /** Ingrediente pequeno (< 2% da batida): pré-misturar antes de adicionar. */
  premistura: boolean;
}

/**
 * Batida do misturador a partir do total em matéria natural que cabe no misturador.
 * Ordem recomendada: do maior para o menor; os pequenos (ureia, núcleo) entram pré-misturados.
 */
export function composicaoBatida(s: Suplemento, d: Dados, kgMNTotal: number, data: ISODate, reservado: Map<string, number> = new Map()) {
  const comp = composicaoMistura(s.ingredientes, d.alimentos, data);
  const kgMSTotal = kgMNTotal * (comp.msPct / 100);
  const linhas: LinhaBatida[] = s.ingredientes.map((ing) => {
    const al = d.alimentos.find((a) => a.id === ing.alimentoId);
    const parte = comp.partesMN.find((p) => p.alimentoId === ing.alimentoId);
    const kgMN = kgMNTotal * ((parte?.inclusaoMNPct ?? 0) / 100);
    const item = itemDoAlimento(ing.alimentoId, d.itensEstoque);
    const saldo = item ? saldoItem(item.id, d.movEstoque) - (reservado.get(item.id) ?? 0) : undefined;
    return {
      alimentoId: ing.alimentoId,
      nome: al?.nome ?? '?',
      inclusaoMSPct: ing.inclusaoMSPct,
      msPct: al?.msPct ?? 0,
      kgMS: kgMSTotal * (ing.inclusaoMSPct / 100),
      kgMN,
      item,
      saldo,
      falta: saldo !== undefined && saldo < kgMN - 1e-6,
      premistura: kgMNTotal > 0 && kgMN / kgMNTotal < 0.02,
    };
  });
  linhas.sort((a, b) => b.kgMN - a.kgMN);
  return { linhas, kgMSTotal, msPct: comp.msPct, precoKgMN: comp.precoKgMN, custo: comp.precoKgMN * kgMNTotal };
}
