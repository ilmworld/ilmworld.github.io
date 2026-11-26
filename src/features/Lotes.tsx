import { useMemo, useState } from 'react';
import { diasEntre, fmtData } from '../domain/datas';
import { entradaDoLote, projetar } from '../domain/economia';
import type { AjusteCabecas, Categoria, Lote } from '../domain/types';
import { cabecasNaData, gmdReal, gmdUltimoPeriodo, ocupacaoNaData, pesoEstimado, ultimaPesagem } from '../domain/zootecnia';
import { novoId, useStore } from '../store/store';
import { GraficoPeso } from '../ui/GraficoPeso';
import { Badge, brl, Button, Card, confirmar, cx, Erro, Field, Input, Modal, num, NumInput, Select, Stat, Tabela, Td, validar, Vazio } from '../ui/kit';

type ModalTipo = null | 'lote' | 'pesagem' | 'mover' | 'ajuste';

export function Lotes({ hoje }: { hoje: string }) {
  const { dados: d, remover } = useStore();
  const ativos = d.lotes.filter((l) => !l.encerrado);
  const [selId, setSelId] = useState<string | null>(ativos[0]?.id ?? null);
  const [modal, setModal] = useState<ModalTipo>(null);
  const [editando, setEditando] = useState<Lote | null>(null);
  const sel = d.lotes.find((l) => l.id === selId) ?? null;

  const linhas = useMemo(
    () =>
      d.lotes.map((l) => {
        const oc = ocupacaoNaData(l.id, d.ocupacoes, hoje);
        return {
          l,
          cab: cabecasNaData(l, d.ajustes, hoje),
          peso: pesoEstimado(l, d.pesagens, hoje),
          gmd: gmdReal(l, d.pesagens),
          pasto: d.pastos.find((p) => p.id === oc?.pastoId)?.nome,
          ult: ultimaPesagem(l.id, d.pesagens),
        };
      }),
    [d, hoje],
  );

  return (
    <div className="space-y-5">
      <Card title="Lotes" action={<Button onClick={() => { setEditando(null); setModal('lote'); }}>+ Novo lote</Button>}>
        {linhas.length === 0 ? (
          <Vazio>Nenhum lote cadastrado.</Vazio>
        ) : (
          <Tabela cab={['Lote', 'Cab.', 'Peso hoje*', 'GMD real', 'Pasto', 'Últ. pesagem']}>
            {linhas.map(({ l, cab, peso, gmd, pasto, ult }) => (
              <tr key={l.id} onClick={() => setSelId(l.id)} className={cx('cursor-pointer hover:bg-stone-50', selId === l.id && 'bg-pasto-50/60')}>
                <Td left>
                  <div className="font-medium text-stone-900">{l.nome}</div>
                  <div className="text-xs text-stone-500 capitalize">{l.categoria}{l.encerrado && ' · encerrado'}</div>
                </Td>
                <Td>{num(cab)}</Td>
                <Td>{num(peso)} kg</Td>
                <Td>
                  {gmd === null ? <span className="text-stone-400">—</span> : (
                    <span className={cx(gmd < l.gmdPrevistoKg * 0.8 ? 'text-red-700' : gmd >= l.gmdPrevistoKg ? 'text-pasto-700' : 'text-amber-700')}>{num(gmd, 3)}</span>
                  )}
                </Td>
                <Td>{pasto ?? <Badge tom="amarelo">sem pasto</Badge>}</Td>
                <Td>{ult ? `${fmtData(ult.data)} (${diasEntre(ult.data, hoje)}d)` : '—'}</Td>
              </tr>
            ))}
          </Tabela>
        )}
        <p className="mt-2 text-xs text-stone-400">* Peso hoje = última pesagem + GMD × dias desde então.</p>
      </Card>

      {sel && (
        <DetalheLote
          lote={sel}
          hoje={hoje}
          onAcao={(m) => setModal(m)}
          onEditar={() => { setEditando(sel); setModal('lote'); }}
          onExcluir={() => {
            confirmar(`Excluir o lote "${sel.nome}" e todo o histórico dele?`).then((ok) => { if (ok) { remover('lotes', sel.id); setSelId(null); } });
          }}
        />
      )}

      {modal === 'lote' && <ModalLote open lote={editando} hoje={hoje} onClose={() => setModal(null)} onSalvo={(id) => setSelId(id)} />}
      {sel && modal === 'pesagem' && <ModalPesagem open lote={sel} hoje={hoje} onClose={() => setModal(null)} />}
      {sel && modal === 'mover' && <ModalMover open lote={sel} hoje={hoje} onClose={() => setModal(null)} />}
      {sel && modal === 'ajuste' && <ModalAjuste open lote={sel} hoje={hoje} onClose={() => setModal(null)} />}
    </div>
  );
}

function DetalheLote({ lote, hoje, onAcao, onEditar, onExcluir }: { lote: Lote; hoje: string; onAcao: (m: ModalTipo) => void; onEditar: () => void; onExcluir: () => void }) {
  const { dados: d, remover } = useStore();
  const gR = gmdReal(lote, d.pesagens);
  const gU = gmdUltimoPeriodo(lote, d.pesagens);
  const proj = useMemo(() => projetar(entradaDoLote(lote, d, hoje)), [lote, d, hoje]);
  const cab = cabecasNaData(lote, d.ajustes, hoje);
  const historico = [
    ...d.pesagens.filter((p) => p.loteId === lote.id).map((p) => ({ id: p.id, col: 'pesagens' as const, data: p.data, txt: `Pesagem: ${num(p.pesoMedioKg, 1)} kg (${p.cabecasPesadas} cab.)` })),
    ...d.ajustes.filter((a) => a.loteId === lote.id).map((a) => ({ id: a.id, col: 'ajustes' as const, data: a.data, txt: `${a.delta > 0 ? '+' : ''}${a.delta} cab. — ${a.motivo}${a.obs ? ` (${a.obs})` : ''}` })),
    ...d.ocupacoes.filter((o) => o.loteId === lote.id).map((o) => ({ id: o.id, col: 'ocupacoes' as const, data: o.inicio, txt: `Entrou no ${d.pastos.find((p) => p.id === o.pastoId)?.nome ?? '?'}${o.fim ? ` (saiu ${fmtData(o.fim)})` : ''}` })),
  ].sort((a, b) => b.data.localeCompare(a.data));

  return (
    <Card
      title={lote.nome}
      action={
        <div className="flex flex-wrap justify-end gap-2">
          <Button onClick={() => onAcao('pesagem')}>Pesagem</Button>
          <Button variant="secundario" onClick={() => onAcao('mover')}>Mover</Button>
          <Button variant="secundario" onClick={() => onAcao('ajuste')}>Morte/venda</Button>
          <Button variant="fantasma" onClick={onEditar}>Editar</Button>
          <Button variant="fantasma" className="text-red-700" onClick={onExcluir}>Excluir</Button>
        </div>
      }
    >
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Cabeças" value={num(cab)} hint={`entrou com ${lote.cabecasEntrada}`} />
        <Stat label="GMD real (regressão)" value={gR === null ? '—' : `${num(gR, 3)} kg`} hint={`previsto ${num(lote.gmdPrevistoKg, 3)} · último período ${gU === null ? '—' : num(gU, 3)}`} tone={gR === null ? undefined : gR >= lote.gmdPrevistoKg ? 'bom' : gR < lote.gmdPrevistoKg * 0.8 ? 'ruim' : 'alerta'} />
        <Stat label="Chega ao alvo em" value={Number.isFinite(proj.diasRestantes) ? `${num(proj.diasRestantes)} dias` : '—'} hint={`${lote.pesoAlvoKg} kg`} />
        <Stat label="Custo da @ produzida" value={brl(proj.custoArrobaProduzida, 0)} hint={`margem proj. ${brl(proj.margemCab, 0)}/cab`} tone={proj.margemCab > 0 ? 'bom' : 'ruim'} />
      </div>
      <div className="mt-4 rounded-xl border border-stone-100 p-2">
        <GraficoPeso lote={lote} pesagens={d.pesagens} hoje={hoje} />
      </div>
      <h3 className="mt-4 mb-2 text-sm font-semibold text-stone-800">Histórico</h3>
      <ul className="divide-y divide-stone-100 text-sm">
        <li className="flex justify-between py-1.5"><span className="text-stone-700">Entrada: {lote.cabecasEntrada} cab. com {num(lote.pesoEntradaKg)} kg</span><span className="text-stone-500">{fmtData(lote.dataEntrada)}</span></li>
        {historico.map((h) => (
          <li key={h.id} className="group flex items-center justify-between gap-2 py-1.5">
            <span className="text-stone-700">{h.txt}</span>
            <span className="flex items-center gap-2 text-stone-500">
              {fmtData(h.data)}
              <button aria-label="Excluir registro" className="text-xs text-stone-300 hover:text-red-600" onClick={() => confirmar('Excluir este registro?').then((ok) => ok && remover(h.col, h.id))}>✕</button>
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function ModalLote({ open, lote, hoje, onClose, onSalvo }: { open: boolean; lote: Lote | null; hoje: string; onClose: () => void; onSalvo: (id: string) => void }) {
  const { dados: d, upsert } = useStore();
  const novo = (): Lote => ({ id: novoId(), nome: '', categoria: 'garrote', dataEntrada: hoje, cabecasEntrada: NaN, pesoEntradaKg: NaN, custoAquisicaoCab: NaN, gmdPrevistoKg: 0.5, pesoAlvoKg: 480 });
  const [f, setF] = useState<Lote>(lote ?? novo());
  const [pastoId, setPastoId] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const set = <K extends keyof Lote>(k: K, v: Lote[K]) => setF((x) => ({ ...x, [k]: v }));

  const salvar = () => {
    const e = validar([
      [f.nome.trim() !== '', 'Informe o nome do lote.'],
      [f.cabecasEntrada > 0, 'Número de cabeças deve ser maior que zero.'],
      [f.pesoEntradaKg > 0, 'Informe o peso médio de entrada.'],
      [f.custoAquisicaoCab >= 0, 'Informe o custo de aquisição (0 se for cria própria).'],
      [f.gmdPrevistoKg > 0 && f.gmdPrevistoKg < 2.5, 'GMD previsto fora da faixa (0–2,5 kg).'],
      [f.pesoAlvoKg > f.pesoEntradaKg, 'Peso-alvo deve ser maior que o de entrada.'],
    ]);
    if (e) return setErro(e);
    upsert('lotes', { ...f, nome: f.nome.trim() });
    if (!lote && pastoId) upsert('ocupacoes', { id: novoId(), loteId: f.id, pastoId, inicio: f.dataEntrada });
    onSalvo(f.id);
    onClose();
  };

  return (
    <Modal open={open} title={lote ? 'Editar lote' : 'Novo lote'} onClose={onClose} footer={<><Button variant="secundario" onClick={onClose}>Cancelar</Button><Button onClick={salvar}>Salvar</Button></>}>
      <Field label="Nome"><Input value={f.nome} onChange={(e) => set('nome', e.target.value)} placeholder="Ex.: Garrotes Nelore 03" autoFocus /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Categoria">
          <Select value={f.categoria} onChange={(e) => set('categoria', e.target.value as Categoria)}>
            {['bezerro', 'garrote', 'boi', 'novilha', 'vaca'].map((c) => <option key={c} value={c}>{c}</option>)}
          </Select>
        </Field>
        <Field label="Data de entrada"><Input type="date" value={f.dataEntrada} onChange={(e) => set('dataEntrada', e.target.value)} /></Field>
        <Field label="Cabeças"><NumInput value={f.cabecasEntrada} onChange={(v) => set('cabecasEntrada', v)} /></Field>
        <Field label="Peso médio entrada (kg)"><NumInput value={f.pesoEntradaKg} onChange={(v) => set('pesoEntradaKg', v)} /></Field>
        <Field label="Custo aquisição (R$/cab)"><NumInput value={f.custoAquisicaoCab} onChange={(v) => set('custoAquisicaoCab', v)} /></Field>
        <Field label="GMD previsto (kg/dia)"><NumInput value={f.gmdPrevistoKg} onChange={(v) => set('gmdPrevistoKg', v)} /></Field>
        <Field label="Peso-alvo (kg)"><NumInput value={f.pesoAlvoKg} onChange={(v) => set('pesoAlvoKg', v)} /></Field>
        {!lote && (
          <Field label="Pasto inicial">
            <Select value={pastoId} onChange={(e) => setPastoId(e.target.value)}>
              <option value="">— definir depois —</option>
              {d.pastos.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
            </Select>
          </Field>
        )}
      </div>
      {lote && (
        <label className="flex items-center gap-2 text-sm text-stone-700">
          <input type="checkbox" checked={!!f.encerrado} onChange={(e) => set('encerrado', e.target.checked)} /> Lote encerrado (vendido/abatido)
        </label>
      )}
      <Erro msg={erro} />
    </Modal>
  );
}

function ModalPesagem({ open, lote, hoje, onClose }: { open: boolean; lote: Lote; hoje: string; onClose: () => void }) {
  const { dados: d, upsert } = useStore();
  const [data, setData] = useState(hoje);
  const [peso, setPeso] = useState(NaN);
  const [cab, setCab] = useState(NaN);
  const [erro, setErro] = useState<string | null>(null);
  const previsto = pesoEstimado(lote, d.pesagens, data);
  const salvar = () => {
    const e = validar([
      [data >= lote.dataEntrada, 'A pesagem não pode ser antes da entrada do lote.'],
      [peso > 0, 'Informe o peso médio.'],
      [cab > 0, 'Informe quantos animais foram pesados.'],
    ]);
    if (e) return setErro(e);
    upsert('pesagens', { id: novoId(), loteId: lote.id, data, pesoMedioKg: peso, cabecasPesadas: cab });
    onClose();
  };
  const desvio = peso > 0 ? peso - previsto : null;
  return (
    <Modal open={open} title={`Pesagem — ${lote.nome}`} onClose={onClose} footer={<><Button variant="secundario" onClick={onClose}>Cancelar</Button><Button onClick={salvar}>Registrar</Button></>}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Data"><Input type="date" value={data} onChange={(e) => setData(e.target.value)} /></Field>
        <Field label="Animais pesados" hint={`lote tem ${cabecasNaData(lote, d.ajustes, data)}`}><NumInput value={cab} onChange={setCab} /></Field>
      </div>
      <Field label="Peso médio (kg)" hint={`projeção para a data: ${num(previsto, 1)} kg`}><NumInput value={peso} onChange={setPeso} autoFocus /></Field>
      {desvio !== null && Math.abs(desvio) > 15 && (
        <div className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">
          {num(Math.abs(desvio), 1)} kg {desvio > 0 ? 'acima' : 'abaixo'} da projeção. Confira se o valor está certo (jejum, balança, animais pesados).
        </div>
      )}
      <Erro msg={erro} />
    </Modal>
  );
}

function ModalMover({ open, lote, hoje, onClose }: { open: boolean; lote: Lote; hoje: string; onClose: () => void }) {
  const { dados: d, upsert } = useStore();
  const atual = ocupacaoNaData(lote.id, d.ocupacoes, hoje);
  const [destino, setDestino] = useState('');
  const [data, setData] = useState(hoje);
  const [erro, setErro] = useState<string | null>(null);
  const salvar = () => {
    const e = validar([
      [destino !== '', 'Escolha o pasto de destino.'],
      [destino !== atual?.pastoId, 'O lote já está nesse pasto.'],
      [!atual || data > atual.inicio, 'A data precisa ser depois da entrada no pasto atual.'],
    ]);
    if (e) return setErro(e);
    if (atual) upsert('ocupacoes', { ...atual, fim: data });
    upsert('ocupacoes', { id: novoId(), loteId: lote.id, pastoId: destino, inicio: data });
    onClose();
  };
  return (
    <Modal open={open} title={`Mover — ${lote.nome}`} onClose={onClose} footer={<><Button variant="secundario" onClick={onClose}>Cancelar</Button><Button onClick={salvar}>Mover</Button></>}>
      <p className="text-sm text-stone-600">Hoje em: <strong>{d.pastos.find((p) => p.id === atual?.pastoId)?.nome ?? 'nenhum pasto'}</strong></p>
      <Field label="Destino">
        <Select value={destino} onChange={(e) => setDestino(e.target.value)}>
          <option value="">Selecione…</option>
          {d.pastos.filter((p) => p.id !== atual?.pastoId).map((p) => <option key={p.id} value={p.id}>{p.nome} ({p.retiro})</option>)}
        </Select>
      </Field>
      <Field label="Data da movimentação"><Input type="date" value={data} onChange={(e) => setData(e.target.value)} /></Field>
      <Erro msg={erro} />
    </Modal>
  );
}

function ModalAjuste({ open, lote, hoje, onClose }: { open: boolean; lote: Lote; hoje: string; onClose: () => void }) {
  const { dados: d, upsert } = useStore();
  const [motivo, setMotivo] = useState<AjusteCabecas['motivo']>('morte');
  const [qtd, setQtd] = useState(1);
  const [data, setData] = useState(hoje);
  const [obs, setObs] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const entrada = motivo === 'compra';
  const salvar = () => {
    const cab = cabecasNaData(lote, d.ajustes, data);
    const e = validar([
      [qtd > 0 && Number.isInteger(qtd), 'Quantidade deve ser um número inteiro positivo.'],
      [entrada || qtd <= cab, `O lote tinha só ${cab} cabeças nessa data.`],
      [data >= lote.dataEntrada, 'Data anterior à entrada do lote.'],
    ]);
    if (e) return setErro(e);
    upsert('ajustes', { id: novoId(), loteId: lote.id, data, delta: entrada ? qtd : -qtd, motivo, obs: obs.trim() || undefined });
    onClose();
  };
  return (
    <Modal open={open} title={`Ajustar cabeças — ${lote.nome}`} onClose={onClose} footer={<><Button variant="secundario" onClick={onClose}>Cancelar</Button><Button onClick={salvar}>Registrar</Button></>}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Motivo">
          <Select value={motivo} onChange={(e) => setMotivo(e.target.value as AjusteCabecas['motivo'])}>
            <option value="morte">Morte</option>
            <option value="venda">Venda</option>
            <option value="transferencia">Transferência (saída)</option>
            <option value="compra">Entrada / compra</option>
            <option value="outro">Outro (saída)</option>
          </Select>
        </Field>
        <Field label="Quantidade"><NumInput value={qtd} onChange={setQtd} step={1} /></Field>
        <Field label="Data"><Input type="date" value={data} onChange={(e) => setData(e.target.value)} /></Field>
        <Field label="Observação"><Input value={obs} onChange={(e) => setObs(e.target.value)} placeholder="opcional" /></Field>
      </div>
      <Erro msg={erro} />
    </Modal>
  );
}
