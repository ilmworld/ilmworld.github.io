import { useMemo, useState } from 'react';
import { fmtData } from '../domain/datas';
import { itemDoSuplemento, saldoItem } from '../domain/estoque';
import { precoSuplemento } from '../domain/nutricao';
import { cargaNoPasto } from '../domain/pastos';
import { todosCochos, type PeriodoConsumo } from '../domain/suplementacao';
import type { Fornecimento } from '../domain/types';
import { novoId, useStore } from '../store/store';
import { Badge, brl, Button, Card, confirmar, Erro, Field, Input, Modal, num, NumInput, Select, Stat, Tabela, Td, validar, Vazio, type Tom } from '../ui/kit';

export function Cocho({ hoje }: { hoje: string }) {
  const { dados: d, remover } = useStore();
  const [registrar, setRegistrar] = useState(false);
  const [retiro, setRetiro] = useState('');
  const [pastoF, setPastoF] = useState('');
  const cochos = useMemo(() => todosCochos(d, hoje), [d, hoje]);
  const tol = d.parametros.toleranciaConsumoPct;
  const tomDesvio = (v: number): Tom => (Math.abs(v) <= tol ? 'verde' : Math.abs(v) <= tol * 2 ? 'amarelo' : 'vermelho');
  const retiros = [...new Set(d.pastos.map((p) => p.retiro))].sort();
  const pastosFiltro = d.pastos.filter((p) => !retiro || p.retiro === retiro);

  // Histórico plano: cada abastecimento com o consumo calculado do seu período
  const historico = useMemo(() => {
    const periodoDe = new Map<string, PeriodoConsumo>();
    for (const c of cochos) for (const p of c.periodos) periodoDe.set(`${c.pastoId}|${c.suplemento.id}|${p.inicio}`, p);
    return d.fornecimentos
      .filter((f) => {
        const p = d.pastos.find((x) => x.id === f.pastoId);
        return (!retiro || p?.retiro === retiro) && (!pastoF || f.pastoId === pastoF);
      })
      .sort((a, b) => b.data.localeCompare(a.data))
      .map((f) => ({ f, periodo: periodoDe.get(`${f.pastoId}|${f.suplementoId}|${f.data}`) }));
  }, [d, cochos, retiro, pastoF]);

  const totalKg = historico.reduce((s, h) => s + h.f.kgMN, 0);
  const sacos = historico.reduce((s, h) => {
    const sup = d.suplementos.find((x) => x.id === h.f.suplementoId);
    return s + (sup?.fornecidoEmSacos && sup.pesoSacoKg > 0 ? h.f.kgMN / sup.pesoSacoKg : 0);
  }, 0);
  const comPeriodo = historico.filter((h) => h.periodo);
  const cd = comPeriodo.reduce((s, h) => s + h.periodo!.cabecaDias, 0);
  const consumoMedio = cd > 0 ? comPeriodo.reduce((s, h) => s + h.periodo!.gCabDia * h.periodo!.cabecaDias, 0) / cd : null;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Registros" value={num(historico.length)} hint="abastecimentos filtrados" />
        <Stat label="Total fornecido" value={`${num(totalKg / 1000, 2)} t MN`} />
        <Stat label="Sacos depositados" value={num(sacos)} />
        <Stat label="Consumo médio real" value={consumoMedio === null ? '—' : `${num(consumoMedio)} g/cab/dia`} hint="ponderado por cabeça-dia" />
      </div>

      <Card title="Controle de salga" action={<Button onClick={() => setRegistrar(true)}>+ Registrar fornecimento</Button>}>
        <div className="mb-3 grid grid-cols-2 gap-2 md:w-1/2">
          <Select value={retiro} onChange={(e) => { setRetiro(e.target.value); setPastoF(''); }}>
            <option value="">Todos os retiros</option>
            {retiros.map((r) => <option key={r}>{r}</option>)}
          </Select>
          <Select value={pastoF} onChange={(e) => setPastoF(e.target.value)}>
            <option value="">Todos os pastos</option>
            {pastosFiltro.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
          </Select>
        </div>
        {historico.length === 0 ? (
          <Vazio>Nenhum fornecimento registrado.</Vazio>
        ) : (
          <Tabela cab={['Data', 'Pasto', 'Suplemento', 'Fornecido', 'Rebanho', 'Intervalo', 'Consumo real', '']}>
            {historico.slice(0, 200).map(({ f, periodo }) => {
              const sup = d.suplementos.find((s) => s.id === f.suplementoId);
              const rebanho = f.cabecasInformadas ?? cargaNoPasto(f.pastoId, d, f.data).cabecas;
              return (
                <tr key={f.id}>
                  <Td left>{fmtData(f.data)}</Td>
                  <Td>{d.pastos.find((p) => p.id === f.pastoId)?.nome}</Td>
                  <Td>{sup?.nome}</Td>
                  <Td>{num(f.kgMN)} kg{sup?.fornecidoEmSacos ? <div className="text-xs text-stone-500">{num(f.kgMN / sup.pesoSacoKg, 1)} sacos</div> : null}</Td>
                  <Td>{num(rebanho)} cab.{f.cabecasInformadas ? <div className="text-xs text-stone-500">informado</div> : null}</Td>
                  <Td>{periodo ? `${periodo.dias} d` : <span className="text-stone-400">em aberto</span>}</Td>
                  <Td>{periodo ? <span className="flex flex-col items-end gap-0.5">{num(periodo.gCabDia)} g/cab/dia <Badge tom={tomDesvio(periodo.desvioPct)}>{periodo.desvioPct > 0 ? '+' : ''}{num(periodo.desvioPct)}%</Badge></span> : '—'}</Td>
                  <Td><button className="text-xs text-stone-300 hover:text-red-600" onClick={() => confirmar('Excluir este fornecimento? A baixa no estoque também é desfeita.').then((ok) => ok && remover('fornecimentos', f.id))}>excluir</button></Td>
                </tr>
              );
            })}
          </Tabela>
        )}
        <details className="mt-3 text-sm text-stone-600">
          <summary className="cursor-pointer font-medium text-stone-700">Como funciona o cálculo de consumo?</summary>
          <p className="mt-2">Cada fornecimento é considerado consumido até o fornecimento seguinte no mesmo pasto. O consumo real é o total fornecido dividido pelas cabeças × dias do período (as entradas e saídas de lotes são contadas dia a dia, ou vale o rebanho informado no lançamento). O desvio compara com o consumo-alvo da estratégia em % do peso vivo. O último fornecimento fica "em aberto" até o próximo ser lançado.</p>
        </details>
      </Card>

      {cochos.filter((c) => (!retiro || d.pastos.find((p) => p.id === c.pastoId)?.retiro === retiro) && (!pastoF || c.pastoId === pastoF)).map((c) => {
        const pasto = d.pastos.find((p) => p.id === c.pastoId);
        const carga = cargaNoPasto(c.pastoId, d, hoje);
        const alvoG = carga.cabecas ? (carga.pesoVivoTotalKg / carga.cabecas) * c.suplemento.consumoAlvoPctPV * 10 : 0;
        return (
          <Card
            key={`${c.pastoId}-${c.suplemento.id}`}
            title={<span>{pasto?.nome} · <span className="font-normal text-stone-600">{c.suplemento.nome}</span></span>}
            action={c.mediaDesvioPct !== null && <Badge tom={tomDesvio(c.mediaDesvioPct)}>média {c.mediaDesvioPct > 0 ? '+' : ''}{num(c.mediaDesvioPct)}% do alvo</Badge>}
          >
            <div className="mb-3 flex flex-wrap gap-x-6 gap-y-1 text-sm text-stone-600">
              <span>Alvo: <strong className="text-stone-900">{num(c.suplemento.consumoAlvoPctPV, 3)}% PV</strong> (~{num(alvoG)} g/cab/dia hoje)</span>
              {c.emAberto && <span>Último: {num(c.emAberto.kgMN)} kg em {fmtData(c.emAberto.data)}</span>}
              {c.previsaoReabastecer && <span>Reabastecer por volta de <strong className={c.previsaoReabastecer <= hoje ? 'text-red-700' : 'text-stone-900'}>{fmtData(c.previsaoReabastecer)}</strong></span>}
            </div>
            {c.periodos.length === 0 ? (
              <p className="text-sm text-stone-500">É preciso pelo menos dois fornecimentos para medir o consumo.</p>
            ) : (
              <Tabela cab={['Período', 'Dias', 'Fornecido', 'g/cab/dia', '% PV', 'Desvio', 'R$/cab/dia']}>
                {[...c.periodos].reverse().slice(0, 12).map((p) => (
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
          </Card>
        );
      })}

      {registrar && <ModalRegistro hoje={hoje} onClose={() => setRegistrar(false)} />}
    </div>
  );
}

/** Lançamento: um produto, vários pastos e várias datas de uma vez; rebanho ajustável por pasto. */
function ModalRegistro({ hoje, onClose }: { hoje: string; onClose: () => void }) {
  const { dados: d, upsert } = useStore();
  const [retiro, setRetiro] = useState('');
  const [busca, setBusca] = useState('');
  const [supId, setSupId] = useState('');
  const [unidade, setUnidade] = useState<'sacos' | 'kg'>('sacos');
  const [qtd, setQtd] = useState(NaN);
  const [datas, setDatas] = useState<string[]>([hoje]);
  const [novaData, setNovaData] = useState(hoje);
  const [sel, setSel] = useState<Record<string, number | undefined>>({}); // pastoId → cabeças informadas (undefined = automático)
  const [erro, setErro] = useState<string | null>(null);
  const sup = d.suplementos.find((s) => s.id === supId);
  const kg = unidade === 'sacos' ? qtd * (sup?.pesoSacoKg ?? 0) : qtd;
  const retiros = [...new Set(d.pastos.map((p) => p.retiro))].sort();
  const pastos = d.pastos.filter((p) => (!retiro || p.retiro === retiro) && p.nome.toLowerCase().includes(busca.trim().toLowerCase()));
  const selecionados = Object.keys(sel);
  const item = sup ? itemDoSuplemento(sup.id, d.itensEstoque) : undefined;
  const totalKg = kg * selecionados.length * datas.length;

  const togglePasto = (id: string) => {
    const n = { ...sel };
    if (id in n) delete n[id];
    else n[id] = undefined;
    setSel(n);
    if (!supId) {
      const ult = d.fornecimentos.filter((f) => f.pastoId === id).sort((a, b) => b.data.localeCompare(a.data))[0];
      if (ult) setSupId(ult.suplementoId); // sugere o produto que já vinha sendo usado
    }
  };

  const salvar = () => {
    const e = validar([
      [selecionados.length > 0, 'Escolha pelo menos um pasto.'],
      [supId !== '', 'Escolha o suplemento.'],
      [qtd > 0, 'Informe a quantidade.'],
      [datas.length > 0, 'Adicione pelo menos uma data.'],
      [datas.every((x) => x <= hoje), 'Há data no futuro.'],
      [Object.values(sel).every((v) => v === undefined || (v > 0 && Number.isInteger(v))), 'Cabeças informadas devem ser números inteiros.'],
    ]);
    if (e) return setErro(e);
    for (const data of datas) {
      for (const pastoId of selecionados) {
        const f: Fornecimento = { id: novoId(), pastoId, suplementoId: supId, data, kgMN: kg, cabecasInformadas: sel[pastoId] };
        upsert('fornecimentos', f);
        if (item) upsert('movEstoque', { id: novoId(), itemId: item.id, data, tipo: 'saida', kg, motivo: 'Fornecimento no cocho', obs: d.pastos.find((p) => p.id === pastoId)?.nome, origem: { tipo: 'fornecimento', id: f.id } });
      }
    }
    onClose();
  };

  return (
    <Modal open largo title="Registrar fornecimento nos cochos" onClose={onClose}
      footer={<><Button variant="secundario" onClick={onClose}>Cancelar</Button><Button onClick={salvar}>Confirmar salga ({selecionados.length * datas.length})</Button></>}>
      <div className="grid gap-4 md:grid-cols-2">
        <section>
          <h4 className="mb-2 text-sm font-semibold text-stone-800">Pastos</h4>
          <div className="mb-2 grid grid-cols-2 gap-2">
            <Select value={retiro} onChange={(e) => setRetiro(e.target.value)}>
              <option value="">Todos os retiros</option>
              {retiros.map((r) => <option key={r}>{r}</option>)}
            </Select>
            <Input placeholder="Buscar pasto…" value={busca} onChange={(e) => setBusca(e.target.value)} />
          </div>
          <div className="max-h-72 space-y-1 overflow-y-auto rounded-xl border border-stone-200 p-2">
            {pastos.length === 0 && <p className="p-2 text-sm text-stone-500">Nenhum pasto encontrado.</p>}
            {pastos.map((p) => {
              const auto = cargaNoPasto(p.id, d, hoje).cabecas;
              const marcado = p.id in sel;
              return (
                <div key={p.id} className="flex items-center gap-2 rounded-lg px-1 py-1 hover:bg-stone-50">
                  <label className="flex flex-1 items-center gap-2 text-sm">
                    <input type="checkbox" checked={marcado} onChange={() => togglePasto(p.id)} />
                    <span>{p.nome} <span className="text-xs text-stone-500">{p.retiro} · {auto} cab.</span></span>
                  </label>
                  {marcado && (
                    <NumInput className="w-24 py-1 text-right" placeholder={`${auto} (auto)`} value={sel[p.id] ?? NaN} onChange={(v) => setSel({ ...sel, [p.id]: Number.isFinite(v) ? v : undefined })} title="Cabeças no pasto (deixe vazio para usar a contagem automática)" />
                  )}
                </div>
              );
            })}
          </div>
          <p className="mt-1 text-xs text-stone-500">O campo ao lado do pasto marcado corrige o número de cabeças (vazio = contagem automática pelos lotes).</p>
        </section>

        <section className="space-y-3">
          <h4 className="text-sm font-semibold text-stone-800">Dados do fornecimento</h4>
          <Field label="Produto / suplemento">
            <Select value={supId} onChange={(e) => setSupId(e.target.value)}>
              <option value="">Selecione o suplemento…</option>
              {d.suplementos.filter((s) => s.ativo || s.id === supId).map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Quantidade por pasto" hint={unidade === 'sacos' && qtd > 0 && sup ? `= ${num(kg)} kg` : undefined}><NumInput value={qtd} onChange={setQtd} /></Field>
            <Field label="Unidade">
              <Select value={unidade} onChange={(e) => setUnidade(e.target.value as 'sacos' | 'kg')}>
                <option value="sacos">Sacos{sup ? ` de ${sup.pesoSacoKg} kg` : ''}</option>
                <option value="kg">Quilos</option>
              </Select>
            </Field>
          </div>
          <div>
            <span className="mb-1 block text-xs font-medium text-stone-600">Datas de lançamento</span>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {datas.map((x) => <Badge key={x}>{fmtData(x)} <button className="ml-1" onClick={() => setDatas(datas.filter((y) => y !== x))} aria-label="Remover data">✕</button></Badge>)}
            </div>
            <div className="flex gap-2">
              <Input type="date" value={novaData} max={hoje} onChange={(e) => setNovaData(e.target.value)} className="w-44" />
              <Button variant="secundario" onClick={() => !datas.includes(novaData) && setDatas([...datas, novaData].sort())}>Adicionar data</Button>
            </div>
          </div>
          {sup && totalKg > 0 && (
            <div className="rounded-xl bg-stone-50 p-3 text-sm text-stone-700">
              Total: <strong>{num(totalKg)} kg</strong> ({brl(totalKg * precoSuplemento(sup, d, hoje), 0)}).{' '}
              {item ? <>Baixa automática no estoque "{item.nome}" (saldo {num(saldoItem(item.id, d.movEstoque))} kg).</> : <>Sem item de estoque ligado a este produto — sem baixa.</>}
            </div>
          )}
        </section>
      </div>
      <Erro msg={erro} />
    </Modal>
  );
}
