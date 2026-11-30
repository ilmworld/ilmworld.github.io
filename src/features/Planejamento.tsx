import { useMemo, useState } from 'react';
import { diasEntre, fmtData, somarDias } from '../domain/datas';
import { ESTACOES, estacaoDaData, nomeEstacao, projecaoAnual } from '../domain/planejamento';
import type { Estacao, EventoCalendario, Lote } from '../domain/types';
import { cabecasNaData, estrategiaVigente, pesoEstimado } from '../domain/zootecnia';
import { novoId, useStore } from '../store/store';
import { Badge, brl, Button, Card, confirmar, cx, Erro, Field, Input, Modal, num, Select, Stat, Tabela, Td, validar, Vazio } from '../ui/kit';
import { MESES } from './DadosTab';

const TIPOS_EVENTO: { id: EventoCalendario['tipo']; nome: string; cor: string }[] = [
  { id: 'suplementacao', nome: 'Suplementação', cor: 'bg-pasto-600' },
  { id: 'sanidade', nome: 'Sanidade', cor: 'bg-red-500' },
  { id: 'pesagem', nome: 'Pesagem', cor: 'bg-sky-600' },
  { id: 'manejo', nome: 'Manejo', cor: 'bg-amber-500' },
  { id: 'outro', nome: 'Outro', cor: 'bg-stone-500' },
];
const PALETA = ['#355e2c', '#2b7a99', '#b5652b', '#7a4fa0', '#c9a227', '#c2412f', '#4c8f3c', '#5f9bb3'];

export function Planejamento({ hoje }: { hoje: string }) {
  const [sub, setSub] = useState<'cal' | 'anual'>('cal');
  return (
    <div className="space-y-5">
      <div className="inline-flex rounded-xl bg-stone-100 p-1 text-sm">
        {([['cal', 'Calendário nutricional'], ['anual', 'Planejamento anual']] as const).map(([id, nome]) => (
          <button key={id} onClick={() => setSub(id)} className={cx('rounded-lg px-3 py-1.5 font-medium', sub === id ? 'bg-white text-pasto-800 shadow-sm' : 'text-stone-600')}>{nome}</button>
        ))}
      </div>
      {sub === 'cal' ? <Calendario hoje={hoje} /> : <PlanejamentoAnual hoje={hoje} />}
    </div>
  );
}

/** Estratégia do lote numa data: realizada até hoje; planejada (por estação) depois. */
function estrategiaNaData(l: Lote, data: string, hoje: string, plano: Partial<Record<Estacao, string>> | undefined, inicio: Parameters<typeof estacaoDaData>[1]) {
  if (data > hoje && plano) return plano[estacaoDaData(data, inicio)] ?? estrategiaVigente(l, hoje);
  return estrategiaVigente(l, data);
}

function Calendario({ hoje }: { hoje: string }) {
  const { dados: d, remover } = useStore();
  const [mesRef, setMesRef] = useState(hoje.slice(0, 7));
  const ativos = d.lotes.filter((l) => !l.encerrado);
  const [lotesSel, setLotesSel] = useState<string[]>(ativos.slice(0, 3).map((l) => l.id));
  const [novo, setNovo] = useState<string | null>(null);
  const [ano, mes] = mesRef.split('-').map(Number) as [number, number];
  const primeiro = `${mesRef}-01`;
  const offset = new Date(ano, mes - 1, 1).getDay();
  const diasNoMes = new Date(ano, mes, 0).getDate();
  const cores = new Map(d.suplementos.map((s, i) => [s.id, PALETA[i % PALETA.length]!]));
  const navegar = (delta: number) => {
    const dt = new Date(ano, mes - 1 + delta, 1);
    setMesRef(`${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`);
  };
  const eventosDia = (dia: string) => d.eventos.filter((e) => e.data === dia && (!e.loteId || lotesSel.includes(e.loteId)));
  const proximos = d.eventos.filter((e) => e.data >= hoje && (!e.loteId || lotesSel.includes(e.loteId))).sort((a, b) => a.data.localeCompare(b.data)).slice(0, 12);
  const supsVisiveis = new Set<string>();

  const celulas = [];
  for (let i = 0; i < offset; i++) celulas.push(<div key={`v${i}`} />);
  for (let dd = 1; dd <= diasNoMes; dd++) {
    const dia = somarDias(primeiro, dd - 1);
    const est = estacaoDaData(dia, d.parametros.inicioEstacoes);
    const cor = ESTACOES.find((e) => e.id === est)!.cor;
    celulas.push(
      <button key={dia} onClick={() => setNovo(dia)} className={cx('min-h-20 rounded-lg border p-1 text-left align-top transition hover:bg-stone-50', dia === hoje ? 'border-pasto-600 ring-1 ring-pasto-600' : 'border-stone-200')} style={{ borderTop: `3px solid ${cor}` }}>
        <div className="text-xs font-medium text-stone-600">{dd}</div>
        <div className="mt-0.5 space-y-0.5">
          {lotesSel.map((lid) => {
            const l = d.lotes.find((x) => x.id === lid);
            if (!l || dia < l.dataEntrada) return null;
            const plano = d.planejamentos.find((p) => p.loteId === lid)?.estrategias;
            const s = estrategiaNaData(l, dia, hoje, plano, d.parametros.inicioEstacoes);
            if (!s) return null;
            supsVisiveis.add(s);
            return <div key={lid} className="h-1.5 rounded-full" style={{ background: cores.get(s), opacity: dia > hoje ? 0.45 : 1 }} title={`${l.nome}: ${d.suplementos.find((x) => x.id === s)?.nome}${dia > hoje ? ' (planejado)' : ''}`} />;
          })}
          {eventosDia(dia).map((e) => (
            <div key={e.id} className={cx('truncate rounded px-1 text-[10px] text-white', TIPOS_EVENTO.find((t) => t.id === e.tipo)?.cor)} title={e.titulo}>{e.titulo}</div>
          ))}
        </div>
      </button>,
    );
  }

  return (
    <>
      <Card title="Calendário nutricional" action={
        <div className="flex items-center gap-2">
          <Button variant="secundario" onClick={() => navegar(-1)}>‹</Button>
          <span className="w-36 text-center text-sm font-medium">{MESES[mes - 1]} {ano}</span>
          <Button variant="secundario" onClick={() => navegar(1)}>›</Button>
          <Button variant="fantasma" onClick={() => setMesRef(hoje.slice(0, 7))}>Hoje</Button>
          <Button onClick={() => setNovo(hoje)}>+ Compromisso</Button>
        </div>
      }>
        <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-xs font-medium text-stone-500">Lotes no calendário:</span>
          {ativos.length === 0 && <span className="text-stone-500">Nenhum lote.</span>}
          {ativos.map((l) => (
            <label key={l.id} className={cx('flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs ring-1', lotesSel.includes(l.id) ? 'bg-pasto-50 ring-pasto-300' : 'ring-stone-200')}>
              <input type="checkbox" className="hidden" checked={lotesSel.includes(l.id)} onChange={(e) => setLotesSel(e.target.checked ? [...lotesSel, l.id] : lotesSel.filter((x) => x !== l.id))} />{l.nome}
            </label>
          ))}
          <button className="text-xs text-pasto-700" onClick={() => setLotesSel(ativos.map((l) => l.id))}>todos</button>
          <button className="text-xs text-stone-500" onClick={() => setLotesSel([])}>nenhum</button>
        </div>
        <div className="-mx-2 overflow-x-auto px-2">
          <div className="grid min-w-[640px] grid-cols-7 gap-1">
            {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((x) => <div key={x} className="pb-1 text-center text-xs font-medium text-stone-500">{x}</div>)}
            {celulas}
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-stone-600">
          {ESTACOES.map((e) => <span key={e.id} className="flex items-center gap-1"><span className="h-1 w-4 rounded" style={{ background: e.cor }} />{e.nome}</span>)}
          {[...supsVisiveis].map((s) => <span key={s} className="flex items-center gap-1"><span className="h-1.5 w-4 rounded-full" style={{ background: cores.get(s) }} />{d.suplementos.find((x) => x.id === s)?.nome}</span>)}
          <span className="text-stone-400">barras claras = planejado</span>
        </div>
      </Card>

      <Card title="Próximos compromissos">
        {proximos.length === 0 ? <Vazio>Nenhum compromisso agendado.</Vazio> : (
          <ul className="divide-y divide-stone-100 text-sm">
            {proximos.map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-3 py-1.5">
                <span><Badge>{TIPOS_EVENTO.find((t) => t.id === e.tipo)?.nome}</Badge> <strong className="font-medium">{e.titulo}</strong> <span className="text-stone-500">· {e.loteId ? d.lotes.find((l) => l.id === e.loteId)?.nome : 'todos os lotes'}{e.obs ? ` · ${e.obs}` : ''}</span></span>
                <span className="flex shrink-0 items-center gap-2 text-stone-500">{fmtData(e.data)} ({diasEntre(hoje, e.data)} d)<button className="text-xs text-stone-300 hover:text-red-600" onClick={() => confirmar('Excluir este compromisso?').then((ok) => ok && remover('eventos', e.id))}>✕</button></span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {novo && <ModalEvento data={novo} onClose={() => setNovo(null)} />}
    </>
  );
}

function ModalEvento({ data, onClose }: { data: string; onClose: () => void }) {
  const { dados: d, upsert, remover } = useStore();
  const [f, setF] = useState<EventoCalendario>({ id: novoId(), data, titulo: '', tipo: 'manejo' });
  const [erro, setErro] = useState<string | null>(null);
  const doDia = d.eventos.filter((e) => e.data === data);
  const salvar = () => {
    const e = validar([[f.titulo.trim() !== '', 'Informe o título do compromisso.']]);
    if (e) return setErro(e);
    upsert('eventos', { ...f, titulo: f.titulo.trim(), obs: f.obs?.trim() || undefined, loteId: f.loteId || undefined });
    onClose();
  };
  return (
    <Modal open title={`Compromisso — ${fmtData(f.data)}`} onClose={onClose} footer={<><Button variant="secundario" onClick={onClose}>Cancelar</Button><Button onClick={salvar}>Agendar</Button></>}>
      {doDia.length > 0 && (
        <ul className="rounded-xl bg-stone-50 p-2 text-sm">
          {doDia.map((e) => <li key={e.id} className="flex justify-between py-0.5"><span>{e.titulo}</span><button className="text-xs text-stone-400 hover:text-red-600" onClick={() => remover('eventos', e.id)}>excluir</button></li>)}
        </ul>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Data"><Input type="date" value={f.data} onChange={(e) => setF({ ...f, data: e.target.value })} /></Field>
        <Field label="Tipo">
          <Select value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value as EventoCalendario['tipo'] })}>
            {TIPOS_EVENTO.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
          </Select>
        </Field>
      </div>
      <Field label="Título"><Input value={f.titulo} onChange={(e) => setF({ ...f, titulo: e.target.value })} autoFocus placeholder="Ex.: vacina aftosa, trocar suplemento…" /></Field>
      <Field label="Lote">
        <Select value={f.loteId ?? ''} onChange={(e) => setF({ ...f, loteId: e.target.value || undefined })}>
          <option value="">Todos os lotes</option>
          {d.lotes.filter((l) => !l.encerrado).map((l) => <option key={l.id} value={l.id}>{l.nome}</option>)}
        </Select>
      </Field>
      <Field label="Observações"><Input value={f.obs ?? ''} onChange={(e) => setF({ ...f, obs: e.target.value })} /></Field>
      <Erro msg={erro} />
    </Modal>
  );
}

function PlanejamentoAnual({ hoje }: { hoje: string }) {
  const { dados: d, upsert } = useStore();
  const ativos = d.lotes.filter((l) => !l.encerrado);
  const [loteId, setLoteId] = useState(ativos[0]?.id ?? '');
  const lote = d.lotes.find((l) => l.id === loteId);
  const plano = d.planejamentos.find((p) => p.loteId === loteId);
  const est = plano?.estrategias ?? {};
  const setEst = (e: Estacao, supId: string) => upsert('planejamentos', { id: plano?.id ?? novoId(), loteId, estrategias: { ...est, [e]: supId || undefined } });
  const pesoHoje = lote ? pesoEstimado(lote, d.pesagens, hoje) : 0;
  const cab = lote ? cabecasNaData(lote, d.ajustes, hoje) : 0;
  const proj = useMemo(() => (lote ? projecaoAnual(lote, est, d, hoje, pesoHoje) : null), [lote, est, d, hoje, pesoHoje]);

  if (!lote) return <Card title="Planejamento anual"><Vazio>Cadastre um lote para planejar.</Vazio></Card>;
  return (
    <>
      <Card title="Cronograma de planejamento anual" action={
        <Select value={loteId} onChange={(e) => setLoteId(e.target.value)} className="w-56">
          {ativos.map((l) => <option key={l.id} value={l.id}>{l.nome}</option>)}
        </Select>
      }>
        <p className="mb-3 text-sm text-stone-600">Escolha a estratégia de cada estação. A projeção começa hoje, com o peso atual do lote ({num(pesoHoje)} kg), e segue os meses configurados em Ajustes. O GMD vem da estratégia (por estação, quando definido) ou do GMD previsto do lote.</p>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {ESTACOES.map((e) => (
            <Field key={e.id} label={`${e.nome} (a partir de ${MESES[d.parametros.inicioEstacoes[e.id] - 1]?.toLowerCase()})`}>
              <div className="flex items-center gap-2">
                <span className="h-8 w-1.5 rounded" style={{ background: e.cor }} />
                <Select value={est[e.id] ?? ''} onChange={(ev) => setEst(e.id, ev.target.value)}>
                  <option value="">Nenhuma estratégia</option>
                  {d.suplementos.filter((s) => s.ativo || s.id === est[e.id]).map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
                </Select>
              </div>
            </Field>
          ))}
        </div>
      </Card>

      {proj && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Peso vivo projetado (12 meses)" value={`${num(proj.pesoFinal)} kg`} hint={`ganho de ${num(proj.ganhoTotal)} kg`} />
            <Stat label="Arrobas ganhas" value={`${num(proj.arrobasGanhas, 1)} @`} hint={`rend. ${d.parametros.rendimentoCarcacaSaidaPct}%`} />
            <Stat label="Custo da @ produzida" value={brl(proj.custoArrobaProduzida, 0)} hint="só nutrição" />
            <Stat label="Margem estimada / cab" value={brl(proj.margemCab, 0)} hint={`@ a ${brl(d.parametros.precoArrobaVenda, 0)}`} tone={proj.margemCab > 0 ? 'bom' : 'ruim'} />
          </div>
          <Card title="Projeção por estação">
            <Tabela cab={['Estação', 'Período', 'Dias', 'Estratégia', 'GMD', 'Ganho no período', 'Custo suplemento/cab']}>
              {proj.trechos.map((t) => (
                <tr key={t.inicio}>
                  <Td left><span className="mr-2 inline-block h-2.5 w-2.5 rounded-full" style={{ background: ESTACOES.find((e) => e.id === t.estacao)!.cor }} />{nomeEstacao(t.estacao)}</Td>
                  <Td>{fmtData(t.inicio)} → {fmtData(somarDias(t.inicio, t.dias - 1))}</Td>
                  <Td>{t.dias}</Td>
                  <Td>{t.suplemento?.nome ?? '—'}</Td>
                  <Td>{num(t.gmd, 3)}</Td>
                  <Td>{num(t.ganhoKg, 1)} kg</Td>
                  <Td>{brl(t.custoCab, 2)}</Td>
                </tr>
              ))}
            </Tabela>
            <div className="mt-3 grid grid-cols-2 gap-2 text-sm md:grid-cols-4">
              <Linha k="Peso inicial" v={`${num(pesoHoje)} kg`} />
              <Linha k="Custo nutrição anual / animal" v={brl(proj.custoNutricaoCab)} />
              <Linha k={`Custo suplementos do lote (${cab} cab.)`} v={brl(proj.custoNutricaoCab * cab, 0)} />
              <Linha k="Faturamento bruto das @ ganhas" v={brl(proj.faturamentoArrobasGanhas, 0)} />
            </div>
          </Card>
        </>
      )}
    </>
  );
}

function Linha({ k, v }: { k: string; v: string }) {
  return <div className="rounded-xl bg-stone-50 px-3 py-2"><div className="text-xs text-stone-500">{k}</div><div className="font-medium tabular-nums">{v}</div></div>;
}
