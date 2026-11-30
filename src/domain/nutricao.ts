import type { Alimento, Dados, ISODate, NutrienteKey, Nutrientes, Suplemento } from './types';

export interface NutrienteMeta {
  key: NutrienteKey;
  nome: string;
  unidade: '%' | 'g/kg' | 'mg/kg' | 'UI/kg';
  grupo: 'Energia, proteína e fibra' | 'Macrominerais' | 'Microminerais' | 'Vitaminas';
}

export const NUTRIENTES: NutrienteMeta[] = [
  { key: 'ndt', nome: 'NDT', unidade: '%', grupo: 'Energia, proteína e fibra' },
  { key: 'pb', nome: 'Proteína bruta (PB)', unidade: '%', grupo: 'Energia, proteína e fibra' },
  { key: 'nnp', nome: 'NNP (equiv. proteico)', unidade: '%', grupo: 'Energia, proteína e fibra' },
  { key: 'ee', nome: 'Extrato etéreo (EE)', unidade: '%', grupo: 'Energia, proteína e fibra' },
  { key: 'fdn', nome: 'FDN', unidade: '%', grupo: 'Energia, proteína e fibra' },
  { key: 'fda', nome: 'FDA', unidade: '%', grupo: 'Energia, proteína e fibra' },
  { key: 'ca', nome: 'Cálcio (Ca)', unidade: 'g/kg', grupo: 'Macrominerais' },
  { key: 'p', nome: 'Fósforo (P)', unidade: 'g/kg', grupo: 'Macrominerais' },
  { key: 'k', nome: 'Potássio (K)', unidade: 'g/kg', grupo: 'Macrominerais' },
  { key: 's', nome: 'Enxofre (S)', unidade: 'g/kg', grupo: 'Macrominerais' },
  { key: 'na', nome: 'Sódio (Na)', unidade: 'g/kg', grupo: 'Macrominerais' },
  { key: 'cl', nome: 'Cloro (Cl)', unidade: 'g/kg', grupo: 'Macrominerais' },
  { key: 'mg', nome: 'Magnésio (Mg)', unidade: 'g/kg', grupo: 'Macrominerais' },
  { key: 'co', nome: 'Cobalto (Co)', unidade: 'mg/kg', grupo: 'Microminerais' },
  { key: 'cu', nome: 'Cobre (Cu)', unidade: 'mg/kg', grupo: 'Microminerais' },
  { key: 'fe', nome: 'Ferro (Fe)', unidade: 'mg/kg', grupo: 'Microminerais' },
  { key: 'i', nome: 'Iodo (I)', unidade: 'mg/kg', grupo: 'Microminerais' },
  { key: 'mn', nome: 'Manganês (Mn)', unidade: 'mg/kg', grupo: 'Microminerais' },
  { key: 'se', nome: 'Selênio (Se)', unidade: 'mg/kg', grupo: 'Microminerais' },
  { key: 'zn', nome: 'Zinco (Zn)', unidade: 'mg/kg', grupo: 'Microminerais' },
  { key: 'vitA', nome: 'Vitamina A', unidade: 'UI/kg', grupo: 'Vitaminas' },
  { key: 'vitD', nome: 'Vitamina D', unidade: 'UI/kg', grupo: 'Vitaminas' },
  { key: 'vitE', nome: 'Vitamina E', unidade: 'UI/kg', grupo: 'Vitaminas' },
];

export const GRUPOS_NUTRIENTES = [...new Set(NUTRIENTES.map((n) => n.grupo))];

export const CATEGORIAS_ALIMENTO: { id: Alimento['categoria']; nome: string }[] = [
  { id: 'energetico', nome: 'Energético' },
  { id: 'proteico', nome: 'Proteico' },
  { id: 'nnp', nome: 'Nitrogênio não proteico' },
  { id: 'mineral', nome: 'Mineral / núcleo' },
  { id: 'volumoso', nome: 'Volumoso' },
  { id: 'aditivo', nome: 'Aditivo' },
  { id: 'outro', nome: 'Outro' },
];

/** Preço do alimento vigente na data: última vigência ≤ data; antes da primeira, o preço-base. */
export function precoAlimentoNaData(a: Alimento, data: ISODate): number {
  let preco = a.precoKgMN;
  for (const v of [...a.precos].sort((x, y) => x.data.localeCompare(y.data))) {
    if (v.data <= data) preco = v.precoKgMN;
    else break;
  }
  return preco;
}

export interface ComposicaoMistura {
  /** R$/kg na matéria natural. */
  precoKgMN: number;
  /** % de MS da mistura pronta. */
  msPct: number;
  nutrientes: Nutrientes; // base MS
  /** Soma das inclusões (% MS) — deve ser 100. */
  somaInclusao: number;
  /** Proporção de cada ingrediente na matéria natural (para pesar na balança). */
  partesMN: { alimentoId: string; inclusaoMNPct: number }[];
  /** Ingredientes cujo alimento não existe mais no banco. */
  faltando: string[];
  aditivos: string[];
}

/**
 * Composição de uma mistura formulada em base MS.
 * Para 1 kg de MS da mistura, cada ingrediente entra com inc/MS_i kg de matéria natural.
 * Daí saem a MS global (1 kg MS ÷ kg MN total), o preço por kg MN e a ficha nutricional (média ponderada na MS).
 */
export function composicaoMistura(ingredientes: Suplemento['ingredientes'], alimentos: Alimento[], data: ISODate): ComposicaoMistura {
  let kgMNTotal = 0;
  let custo = 0;
  let somaInclusao = 0;
  const nutrientes: Nutrientes = {};
  const faltando: string[] = [];
  const aditivos: string[] = [];
  const partes: { alimentoId: string; kgMN: number }[] = [];

  for (const ing of ingredientes) {
    somaInclusao += ing.inclusaoMSPct;
    const a = alimentos.find((x) => x.id === ing.alimentoId);
    if (!a || a.msPct <= 0) {
      faltando.push(ing.alimentoId);
      continue;
    }
    const fracao = ing.inclusaoMSPct / 100;
    const kgMN = fracao / (a.msPct / 100);
    kgMNTotal += kgMN;
    custo += kgMN * precoAlimentoNaData(a, data);
    partes.push({ alimentoId: a.id, kgMN });
    for (const n of NUTRIENTES) {
      const v = a.nutrientes[n.key];
      if (v) nutrientes[n.key] = (nutrientes[n.key] ?? 0) + v * fracao;
    }
    if (a.aditivo?.trim()) aditivos.push(a.aditivo.trim());
  }

  return {
    precoKgMN: kgMNTotal > 0 ? custo / kgMNTotal : 0,
    msPct: kgMNTotal > 0 ? ((somaInclusao / 100) / kgMNTotal) * 100 : 0,
    nutrientes,
    somaInclusao,
    partesMN: partes.map((p) => ({ alimentoId: p.alimentoId, inclusaoMNPct: kgMNTotal > 0 ? (p.kgMN / kgMNTotal) * 100 : 0 })),
    faltando,
    aditivos,
  };
}

/** Preço (R$/kg MN) do suplemento numa data — comercial: fixo; mistura: segue os alimentos. */
export function precoSuplemento(s: Suplemento, d: Pick<Dados, 'alimentos'>, data: ISODate): number {
  return s.modo === 'mistura' ? composicaoMistura(s.ingredientes, d.alimentos, data).precoKgMN : s.precoKgMN;
}

export function msSuplemento(s: Suplemento, d: Pick<Dados, 'alimentos'>, data: ISODate): number {
  return s.modo === 'mistura' ? composicaoMistura(s.ingredientes, d.alimentos, data).msPct : s.msPct;
}

export function nutrientesSuplemento(s: Suplemento, d: Pick<Dados, 'alimentos'>, data: ISODate): Nutrientes {
  return s.modo === 'mistura' ? composicaoMistura(s.ingredientes, d.alimentos, data).nutrientes : (s.nutrientes ?? {});
}

/** Estratégias que usam um alimento (para impedir excluir alimento em uso). */
export function misturasQueUsam(alimentoId: string, suplementos: Suplemento[]): Suplemento[] {
  return suplementos.filter((s) => s.modo === 'mistura' && s.ingredientes.some((i) => i.alimentoId === alimentoId));
}
