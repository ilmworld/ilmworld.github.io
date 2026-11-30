import { useMemo, useState } from 'react';
import { entradaDoLote, projetar, type EntradaProjecao } from '../domain/economia';
import { cabecasNaData } from '../domain/zootecnia';
import { resultadoCenario } from '../domain/planejamento';
import type { Cenario, PeriodoCenario } from '../domain/types';
import { novoId, useStore } from '../store/store';
import { Badge, brl, Button, Card, confirmar, cx, Field, Input, num, NumInput, Select, Stat, Tabela, Td, Vazio } from '../ui/kit';

const CAMPOS: { k: keyof EntradaProjecao; label: string; dec?: number }[] = [
  { k: 'pesoAtualKg', label: 'Peso atual (kg)' },
  { k: 'pesoAlvoKg', label: 'Peso de saída (kg)' },
  { k: 'gmdKg', label: 'GMD daqui pra frente (kg/dia)', dec: 3 },
  { k: 'precoArroba', label: 'Preço da @ na venda (R$)' },
  { k: 'rendSaidaPct', label: 'Rendimento de carcaça (%)' },
  { k: 'custoSuplementoCabDia', label: 'Suplemento (R$/cab/dia)', dec: 2 },
  { k: 'custoFixoCabDia', label: 'Custo fixo (R$/cab/dia)', dec: 2 },
  { k: 'custoAquisicaoCab', label: 'Aquisição (R$/cab)' },
];

export function Simulador({ hoje }: { hoje: string }) {
  const [sub, setSub] = useState<'lote' | 'cenarios'>('cenarios');
  return (
    <div className="space-y-5">
      <div className="inline-flex rounded-xl bg-stone-100 p-1 text-sm">
        {([['cenarios', 'Comparador de cenários'], ['lote', 'Projeção econômica do lote']] as const).map(([id, nome]) => (
          <button key={id} onClick={() => setSub(id)} className={cx('rounded-lg px-3 py-1.5 font-medium', sub === id ? 'bg-white text-pasto-800 shadow-sm' : 'text-stone-600')}>{nome}</button>
        ))}
      </div>
      {sub === 'lote' ? <ProjecaoLote hoje={hoje} /> : <Cenarios hoje={hoje} />}
    </div>
  );
}

function ProjecaoLote({ hoje }: { hoje: string }) {
  const { dados: d } = useStore();
  const lotes = d.lotes.filter((l) => !l.encerrado);
  const [loteId, setLoteId] = useState(lotes[0]?.id ?? '');
  const lote = d.lotes.find((l) => l.id === loteId);
  const base = useMemo(() => (lote ? entradaDoLote(lote, d, hoje) : null), [lote, d, hoje]);
  const [ajustes, setAjustes] = useState<Partial<EntradaProjecao>>({});
  const e = base ? { ...base, ...ajustes } : null;
  const p = e ? projetar(e) : null;
  const pBase = base ? projetar(base) : null;

  if (!e || !p || !pBase || !lote) return <Card title="Simulador">Cadastre um lote para simular.</Card>;

  const precos = [-40, -20, 0, 20, 40].map((x) => e.precoArroba + x);
  const gmds = [-0.15, -0.075, 0, 0.075, 0.15].map((x) => Math.max(0.05, e.gmdKg + x));

  return (
    <div className="space-y-5">
      <Card
        title="Simulador econômico do lote"
        action={
          <Select value={loteId} onChange={(ev) => { setLoteId(ev.target.value); setAjustes({}); }} className="w-56">
            {lotes.map((l) => <option key={l.id} value={l.id}>{l.nome}</option>)}
          </Select>
        }
      >
        <p className="mb-4 text-sm text-stone-600">
          Os campos vêm preenchidos com os dados reais do lote (peso projetado, GMD medido, suplemento do pasto atual e custo já gasto). Altere para testar cenários — campos alterados ficam destacados.
        </p>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {CAMPOS.map(({ k, label, dec }) => (
            <Field key={k} label={label} hint={ajustes[k] !== undefined ? `real: ${num(base![k], dec ?? 0)}` : undefined}>
              <NumInput
                value={Number(e[k].toFixed(dec ?? 0))}
                onChange={(v) => setAjustes((a) => ({ ...a, [k]: v }))}
                className={cx(ajustes[k] !== undefined && 'border-amber-400 bg-amber-50')}
              />
            </Field>
          ))}
        </div>
        {Object.keys(ajustes).length > 0 && <Button variant="fantasma" className="mt-2" onClick={() => setAjustes({})}>↺ Voltar aos dados reais</Button>}
      </Card>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Dias até a saída" value={num(p.diasRestantes)} hint={`ciclo total ${num(p.diasTotais)} dias`} />
        <Stat label="Custo da @ produzida" value={brl(p.custoArrobaProduzida, 0)} hint={`${num(p.arrobasProduzidas, 1)} @ produzidas/cab`} />
        <Stat label="Margem por cabeça" value={brl(p.margemCab, 0)} hint={`lote: ${brl(p.margemCab * cabecasNaData(lote, d.ajustes, hoje), 0)}`} tone={p.margemCab > 0 ? 'bom' : 'ruim'} />
        <Stat label="Rentabilidade" value={`${num(p.rentabilidadeMesPct, 2)}% a.m.`} hint={`@ de equilíbrio ${brl(p.precoEquilibrioArroba, 0)}`} tone={p.rentabilidadeMesPct > 1 ? 'bom' : p.rentabilidadeMesPct > 0 ? 'alerta' : 'ruim'} />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Composição do custo por cabeça">
          <Barras
            itens={[
              { k: 'Aquisição', v: e.custoAquisicaoCab, c: 'bg-stone-400' },
              { k: 'Suplemento já gasto', v: e.custoSuplementoRealizadoCab, c: 'bg-pasto-400' },
              { k: 'Suplemento a gastar', v: p.custoSuplementoTotalCab - e.custoSuplementoRealizadoCab, c: 'bg-pasto-600' },
              { k: 'Custo fixo', v: p.custoFixoTotalCab, c: 'bg-amber-500' },
            ]}
            total={p.custoTotalCab}
            receita={p.receitaCab}
          />
        </Card>

        <Card title="Sensibilidade: margem por cabeça">
          <div className="overflow-x-auto">
            <table className="w-full text-xs tabular-nums">
              <thead>
                <tr>
                  <th className="p-1.5 text-left font-medium text-stone-500">@ \ GMD</th>
                  {gmds.map((g) => <th key={g} className="p-1.5 text-right font-medium text-stone-500">{num(g, 3)}</th>)}
                </tr>
              </thead>
              <tbody>
                {precos.map((pr) => (
                  <tr key={pr}>
                    <th className="p-1.5 text-left font-medium text-stone-500">{brl(pr, 0)}</th>
                    {gmds.map((g) => {
                      const m = projetar({ ...e, precoArroba: pr, gmdKg: g }).margemCab;
                      const centro = pr === e.precoArroba && g === e.gmdKg;
                      return (
                        <td key={g} className={cx('p-1.5 text-right', m >= 0 ? 'text-pasto-800' : 'text-red-700', centro && 'rounded-md bg-stone-100 font-semibold')} style={{ backgroundColor: centro ? undefined : m >= 0 ? `rgba(22,101,52,${Math.min(0.18, m / 8000)})` : `rgba(185,28,28,${Math.min(0.18, -m / 4000)})` }}>
                          {num(m)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-stone-500">Mais GMD encurta o ciclo e dilui o custo fixo — por isso a margem sobe mesmo com o mesmo preço da @.</p>
        </Card>
      </div>
    </div>
  );
}

function Barras({ itens, total, receita }: { itens: { k: string; v: number; c: string }[]; total: number; receita: number }) {
  const max = Math.max(total, receita);
  return (
    <div className="space-y-3 text-sm">
      <div>
        <div className="mb-1 flex justify-between"><span className="text-stone-600">Custo total</span><span className="font-medium tabular-nums">{brl(total, 0)}</span></div>
        <div className="flex h-5 overflow-hidden rounded-md bg-stone-100" style={{ width: `${(total / max) * 100}%` }}>
          {itens.map((i) => <div key={i.k} className={i.c} style={{ width: `${(Math.max(0, i.v) / total) * 100}%` }} title={`${i.k}: ${brl(i.v, 0)}`} />)}
        </div>
      </div>
      <div>
        <div className="mb-1 flex justify-between"><span className="text-stone-600">Receita</span><span className="font-medium tabular-nums">{brl(receita, 0)}</span></div>
        <div className="h-5 rounded-md bg-sky-600" style={{ width: `${(receita / max) * 100}%` }} />
      </div>
      <ul className="grid grid-cols-2 gap-1.5 pt-1">
        {itens.map((i) => (
          <li key={i.k} className="flex items-center gap-2 text-xs text-stone-600">
            <span className={cx('h-2.5 w-2.5 rounded-sm', i.c)} /> {i.k}: <span className="tabular-nums text-stone-900">{brl(i.v, 0)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ====================== Comparador de cenários ====================== */

const BASE: { k: keyof Omit<Cenario, 'id' | 'nome' | 'periodos'>; label: string }[] = [
  { k: 'cabecas', label: 'Nº de cabeças' },
  { k: 'idadeMeses', label: 'Idade de entrada (meses)' },
  { k: 'pesoInicialKg', label: 'Peso médio inicial (kg)' },
  { k: 'precoArrobaCompra', label: 'Preço @ compra (R$/@)' },
  { k: 'precoArrobaVenda', label: 'Preço @ venda (R$/@)' },
  { k: 'rendEntradaPct', label: 'Rend. carcaça entrada (%)' },
  { k: 'rendSaidaPct', label: 'Rend. carcaça venda (%)' },
  { k: 'custoFixoCabDia', label: 'Custo fixo (R$/cab/dia)' },
];

function Cenarios({ hoje }: { hoje: string }) {
  const { dados: d, upsert, remover } = useStore();
  const resultados = useMemo(() => d.cenarios.map((c) => ({ c, r: resultadoCenario(c, d, hoje) })), [d, hoje]);
  const melhor = resultados.reduce<string | null>((m, x) => (m === null || x.r.lucroCab > resultados.find((y) => y.c.id === m)!.r.lucroCab ? x.c.id : m), null);

  const novo = () => {
    const ult = d.cenarios[d.cenarios.length - 1];
    upsert('cenarios', ult
      ? { ...ult, id: novoId(), nome: `Cenário ${d.cenarios.length + 1}`, periodos: ult.periodos.map((p) => ({ ...p, id: novoId() })) }
      : { id: novoId(), nome: 'Cenário 1', cabecas: 100, idadeMeses: 12, pesoInicialKg: 300, precoArrobaCompra: d.parametros.precoArrobaVenda, precoArrobaVenda: d.parametros.precoArrobaVenda, rendEntradaPct: d.parametros.rendimentoCarcacaEntradaPct, rendSaidaPct: d.parametros.rendimentoCarcacaSaidaPct, custoFixoCabDia: d.parametros.custoFixoCabDia,
          periodos: [{ id: novoId(), dias: 120, gmdKg: 0.6, consumoPctPV: 0.1, precoKgMN: 2.5, msPct: 90, descricao: 'Águas' }] });
  };

  return (
    <>
      <Card title="Simulador zootécnico — comparador de cenários" action={<Button onClick={novo}>+ Adicionar cenário</Button>}>
        {resultados.length === 0 ? <Vazio>Adicione um cenário para comparar estratégias.</Vazio> : (
          <Tabela cab={['Cenário', 'Dias', 'GMD médio', 'Peso final', 'Invest. nutrição/cab', 'Custo @ produzida', 'Lucro/cab', 'Lucro do lote']}>
            {resultados.map(({ c, r }) => (
              <tr key={c.id} className={cx(c.id === melhor && 'bg-pasto-50/60')}>
                <Td left><span className="font-medium">{c.nome}</span> {c.id === melhor && resultados.length > 1 && <Badge tom="verde">melhor margem</Badge>}</Td>
                <Td>{r.diasTotais}</Td>
                <Td>{num(r.gmdMedio, 3)}</Td>
                <Td>{num(r.pesoFinal)} kg</Td>
                <Td>{brl(r.custoNutriCab, 0)}</Td>
                <Td>{brl(r.custoArrobaProduzida, 0)}</Td>
                <Td className={r.lucroCab >= 0 ? 'text-pasto-700' : 'text-red-700'}>{brl(r.lucroCab, 0)}</Td>
                <Td>{brl(r.lucroLote, 0)}</Td>
              </tr>
            ))}
          </Tabela>
        )}
      </Card>

      {resultados.length > 1 && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card title="Lucro líquido por animal (R$)"><BarrasComparacao valores={resultados.map(({ c, r }) => ({ k: c.nome, v: r.lucroCab }))} /></Card>
          <Card title="Custo da @ produzida (R$/@)"><BarrasComparacao valores={resultados.map(({ c, r }) => ({ k: c.nome, v: Number.isFinite(r.custoArrobaProduzida) ? r.custoArrobaProduzida : 0 }))} invertido /></Card>
        </div>
      )}

      {resultados.map(({ c, r }) => (
        <CartaoCenario key={c.id} c={c} r={r} hoje={hoje}
          onChange={(x) => upsert('cenarios', x)}
          onDuplicar={() => upsert('cenarios', { ...c, id: novoId(), nome: `${c.nome} (cópia)`, periodos: c.periodos.map((p) => ({ ...p, id: novoId() })) })}
          onExcluir={() => confirmar(`Excluir "${c.nome}"?`).then((ok) => ok && remover('cenarios', c.id))} />
      ))}
    </>
  );
}

function BarrasComparacao({ valores, invertido }: { valores: { k: string; v: number }[]; invertido?: boolean }) {
  const max = Math.max(1, ...valores.map((x) => Math.abs(x.v)));
  const melhor = invertido ? Math.min(...valores.map((x) => x.v)) : Math.max(...valores.map((x) => x.v));
  return (
    <div className="space-y-2 text-sm">
      {valores.map((x) => (
        <div key={x.k}>
          <div className="mb-0.5 flex justify-between"><span className="text-stone-600">{x.k}</span><span className="tabular-nums font-medium">{brl(x.v, 0)}</span></div>
          <div className="h-4 rounded bg-stone-100"><div className={cx('h-full rounded', x.v < 0 ? 'bg-red-500' : x.v === melhor ? 'bg-pasto-700' : 'bg-pasto-400')} style={{ width: `${(Math.abs(x.v) / max) * 100}%` }} /></div>
        </div>
      ))}
    </div>
  );
}

function CartaoCenario({ c, r, hoje, onChange, onDuplicar, onExcluir }: { c: Cenario; r: ReturnType<typeof resultadoCenario>; hoje: string; onChange: (c: Cenario) => void; onDuplicar: () => void; onExcluir: () => void }) {
  const { dados: d } = useStore();
  const setP = (id: string, patch: Partial<PeriodoCenario>) => onChange({ ...c, periodos: c.periodos.map((p) => (p.id === id ? { ...p, ...patch } : p)) });
  void hoje;
  return (
    <Card
      title={<Input value={c.nome} onChange={(e) => onChange({ ...c, nome: e.target.value })} className="w-64 py-1 font-semibold" />}
      action={<div className="flex gap-2"><Button variant="secundario" onClick={onDuplicar}>Duplicar</Button><Button variant="fantasma" className="text-red-700" onClick={onExcluir}>Excluir</Button></div>}
    >
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {BASE.map(({ k, label }) => (
          <Field key={k} label={label}><NumInput value={c[k] ?? NaN} onChange={(v) => onChange({ ...c, [k]: v })} /></Field>
        ))}
      </div>
      <h4 className="mt-4 mb-2 text-sm font-semibold text-stone-800">Períodos (recria, terminação, safra/safrinha…)</h4>
      <div className="space-y-2">
        {r.periodos.map((p, i) => (
          <div key={p.id} className="grid grid-cols-2 items-end gap-2 rounded-xl bg-stone-50 p-2 md:grid-cols-8">
            <Field label={`Período ${i + 1}`}><Input value={p.descricao ?? ''} onChange={(e) => setP(p.id, { descricao: e.target.value })} placeholder="ex.: Águas" /></Field>
            <Field label="Dias"><NumInput value={p.dias} onChange={(v) => setP(p.id, { dias: v })} /></Field>
            <Field label="GMD meta (kg/d)"><NumInput value={p.gmdKg} onChange={(v) => setP(p.id, { gmdKg: v })} /></Field>
            <Field label="Consumo (% PV)"><NumInput value={p.consumoPctPV} onChange={(v) => setP(p.id, { consumoPctPV: v })} /></Field>
            <Field label="Suplemento">
              <Select value={p.suplementoId ?? ''} onChange={(e) => {
                const s = d.suplementos.find((x) => x.id === e.target.value);
                setP(p.id, { suplementoId: e.target.value || undefined, ...(s ? { consumoPctPV: s.consumoAlvoPctPV } : {}) });
              }}>
                <option value="">Manual (preço abaixo)</option>
                {d.suplementos.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
              </Select>
            </Field>
            <Field label="Preço (R$/kg MN)"><NumInput value={Number(p.preco.toFixed(3))} onChange={(v) => setP(p.id, { precoKgMN: v })} disabled={!!p.suplementoId} /></Field>
            <div className="text-xs text-stone-600">GP: <strong>{num(p.ganho, 1)} kg</strong><br />Custo: <strong>{brl(p.custo, 0)}</strong>/cab</div>
            <button className="justify-self-end text-xs text-stone-400 hover:text-red-600" onClick={() => onChange({ ...c, periodos: c.periodos.filter((x) => x.id !== p.id) })}>remover</button>
          </div>
        ))}
        <Button variant="secundario" onClick={() => onChange({ ...c, periodos: [...c.periodos, { id: novoId(), dias: 90, gmdKg: 0.5, consumoPctPV: 0.1, precoKgMN: 2.5, msPct: 90 }] })}>+ Adicionar período</Button>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2 text-sm md:grid-cols-3 lg:grid-cols-5">
        {[
          ['GP vivo total', `${num(r.pesoFinal - c.pesoInicialKg, 1)} kg`],
          ['Peso de saída', `${num(r.pesoFinal)} kg`],
          ['Carcaça final', `${num(r.carcacaFinalKg)} kg`],
          ['GMD médio', `${num(r.gmdMedio, 3)} kg`],
          ['Suplemento consumido', `${num(r.consumoKgCab)} kg/cab`],
          ['Nutrição do lote', brl(r.custoNutriLote, 0)],
          ['Custo fixo do ciclo', `${brl(r.custoFixoCab, 0)}/cab`],
          ['Custo @ produzida', brl(r.custoArrobaProduzida, 0)],
          ['Margem / cab', brl(r.lucroCab, 0)],
        ].map(([k, v]) => <div key={k} className="rounded-xl bg-white px-3 py-2 ring-1 ring-stone-200"><div className="text-xs text-stone-500">{k}</div><div className="font-semibold tabular-nums">{v}</div></div>)}
      </div>
    </Card>
  );
}
