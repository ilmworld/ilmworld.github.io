import { useMemo, useState } from 'react';
import { fmtData } from '../domain/datas';
import { cargaNoPasto } from '../domain/pastos';
import { todosCochos } from '../domain/suplementacao';
import type { Suplemento } from '../domain/types';
import { novoId, useStore } from '../store/store';
import { Badge, brl, Button, Card, confirmar, Erro, Field, Input, Modal, num, NumInput, Select, Tabela, Td, validar, Vazio, type Tom } from '../ui/kit';

export function Cocho({ hoje }: { hoje: string }) {
  const { dados: d, remover } = useStore();
  const [modalSup, setModalSup] = useState<Suplemento | null | 'novo'>(null);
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

      <Card title="Suplementos" action={<Button variant="secundario" onClick={() => setModalSup('novo')}>+ Suplemento</Button>}>
        <Tabela cab={['Produto', 'R$/kg', 'MS %', 'Alvo % PV', 'Saco', '']}>
          {d.suplementos.map((s) => (
            <tr key={s.id}>
              <Td left><div className="font-medium">{s.nome}</div><div className="text-xs text-stone-500">{s.tipo}</div></Td>
              <Td>{brl(s.precoKgMN)}</Td>
              <Td>{num(s.msPct)}</Td>
              <Td>{num(s.consumoAlvoPctPV, 3)}</Td>
              <Td>{num(s.pesoSacoKg)} kg</Td>
              <Td><button className="text-xs font-medium text-pasto-700" onClick={() => setModalSup(s)}>editar</button></Td>
            </tr>
          ))}
        </Tabela>
      </Card>

      {modalSup && <ModalSuplemento sup={modalSup === 'novo' ? null : modalSup} onClose={() => setModalSup(null)} />}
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
    <Card title="Registrar abastecimento de cocho">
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
            {d.suplementos.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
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

function ModalSuplemento({ sup, onClose }: { sup: Suplemento | null; onClose: () => void }) {
  const { dados: d, upsert, remover } = useStore();
  const [f, setF] = useState<Suplemento>(sup ?? { id: novoId(), nome: '', tipo: 'mineral', precoKgMN: NaN, msPct: 95, consumoAlvoPctPV: 0.03, pesoSacoKg: 25 });
  const [erro, setErro] = useState<string | null>(null);
  const set = <K extends keyof Suplemento>(k: K, v: Suplemento[K]) => setF((x) => ({ ...x, [k]: v }));
  const usado = sup ? d.fornecimentos.some((x) => x.suplementoId === sup.id) : false;
  const salvar = () => {
    const e = validar([
      [f.nome.trim() !== '', 'Informe o nome.'],
      [f.precoKgMN > 0, 'Informe o preço por kg.'],
      [f.msPct > 0 && f.msPct <= 100, 'MS deve estar entre 0 e 100%.'],
      [f.consumoAlvoPctPV > 0 && f.consumoAlvoPctPV <= 2, 'Consumo-alvo em % do PV entre 0 e 2 (ex.: mineral 0,03).'],
      [f.pesoSacoKg > 0, 'Informe o peso do saco.'],
    ]);
    if (e) return setErro(e);
    upsert('suplementos', { ...f, nome: f.nome.trim() });
    onClose();
  };
  return (
    <Modal
      open
      title={sup ? 'Editar suplemento' : 'Novo suplemento'}
      onClose={onClose}
      footer={
        <>
          {sup && <Button variant="perigo" className="mr-auto" onClick={() => confirmar(usado ? 'Este suplemento tem abastecimentos registrados, que também serão excluídos. Continuar?' : 'Excluir suplemento?').then((ok) => { if (ok) { remover('suplementos', sup.id); onClose(); } })}>Excluir</Button>}
          <Button variant="secundario" onClick={onClose}>Cancelar</Button>
          <Button onClick={salvar}>Salvar</Button>
        </>
      }
    >
      <Field label="Nome"><Input value={f.nome} onChange={(e) => set('nome', e.target.value)} autoFocus /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Tipo">
          <Select value={f.tipo} onChange={(e) => set('tipo', e.target.value as Suplemento['tipo'])}>
            <option value="mineral">Mineral</option>
            <option value="proteinado">Proteinado</option>
            <option value="proteico-energetico">Proteico-energético</option>
            <option value="racao">Ração</option>
          </Select>
        </Field>
        <Field label="Preço (R$/kg)"><NumInput value={f.precoKgMN} onChange={(v) => set('precoKgMN', v)} /></Field>
        <Field label="Matéria seca (%)"><NumInput value={f.msPct} onChange={(v) => set('msPct', v)} /></Field>
        <Field label="Consumo-alvo (% PV)" hint="mineral 0,02–0,04 · proteinado 0,1 · PE 0,3–0,5"><NumInput value={f.consumoAlvoPctPV} onChange={(v) => set('consumoAlvoPctPV', v)} /></Field>
        <Field label="Peso do saco (kg)"><NumInput value={f.pesoSacoKg} onChange={(v) => set('pesoSacoKg', v)} /></Field>
      </div>
      <Erro msg={erro} />
    </Modal>
  );
}
