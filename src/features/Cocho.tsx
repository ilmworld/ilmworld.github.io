import { useMemo, useState } from 'react';
import { fmtData } from '../domain/datas';
import { cargaNoPasto } from '../domain/pastos';
import { todosCochos } from '../domain/suplementacao';
import { novoId, useStore } from '../store/store';
import { Badge, brl, Button, Card, confirmar, Erro, Field, Input, num, NumInput, Select, Tabela, Td, validar, Vazio, type Tom } from '../ui/kit';

export function Cocho({ hoje }: { hoje: string }) {
  const { dados: d, remover } = useStore();
  const cochos = useMemo(() => todosCochos(d, hoje), [d, hoje]);
  const tol = d.parametros.toleranciaConsumoPct;
  const tomDesvio = (v: number): Tom => (Math.abs(v) <= tol ? 'verde' : Math.abs(v) <= tol * 2 ? 'amarelo' : 'vermelho');

  return (
    <div className="space-y-5">
      <RegistroRapido hoje={hoje} />

      {cochos.length === 0 && <Vazio>Nenhum abastecimento registrado ainda.</Vazio>}
      {cochos.map((c) => {
        const pasto = d.pastos.find((p) => p.id === c.pastoId);
        const alvoG = (cargaNoPasto(c.pastoId, d, hoje).pesoVivoTotalKg / Math.max(1, cargaNoPasto(c.pastoId, d, hoje).cabecas)) * c.suplemento.consumoAlvoPctPV * 10;
        return (
          <Card
            key={`${c.pastoId}-${c.suplemento.id}`}
            title={<span>{pasto?.nome} · <span className="font-normal text-stone-600">{c.suplemento.nome}</span></span>}
            action={c.mediaDesvioPct !== null && <Badge tom={tomDesvio(c.mediaDesvioPct)}>média {c.mediaDesvioPct > 0 ? '+' : ''}{num(c.mediaDesvioPct)}% do alvo</Badge>}
          >
            <div className="mb-3 flex flex-wrap gap-x-6 gap-y-1 text-sm text-stone-600">
              <span>Alvo: <strong className="text-stone-900">{num(c.suplemento.consumoAlvoPctPV, 3)}% PV</strong> (~{num(alvoG)} g/cab/dia hoje)</span>
              {c.emAberto && <span>Último: {num(c.emAberto.kgMN)} kg em {fmtData(c.emAberto.data)}</span>}
              {c.previsaoReabastecer && (
                <span>Reabastecer por volta de <strong className={c.previsaoReabastecer <= hoje ? 'text-red-700' : 'text-stone-900'}>{fmtData(c.previsaoReabastecer)}</strong></span>
              )}
            </div>
            {c.periodos.length === 0 ? (
              <p className="text-sm text-stone-500">É preciso pelo menos dois abastecimentos para medir o consumo.</p>
            ) : (
              <Tabela cab={['Período', 'Dias', 'Fornecido', 'g/cab/dia', '% PV', 'Desvio', 'R$/cab/dia']}>
                {[...c.periodos].reverse().map((p) => (
                  <tr key={p.inicio}>
                    <Td left>{fmtData(p.inicio)} → {fmtData(p.fim)}</Td>
                    <Td>{p.dias}</Td>
                    <Td>{num(p.kgMN)} kg</Td>
                    <Td className="font-medium">{num(p.gCabDia)}</Td>
                    <Td>{num(p.pctPV, 3)}</Td>
                    <Td><Badge tom={tomDesvio(p.desvioPct)}>{p.desvioPct > 0 ? '+' : ''}{num(p.desvioPct)}%</Badge></Td>
                    <Td>{brl(p.custoCabDia)}</Td>
                  </tr>
                ))}
              </Tabela>
            )}
            <HistoricoFornecimentos pastoId={c.pastoId} supId={c.suplemento.id} onRemover={(id) => confirmar('Excluir este abastecimento?').then((ok) => ok && remover('fornecimentos', id))} />
          </Card>
        );
      })}

    </div>
  );
}

function HistoricoFornecimentos({ pastoId, supId, onRemover }: { pastoId: string; supId: string; onRemover: (id: string) => void }) {
  const { dados: d } = useStore();
  const [aberto, setAberto] = useState(false);
  const lista = d.fornecimentos.filter((f) => f.pastoId === pastoId && f.suplementoId === supId).sort((a, b) => b.data.localeCompare(a.data));
  return (
    <div className="mt-3">
      <button className="text-xs font-medium text-stone-500 hover:text-stone-800" onClick={() => setAberto(!aberto)}>
        {aberto ? '▾' : '▸'} {lista.length} abastecimentos
      </button>
      {aberto && (
        <ul className="mt-2 divide-y divide-stone-100 text-sm">
          {lista.map((f) => (
            <li key={f.id} className="flex justify-between py-1">
              <span>{fmtData(f.data)} — {num(f.kgMN)} kg</span>
              <button className="text-xs text-stone-300 hover:text-red-600" onClick={() => onRemover(f.id)}>excluir</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Formulário curto, pensado para o celular no campo: pasto, produto, sacos. */
function RegistroRapido({ hoje }: { hoje: string }) {
  const { dados: d, upsert } = useStore();
  const [pastoId, setPastoId] = useState('');
  const [supId, setSupId] = useState('');
  const [data, setData] = useState(hoje);
  const [unidade, setUnidade] = useState<'sacos' | 'kg'>('sacos');
  const [qtd, setQtd] = useState(NaN);
  const [erro, setErro] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const sup = d.suplementos.find((s) => s.id === supId);
  const kg = unidade === 'sacos' ? qtd * (sup?.pesoSacoKg ?? 0) : qtd;

  const escolherPasto = (id: string) => {
    setPastoId(id);
    const ult = d.fornecimentos.filter((f) => f.pastoId === id).sort((a, b) => b.data.localeCompare(a.data))[0];
    if (ult) setSupId(ult.suplementoId); // sugere o produto que já vinha sendo usado
  };

  const salvar = () => {
    const e = validar([
      [pastoId !== '', 'Escolha o pasto.'],
      [supId !== '', 'Escolha o suplemento.'],
      [qtd > 0, 'Informe a quantidade.'],
      [data <= hoje, 'Data no futuro.'],
    ]);
    setOk(null);
    if (e) return setErro(e);
    upsert('fornecimentos', { id: novoId(), pastoId, suplementoId: supId, data, kgMN: kg });
    setErro(null);
    setQtd(NaN);
    setOk(`${num(kg)} kg de ${sup?.nome} no ${d.pastos.find((p) => p.id === pastoId)?.nome}.`);
  };

  return (
    <Card title="Registrar fornecimento nos cochos (salga)">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Field label="Pasto">
          <Select value={pastoId} onChange={(e) => escolherPasto(e.target.value)}>
            <option value="">Selecione…</option>
            {d.pastos.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
          </Select>
        </Field>
        <Field label="Suplemento">
          <Select value={supId} onChange={(e) => setSupId(e.target.value)}>
            <option value="">Selecione…</option>
            {d.suplementos.filter((s) => s.ativo || s.id === supId).map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
          </Select>
        </Field>
        <Field label="Data"><Input type="date" value={data} max={hoje} onChange={(e) => setData(e.target.value)} /></Field>
        <Field label="Unidade">
          <Select value={unidade} onChange={(e) => setUnidade(e.target.value as 'sacos' | 'kg')}>
            <option value="sacos">Sacos{sup ? ` de ${sup.pesoSacoKg} kg` : ''}</option>
            <option value="kg">kg</option>
          </Select>
        </Field>
        <Field label="Quantidade" hint={unidade === 'sacos' && qtd > 0 && sup ? `= ${num(kg)} kg` : undefined}><NumInput value={qtd} onChange={setQtd} /></Field>
      </div>
      <div className="mt-3 flex items-center gap-3">
        <Button onClick={salvar}>Registrar</Button>
        {ok && <span className="text-sm text-pasto-700">✓ {ok}</span>}
      </div>
      <div className="mt-2"><Erro msg={erro} /></div>
    </Card>
  );
}
