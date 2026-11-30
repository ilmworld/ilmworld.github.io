import { diasEntre, fmtData } from './datas';
import { saldoItem } from './estoque';
import { situacaoPasto } from './pastos';
import { todosCochos } from './suplementacao';
import type { Dados, ISODate } from './types';
import { gmdReal, ocupacaoNaData, ultimaPesagem } from './zootecnia';

export type Severidade = 'alta' | 'media' | 'info';

export interface Alerta {
  id: string;
  severidade: Severidade;
  titulo: string;
  detalhe: string;
  /** Aba onde o usuário resolve o problema. */
  aba: 'pastos' | 'lotes' | 'cocho' | 'estoque' | 'planejamento';
}

const n0 = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 0 });
const n3 = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 });

/**
 * O painel deve responder "o que eu preciso fazer hoje?".
 * Cada alerta aponta um problema e onde agir.
 */
export function gerarAlertas(d: Dados, hojeISO: ISODate): Alerta[] {
  const out: Alerta[] = [];
  const p = d.parametros;

  for (const pasto of d.pastos) {
    const s = situacaoPasto(pasto, d, hojeISO);
    if (s.carga.cabecas > 0 && s.status === 'sem-avaliacao') {
      out.push({ id: `aval-${pasto.id}`, severidade: 'media', aba: 'pastos', titulo: `${pasto.nome}: sem avaliação de forragem`, detalhe: 'Sem a massa de forragem não dá para estimar quantos dias de capim restam.' });
    }
    if (s.status === 'critico' || s.status === 'atencao') {
      out.push({
        id: `capim-${pasto.id}`,
        severidade: s.status === 'critico' ? 'alta' : 'media',
        aba: 'pastos',
        titulo: `${pasto.nome}: ~${n0(s.diasDeCapim ?? 0)} dias de capim`,
        detalhe: `${n0(s.carga.cabecas)} cab. (${s.uaHa.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} UA/ha). Planeje a saída ou reduza a carga.`,
      });
    }
    if (s.avaliacao && s.carga.cabecas > 0 && diasEntre(s.avaliacao.data, hojeISO) > 30) {
      out.push({ id: `aval-velha-${pasto.id}`, severidade: 'info', aba: 'pastos', titulo: `${pasto.nome}: avaliação de ${fmtData(s.avaliacao.data)}`, detalhe: 'Avaliação com mais de 30 dias — a estimativa de capim perde precisão.' });
    }
  }

  for (const c of todosCochos(d, hojeISO)) {
    const pasto = d.pastos.find((x) => x.id === c.pastoId);
    const ult = c.periodos[c.periodos.length - 1];
    if (ult && Math.abs(ult.desvioPct) > p.toleranciaConsumoPct) {
      const acima = ult.desvioPct > 0;
      out.push({
        id: `cons-${c.pastoId}-${c.suplemento.id}`,
        severidade: Math.abs(ult.desvioPct) > p.toleranciaConsumoPct * 2 ? 'alta' : 'media',
        aba: 'cocho',
        titulo: `${pasto?.nome}: ${c.suplemento.nome} ${acima ? 'acima' : 'abaixo'} do alvo (${ult.desvioPct > 0 ? '+' : ''}${n0(ult.desvioPct)}%)`,
        detalhe: `${n0(ult.gCabDia)} g/cab/dia no último período. ${acima ? 'Verifique sal branco, espaço de cocho ou necessidade de ajuste na formulação.' : 'Verifique cocho vazio, água, chuva no cocho ou palatabilidade.'}`,
      });
    }
    if (c.previsaoReabastecer && c.previsaoReabastecer <= hojeISO) {
      out.push({ id: `reab-${c.pastoId}-${c.suplemento.id}`, severidade: 'media', aba: 'cocho', titulo: `${pasto?.nome}: reabastecer ${c.suplemento.nome}`, detalhe: `Pelo consumo-alvo, o último abastecimento acabou por volta de ${fmtData(c.previsaoReabastecer)}.` });
    }
  }

  for (const lote of d.lotes.filter((l) => !l.encerrado)) {
    const ult = ultimaPesagem(lote.id, d.pesagens);
    const ref = ult?.data ?? lote.dataEntrada;
    const dias = diasEntre(ref, hojeISO);
    if (dias > p.diasMaxSemPesagem) {
      out.push({ id: `pes-${lote.id}`, severidade: 'info', aba: 'lotes', titulo: `${lote.nome}: ${dias} dias sem pesagem`, detalhe: 'O peso atual está sendo projetado. Pese para confirmar o GMD.' });
    }
    const g = gmdReal(lote, d.pesagens);
    if (g !== null && ult && g < lote.gmdPrevistoKg * 0.8) {
      out.push({ id: `gmd-${lote.id}`, severidade: 'alta', aba: 'lotes', titulo: `${lote.nome}: GMD ${n3(g)} kg (previsto ${n3(lote.gmdPrevistoKg)})`, detalhe: 'Ganho mais de 20% abaixo do planejado. Avalie oferta de forragem, suplemento e sanidade.' });
    }
    if (!ocupacaoNaData(lote.id, d.ocupacoes, hojeISO)) {
      out.push({ id: `sem-pasto-${lote.id}`, severidade: 'media', aba: 'lotes', titulo: `${lote.nome}: sem pasto definido`, detalhe: 'Registre a movimentação para o lote entrar nos cálculos de lotação e consumo.' });
    }
  }

  for (const item of d.itensEstoque) {
    const saldo = saldoItem(item.id, d.movEstoque);
    if (saldo < item.minimoKg) {
      out.push({ id: `est-${item.id}`, severidade: saldo <= 0 ? 'alta' : 'media', aba: 'estoque', titulo: `Estoque crítico: ${item.nome}`, detalhe: `Saldo de ${n0(saldo)} kg, abaixo do mínimo de ${n0(item.minimoKg)} kg.` });
    }
  }

  for (const e of d.eventos) {
    const dias = diasEntre(hojeISO, e.data);
    if (dias >= 0 && dias <= 3) {
      const lote = d.lotes.find((l) => l.id === e.loteId)?.nome;
      out.push({ id: `ev-${e.id}`, severidade: 'info', aba: 'planejamento', titulo: `${dias === 0 ? 'Hoje' : dias === 1 ? 'Amanhã' : `Em ${dias} dias`}: ${e.titulo}`, detalhe: `${lote ?? 'Todos os lotes'} · ${fmtData(e.data)}${e.obs ? ` · ${e.obs}` : ''}` });
    }
  }

  const ordem: Record<Severidade, number> = { alta: 0, media: 1, info: 2 };
  return out.sort((a, b) => ordem[a.severidade] - ordem[b.severidade]);
}
