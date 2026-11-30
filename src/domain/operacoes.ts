import { cabecasNaData, ocupacaoNaData, pesoEstimado } from './zootecnia';
import type { AjusteCabecas, AlocacaoAnimal, Dados, ISODate, Lote, LogLote, Ocupacao, Pesagem } from './types';

/** Conjunto de registros a gravar/atualizar — a tela só aplica, a regra mora aqui. */
export interface Alteracoes {
  ajustes: AjusteCabecas[];
  pesagens: Pesagem[];
  lotes: Lote[];
  ocupacoes: Ocupacao[];
  alocacoes: AlocacaoAnimal[];
  logs: LogLote[];
}

const vazio = (): Alteracoes => ({ ajustes: [], pesagens: [], lotes: [], ocupacoes: [], alocacoes: [], logs: [] });

/** Média ponderada de peso de dois grupos. */
export function mediaPonderada(cabA: number, pesoA: number, cabB: number, pesoB: number): number {
  const t = cabA + cabB;
  return t > 0 ? (cabA * pesoA + cabB * pesoB) / t : 0;
}

/**
 * Unificar: passa `qtd` cabeças do lote de origem para o destino.
 * - origem: ajuste negativo; se zerar, o lote é encerrado e sai do pasto;
 * - destino: ajuste positivo + pesagem "calculada" com a média ponderada (novo ponto de partida do GMD);
 * - animais identificados escolhidos mudam de lote.
 */
export function unificar(
  d: Dados, origem: Lote, destino: Lote, qtd: number, data: ISODate, novoId: () => string, animaisIds: string[] = [],
): Alteracoes {
  const out = vazio();
  const cabOrig = cabecasNaData(origem, d.ajustes, data);
  const cabDest = cabecasNaData(destino, d.ajustes, data);
  if (qtd <= 0 || qtd > cabOrig) throw new Error(`Quantidade inválida: o lote de origem tem ${cabOrig} cabeças.`);
  const pOrig = pesoEstimado(origem, d.pesagens, data);
  const pDest = pesoEstimado(destino, d.pesagens, data);
  const media = mediaPonderada(cabDest, pDest, qtd, pOrig);
  const agora = new Date().toISOString();

  out.ajustes.push({ id: novoId(), loteId: origem.id, data, delta: -qtd, motivo: 'unificacao', obs: `→ ${destino.nome}` });
  out.ajustes.push({ id: novoId(), loteId: destino.id, data, delta: qtd, motivo: 'unificacao', obs: `← ${origem.nome}` });
  out.pesagens.push({ id: novoId(), loteId: destino.id, data, pesoMedioKg: media, cabecasPesadas: cabDest + qtd, tipo: 'calculada' });

  if (qtd === cabOrig) {
    out.lotes.push({ ...origem, encerrado: true });
    const oc = ocupacaoNaData(origem.id, d.ocupacoes, data);
    if (oc) out.ocupacoes.push({ ...oc, fim: data });
  }
  moverAnimais(d, animaisIds, origem.id, destino.id, data, novoId, out);

  const txt = `${qtd} cab. de "${origem.nome}" (${pOrig.toFixed(0)} kg) unidas a "${destino.nome}" (${pDest.toFixed(0)} kg). Nova média: ${media.toFixed(1)} kg.`;
  out.logs.push({ id: novoId(), loteId: origem.id, quando: agora, data, acao: 'unificação', texto: txt });
  out.logs.push({ id: novoId(), loteId: destino.id, quando: agora, data, acao: 'unificação', texto: txt });
  return out;
}

/**
 * Apartar: separa `qtd` cabeças da matriz num lote novo, no mesmo pasto (ou noutro).
 * O peso do lote novo é o informado (ou o estimado da matriz); a matriz recebe uma pesagem
 * calculada para manter a média coerente quando o peso dos apartados difere.
 */
export function apartar(
  d: Dados, matriz: Lote, novo: Lote, qtd: number, data: ISODate, novoId: () => string, opts: { pastoId?: string; animaisIds?: string[] } = {},
): Alteracoes {
  const out = vazio();
  const cab = cabecasNaData(matriz, d.ajustes, data);
  if (qtd <= 0 || qtd >= cab) throw new Error(`Quantidade inválida: a matriz tem ${cab} cabeças (é preciso sobrar pelo menos 1; para mover todas, use unificar ou mudar de pasto).`);
  const pMatriz = pesoEstimado(matriz, d.pesagens, data);
  const agora = new Date().toISOString();
  const lote: Lote = { ...novo, dataEntrada: data, cabecasEntrada: qtd };
  out.lotes.push(lote);
  out.ajustes.push({ id: novoId(), loteId: matriz.id, data, delta: -qtd, motivo: 'apartacao', obs: `→ ${lote.nome}` });

  // Se os apartados têm peso diferente da média, os que ficam também mudam de média.
  if (Math.abs(lote.pesoEntradaKg - pMatriz) > 0.5) {
    const resto = cab - qtd;
    const mediaResto = (cab * pMatriz - qtd * lote.pesoEntradaKg) / resto;
    if (mediaResto > 0) out.pesagens.push({ id: novoId(), loteId: matriz.id, data, pesoMedioKg: mediaResto, cabecasPesadas: resto, tipo: 'calculada' });
  }

  const pastoId = opts.pastoId ?? ocupacaoNaData(matriz.id, d.ocupacoes, data)?.pastoId;
  if (pastoId) out.ocupacoes.push({ id: novoId(), loteId: lote.id, pastoId, inicio: data });
  moverAnimais(d, opts.animaisIds ?? [], matriz.id, lote.id, data, novoId, out);

  const txt = `${qtd} cab. apartadas de "${matriz.nome}" para o novo lote "${lote.nome}" (${lote.pesoEntradaKg.toFixed(0)} kg).`;
  out.logs.push({ id: novoId(), loteId: matriz.id, quando: agora, data, acao: 'apartação', texto: txt });
  out.logs.push({ id: novoId(), loteId: lote.id, quando: agora, data, acao: 'criação', texto: txt });
  return out;
}

function moverAnimais(d: Dados, ids: string[], de: string, para: string, data: ISODate, novoId: () => string, out: Alteracoes) {
  for (const animalId of ids) {
    const atual = d.alocacoesAnimais.find((a) => a.animalId === animalId && a.loteId === de && !a.fim);
    if (atual) out.alocacoes.push({ ...atual, fim: data });
    out.alocacoes.push({ id: novoId(), animalId, loteId: para, inicio: data });
  }
}

/** Movimenta o lote de pasto (fecha a ocupação atual e abre a nova). */
export function moverLote(d: Dados, lote: Lote, pastoDestinoId: string, data: ISODate, novoId: () => string): Alteracoes {
  const out = vazio();
  const atual = ocupacaoNaData(lote.id, d.ocupacoes, data) ?? d.ocupacoes.find((o) => o.loteId === lote.id && !o.fim);
  if (atual?.pastoId === pastoDestinoId) throw new Error('O lote já está nesse pasto.');
  if (atual && data <= atual.inicio) throw new Error('A data precisa ser depois da entrada no pasto atual.');
  if (atual) out.ocupacoes.push({ ...atual, fim: data });
  out.ocupacoes.push({ id: novoId(), loteId: lote.id, pastoId: pastoDestinoId, inicio: data });
  const de = d.pastos.find((p) => p.id === atual?.pastoId)?.nome;
  const para = d.pastos.find((p) => p.id === pastoDestinoId)?.nome ?? '?';
  out.logs.push({ id: novoId(), loteId: lote.id, quando: new Date().toISOString(), data, acao: 'movimentação', texto: de ? `${de} → ${para}` : `Entrada no pasto ${para}` });
  return out;
}
