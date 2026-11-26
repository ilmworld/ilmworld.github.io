import { useMemo, useState } from 'react';
import { entradaDoLote, projetar, type EntradaProjecao } from '../domain/economia';
import { cabecasNaData } from '../domain/zootecnia';
import { useStore } from '../store/store';
import { brl, Button, Card, cx, Field, num, NumInput, Select, Stat } from '../ui/kit';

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
