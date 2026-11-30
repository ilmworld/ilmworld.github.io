import type { Alteracoes } from '../domain/operacoes';
import type { LogLote } from '../domain/types';
import { novoId, type useStore } from './store';

type Upsert = ReturnType<typeof useStore>['upsert'];

/** Grava um conjunto de alterações calculado pelo domínio (unificar, apartar, mover…). */
export function aplicarAlteracoes(upsert: Upsert, alt: Alteracoes) {
  alt.lotes.forEach((x) => upsert('lotes', x));
  alt.ajustes.forEach((x) => upsert('ajustes', x));
  alt.pesagens.forEach((x) => upsert('pesagens', x));
  alt.ocupacoes.forEach((x) => upsert('ocupacoes', x));
  alt.alocacoes.forEach((x) => upsert('alocacoesAnimais', x));
  alt.logs.forEach((x) => upsert('logsLotes', x));
}

export function logLote(upsert: Upsert, loteId: string, acao: LogLote['acao'], texto: string, data: string) {
  upsert('logsLotes', { id: novoId(), loteId, quando: new Date().toISOString(), data, acao, texto });
}
