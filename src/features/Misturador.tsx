import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { fmtData } from '../domain/datas';
import { composicaoBatida, itemDoSuplemento, saldoItem } from '../domain/estoque';
import { composicaoMistura } from '../domain/nutricao';
import type { Batida, Suplemento } from '../domain/types';
import { novoId, useStore } from '../store/store';
import { Badge, brl, Button, Card, confirmar, cx, Erro, Field, Input, num, NumInput, Select, Tabela, Td, Vazio } from '../ui/kit';

interface Planejada { id: string; suplementoId: string; kgMN: number }

export function Misturador({ hoje }: { hoje: string }) {
  const { dados: d, upsert, remover } = useStore();
  const misturas = d.suplementos.filter((s) => s.modo === 'mistura' && s.ingredientes.length > 0);
  const [supId, setSupId] = useState(misturas.find((s) => s.ativo)?.id ?? '');
  const [kg, setKg] = useState(1000);
  const [responsavel, setResponsavel] = useState('');
  const [data, setData] = useState(hoje);
  const [folha, setFolha] = useState<Planejada[]>([]);
  const [receitasSel, setReceitasSel] = useState<string[]>([]);
  const [imprimir, setImprimir] = useState<null | 'folha' | 'receitas'>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const sup = d.suplementos.find((s) => s.id === supId);

  // estoque já reservado pelas batidas da folha (para avisar falta considerando todas)
  const reservado = useMemo(() => {
    const m = new Map<string, number>();
    for (const b of folha) {
      const s = d.suplementos.find((x) => x.id === b.suplementoId);
      if (!s) continue;
      for (const l of composicaoBatida(s, d, b.kgMN, data).linhas) if (l.item) m.set(l.item.id, (m.get(l.item.id) ?? 0) + l.kgMN);
    }
    return m;
  }, [folha, d, data]);
  const batida = sup && kg > 0 ? composicaoBatida(sup, d, kg, data, reservado) : null;

  const consolidado = useMemo(() => {
    const m = new Map<string, { nome: string; kgMN: number; itemId?: string }>();
    for (const b of folha) {
      const s = d.suplementos.find((x) => x.id === b.suplementoId);
      if (!s) continue;
      for (const l of composicaoBatida(s, d, b.kgMN, data).linhas) {
        const k = l.alimentoId;
        m.set(k, { nome: l.nome, kgMN: (m.get(k)?.kgMN ?? 0) + l.kgMN, itemId: l.item?.id });
      }
    }
    return [...m.values()].sort((a, b) => b.kgMN - a.kgMN);
  }, [folha, d, data]);
  const faltas = consolidado.filter((c) => c.itemId && saldoItem(c.itemId, d.movEstoque) < c.kgMN - 1e-6);

  const realizarTodas = async () => {
    setOk(null);
    if (folha.length === 0) return setErro('A folha de batida está vazia.');
    if (faltas.length && !(await confirmar(`Estoque insuficiente de ${faltas.map((f) => f.nome).join(', ')}. O saldo ficará negativo. Continuar mesmo assim?`))) return;
    if (!faltas.length && !(await confirmar(`Realizar ${folha.length} batida(s) e baixar os ingredientes do estoque?`))) return;
    for (const p of folha) {
      const s = d.suplementos.find((x) => x.id === p.suplementoId)!;
      const b: Batida = { id: novoId(), data, suplementoId: s.id, kgMN: p.kgMN, responsavel: responsavel.trim() || undefined };
      upsert('batidas', b);
      for (const l of composicaoBatida(s, d, p.kgMN, data).linhas) {
        if (l.item) upsert('movEstoque', { id: novoId(), itemId: l.item.id, data, tipo: 'saida', kg: l.kgMN, motivo: 'Mistura realizada', obs: s.nome, origem: { tipo: 'batida', id: b.id } });
      }
      // produto pronto entra no estoque (cria o item da mistura se ainda não existir)
      let item = itemDoSuplemento(s.id, d.itensEstoque);
      if (!item) {
        item = { id: novoId(), nome: s.nome, tipo: 'comercial', minimoKg: 0, suplementoId: s.id };
        upsert('itensEstoque', item);
        d.itensEstoque.push(item); // evita criar o mesmo item duas vezes nesta rodada
      }
      upsert('movEstoque', { id: novoId(), itemId: item.id, data, tipo: 'entrada', kg: p.kgMN, precoKg: composicaoMistura(s.ingredientes, d.alimentos, data).precoKgMN, motivo: 'Produção no misturador', origem: { tipo: 'batida', id: b.id } });
    }
    setFolha([]);
    setErro(null);
    setOk('Batidas realizadas: ingredientes baixados e mistura pronta lançada no estoque.');
  };

  if (misturas.length === 0) return <Card title="Misturador">Cadastre uma mistura formulada na aba Misturas para usar o misturador.</Card>;

  return (
    <div className="space-y-5">
      <Card title="Misturador digital de fórmulas">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <div className="col-span-2"><Field label="Fórmula">
            <Select value={supId} onChange={(e) => setSupId(e.target.value)}>
              {misturas.map((s) => <option key={s.id} value={s.id}>{s.nome}{s.ativo ? '' : ' (inativa)'}</option>)}
            </Select>
          </Field></div>
          <Field label="Tamanho da batida (kg MN)" hint="o que cabe no misturador"><NumInput value={kg} onChange={setKg} /></Field>
          <Field label="Data"><Input type="date" value={data} onChange={(e) => setData(e.target.value)} /></Field>
        </div>
        {batida && (
          <>
            <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm text-stone-600">
              <span>Batida seca (MS): <strong className="text-stone-900">{num(batida.kgMSTotal, 1)} kg</strong></span>
              <span>Peso na balança (MN): <strong className="text-stone-900">{num(kg, 1)} kg</strong></span>
              <span>MS da mistura: <strong className="text-stone-900">{num(batida.msPct, 1)}%</strong></span>
              <span>Custo da batida: <strong className="text-stone-900">{brl(batida.custo)}</strong> ({brl(batida.precoKgMN)}/kg)</span>
            </div>
            <div className="mt-3">
              <Tabela cab={['Ordem · ingrediente', 'Inclusão % MS', 'MS %', 'Peso seco (kg)', 'Pesar na balança (kg MN)', 'Saldo no estoque']}>
                {batida.linhas.map((l, i) => (
                  <tr key={l.alimentoId}>
                    <Td left><span className="mr-2 inline-grid h-5 w-5 place-items-center rounded-full bg-stone-100 text-xs">{i + 1}</span>{l.nome}{l.premistura && <Badge tom="azul">pré-misturar</Badge>}</Td>
                    <Td>{num(l.inclusaoMSPct, 2)}</Td>
                    <Td>{num(l.msPct, 1)}</Td>
                    <Td>{num(l.kgMS, 2)}</Td>
                    <Td className="text-base font-semibold">{num(l.kgMN, 2)}</Td>
                    <Td>{l.saldo === undefined ? <span className="text-stone-400">não vinculado</span> : <span className={cx(l.falta && 'font-medium text-red-700')}>{num(l.saldo)} kg{l.falta && ' — falta'}</span>}</Td>
                  </tr>
                ))}
              </Tabela>
            </div>
            <p className="mt-2 text-xs text-stone-500">Ordem recomendada: do maior para o menor. Ingredientes com menos de 2% da batida (ureia, núcleo) devem ser pré-misturados com uma parte do ingrediente principal antes de entrar no misturador.</p>
            <div className="mt-3 flex flex-wrap items-end gap-2">
              <Field label="Responsável pela pesagem"><Input value={responsavel} onChange={(e) => setResponsavel(e.target.value)} className="w-56" /></Field>
              <Button onClick={() => { setFolha([...folha, { id: novoId(), suplementoId: supId, kgMN: kg }]); setOk(null); }}>Adicionar à folha de batida</Button>
            </div>
          </>
        )}
      </Card>

      <Card title="Folha de batida (multifórmulas)" action={folha.length > 0 && <Button variant="secundario" onClick={() => setImprimir('folha')}>Imprimir / PDF</Button>}>
        {folha.length === 0 ? <Vazio>Adicione batidas acima para montar o roteiro do dia.</Vazio> : (
          <>
            <ul className="divide-y divide-stone-100 text-sm">
              {folha.map((b, i) => (
                <li key={b.id} className="flex items-center justify-between py-1.5">
                  <span>{i + 1}. {d.suplementos.find((s) => s.id === b.suplementoId)?.nome} — {num(b.kgMN)} kg MN</span>
                  <button className="text-xs text-stone-400 hover:text-red-600" onClick={() => setFolha(folha.filter((x) => x.id !== b.id))}>remover</button>
                </li>
              ))}
            </ul>
            <h4 className="mt-3 mb-1 text-xs font-semibold uppercase tracking-wide text-stone-500">Total de ingredientes</h4>
            <div className="flex flex-wrap gap-2 text-sm">
              {consolidado.map((c) => {
                const falta = c.itemId && saldoItem(c.itemId, d.movEstoque) < c.kgMN - 1e-6;
                return <span key={c.nome} className={cx('rounded-lg px-2.5 py-1', falta ? 'bg-red-50 text-red-800' : 'bg-stone-100')}>{c.nome}: {num(c.kgMN, 1)} kg</span>;
              })}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button onClick={realizarTodas}>Realizar todas e baixar estoque</Button>
              <Button variant="fantasma" onClick={() => setFolha([])}>Limpar roteiro</Button>
            </div>
          </>
        )}
        {ok && <p className="mt-2 text-sm text-pasto-700">✓ {ok}</p>}
        <Erro msg={erro} />
      </Card>

      <Card title="Emissor de receitas (PDF)" action={receitasSel.length > 0 && <Button variant="secundario" onClick={() => setImprimir('receitas')}>Imprimir {receitasSel.length} receita(s)</Button>}>
        <p className="mb-2 text-sm text-stone-600">Marque as fórmulas para imprimir a receita de 1.000 kg de cada uma (para afixar no barracão).</p>
        <div className="flex flex-wrap gap-2">
          {misturas.map((s) => (
            <label key={s.id} className={cx('flex cursor-pointer items-center gap-2 rounded-xl px-3 py-1.5 text-sm ring-1', receitasSel.includes(s.id) ? 'bg-pasto-50 ring-pasto-300' : 'ring-stone-200')}>
              <input type="checkbox" checked={receitasSel.includes(s.id)} onChange={(e) => setReceitasSel(e.target.checked ? [...receitasSel, s.id] : receitasSel.filter((x) => x !== s.id))} />
              {s.nome}
            </label>
          ))}
        </div>
      </Card>

      <Card title="Batidas realizadas">
        {d.batidas.length === 0 ? <Vazio>Nenhuma batida realizada.</Vazio> : (
          <Tabela cab={['Data', 'Fórmula', 'Quantidade', 'Responsável', '']}>
            {[...d.batidas].sort((a, b) => b.data.localeCompare(a.data)).slice(0, 50).map((b) => (
              <tr key={b.id}>
                <Td left>{fmtData(b.data)}</Td>
                <Td>{d.suplementos.find((s) => s.id === b.suplementoId)?.nome}</Td>
                <Td>{num(b.kgMN)} kg</Td>
                <Td>{b.responsavel ?? '—'}</Td>
                <Td><button className="text-xs text-stone-300 hover:text-red-600" onClick={() => confirmar('Excluir esta batida? As baixas e a entrada no estoque são desfeitas.').then((ok) => ok && remover('batidas', b.id))}>excluir</button></Td>
              </tr>
            ))}
          </Tabela>
        )}
      </Card>

      {imprimir && (
        <Impressao onFechar={() => setImprimir(null)}>
          {imprimir === 'folha' ? (
            <FolhaImpressa titulo="Folha de batida do misturador" data={data} responsavel={responsavel} itens={folha.map((b) => ({ sup: d.suplementos.find((s) => s.id === b.suplementoId)!, kg: b.kgMN }))} />
          ) : (
            <FolhaImpressa titulo="Receitas de misturas — base 1.000 kg" data={data} responsavel={responsavel} itens={receitasSel.map((id) => ({ sup: d.suplementos.find((s) => s.id === id)!, kg: 1000 }))} />
          )}
        </Impressao>
      )}
    </div>
  );
}

function FolhaImpressa({ titulo, data, responsavel, itens }: { titulo: string; data: string; responsavel: string; itens: { sup: Suplemento; kg: number }[] }) {
  const { dados: d } = useStore();
  return (
    <div className="space-y-6 text-[13px] text-black">
      <header className="border-b border-black pb-2">
        <h1 className="text-lg font-bold">Mr. Pasto — {titulo}</h1>
        <p>{d.fazenda.nome} · Emissão: {fmtData(data)} · Responsável: {responsavel || '______________________'}</p>
      </header>
      {itens.map(({ sup, kg }, i) => {
        const b = composicaoBatida(sup, d, kg, data);
        return (
          <section key={i} className="break-inside-avoid">
            <h2 className="font-bold">{i + 1}. {sup.nome} — {num(kg)} kg MN (seca: {num(b.kgMSTotal, 1)} kg MS · MS {num(b.msPct, 1)}%)</h2>
            <table className="mt-1 w-full border-collapse">
              <thead><tr>{['Ordem', 'Matéria-prima', 'Incl. % MS', 'Peso seco (kg)', 'Pesar na balança (kg)', 'Conferido'].map((h) => <th key={h} className="border border-black px-2 py-1 text-left">{h}</th>)}</tr></thead>
              <tbody>
                {b.linhas.map((l, k) => (
                  <tr key={l.alimentoId}>
                    <td className="border border-black px-2 py-1">{k + 1}</td>
                    <td className="border border-black px-2 py-1">{l.nome}{l.premistura ? ' (pré-misturar)' : ''}</td>
                    <td className="border border-black px-2 py-1 text-right">{num(l.inclusaoMSPct, 2)}</td>
                    <td className="border border-black px-2 py-1 text-right">{num(l.kgMS, 2)}</td>
                    <td className="border border-black px-2 py-1 text-right font-bold">{num(l.kgMN, 2)}</td>
                    <td className="border border-black px-2 py-1">☐</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        );
      })}
      <footer className="pt-6">Assinatura: ______________________________</footer>
    </div>
  );
}

/** Mostra o conteúdo em tela cheia e abre a impressão do navegador (Salvar como PDF). */
function Impressao({ children, onFechar }: { children: React.ReactNode; onFechar: () => void }) {
  return createPortal(
    <div id="area-impressao" className="fixed inset-0 z-[60] overflow-y-auto bg-white p-6">
      <div className="mb-4 flex gap-2 print:hidden">
        <Button onClick={() => window.print()}>Imprimir / salvar PDF</Button>
        <Button variant="secundario" onClick={onFechar}>Fechar visualização</Button>
      </div>
      {children}
    </div>,
    document.body,
  );
}
