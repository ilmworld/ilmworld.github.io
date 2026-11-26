/**
 * Modelo de dados do Mr. Pasto.
 *
 * Princípios:
 *  - Cada fato é registrado UMA vez (sem cópias desnormalizadas).
 *    Ex.: "onde o lote está" vive só em `Ocupacao`; o pasto não guarda lista de lotes.
 *  - Valores derivados (peso atual, GMD, lotação, consumo) são CALCULADOS, nunca salvos.
 *  - Datas são strings ISO locais 'YYYY-MM-DD' (sem fuso).
 */

export type ISODate = string; // 'YYYY-MM-DD'
export type Id = string;

export type Categoria = 'bezerro' | 'garrote' | 'boi' | 'novilha' | 'vaca';

export interface Pasto {
  id: Id;
  nome: string;
  retiro: string;
  areaHa: number;
  capim: string;
  /** Massa de forragem mínima a manter (kg MS/ha) — resíduo pós-pastejo. */
  residuoKgMSHa: number;
  /** Taxa de acúmulo de forragem estimada para a época (kg MS/ha/dia). 0 na seca. */
  taxaAcumuloKgMSHaDia: number;
}

/** Medição de campo da massa de forragem (quadrado, régua, disco, NDVI calibrado). */
export interface AvaliacaoForragem {
  id: Id;
  pastoId: Id;
  data: ISODate;
  massaKgMSHa: number;
  alturaCm?: number;
}

export interface Lote {
  id: Id;
  nome: string;
  categoria: Categoria;
  dataEntrada: ISODate;
  cabecasEntrada: number;
  pesoEntradaKg: number;
  /** Custo médio de aquisição por cabeça (R$). */
  custoAquisicaoCab: number;
  /** GMD previsto (kg/dia) usado enquanto não há pesagens suficientes. */
  gmdPrevistoKg: number;
  /** Peso-alvo de saída (kg) para projeções. */
  pesoAlvoKg: number;
  encerrado?: boolean;
}

/** Ajustes no número de cabeças: morte, venda, entrada, transferência. */
export interface AjusteCabecas {
  id: Id;
  loteId: Id;
  data: ISODate;
  delta: number; // negativo = saída
  motivo: 'morte' | 'venda' | 'compra' | 'transferencia' | 'outro';
  obs?: string;
}

/** Pesagem do lote (média dos animais pesados). */
export interface Pesagem {
  id: Id;
  loteId: Id;
  data: ISODate;
  pesoMedioKg: number;
  cabecasPesadas: number;
}

/** Período em que um lote ocupou um pasto. `fim` vazio = ainda está lá. */
export interface Ocupacao {
  id: Id;
  loteId: Id;
  pastoId: Id;
  inicio: ISODate;
  fim?: ISODate;
}

export interface Suplemento {
  id: Id;
  nome: string;
  tipo: 'mineral' | 'proteinado' | 'proteico-energetico' | 'racao';
  precoKgMN: number; // R$/kg na matéria natural
  msPct: number; // % de matéria seca
  /** Consumo-alvo em % do peso vivo (MN). Ex.: mineral 0,03; proteinado 0,1. */
  consumoAlvoPctPV: number;
  pesoSacoKg: number;
}

/** Abastecimento de cocho: quanto de suplemento foi colocado num pasto numa data. */
export interface Fornecimento {
  id: Id;
  pastoId: Id;
  suplementoId: Id;
  data: ISODate;
  kgMN: number;
}

export interface Parametros {
  precoArrobaVenda: number; // R$/@ do boi gordo
  rendimentoCarcacaEntradaPct: number; // ~50% para animal magro
  rendimentoCarcacaSaidaPct: number; // ~52–55% boi gordo
  /** Custos fixos por cabeça/dia: arrendamento/pasto, mão de obra, sanidade, juros (R$). */
  custoFixoCabDia: number;
  /** Consumo de forragem em % do PV (base MS). Usual 2,0–2,5. */
  consumoForragemPctPV: number;
  /** Eficiência de pastejo: fração da forragem disponível efetivamente consumida (%). */
  eficienciaPastejoPct: number;
  /** Tolerância de desvio do consumo de suplemento em relação ao alvo (%). */
  toleranciaConsumoPct: number;
  diasMaxSemPesagem: number;
}

export interface Dados {
  versao: number;
  fazenda: { nome: string; cidade: string };
  parametros: Parametros;
  pastos: Pasto[];
  avaliacoes: AvaliacaoForragem[];
  lotes: Lote[];
  ajustes: AjusteCabecas[];
  pesagens: Pesagem[];
  ocupacoes: Ocupacao[];
  suplementos: Suplemento[];
  fornecimentos: Fornecimento[];
}

export type Colecao = Exclude<keyof Dados, 'versao' | 'fazenda' | 'parametros'>;
