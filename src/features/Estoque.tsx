import { useMemo, useState } from 'react';
import { fmtData } from '../domain/datas';
import { precoMedioItem, saldoItem } from '../domain/estoque';
import type { ItemEstoque, MovEstoque } from '../domain/types';
import { novoId, useStore } from '../store/store';
import { Badge, brl, Button, Card, confirmar, cx, Erro, Field, Input, Modal, num, NumInput, Select, Tabela, Td, validar, Vazio } from '../ui/kit';

const MOTIVOS_SAIDA = ['Ajuste de inventário', 'Perda / descarte (mofo, umidade)', 'Fornecimento direto no cocho', 'Venda de excedente', 'Outro'];

export function Estoque({ hoje }: { hoje: string }) {
  const { dados: d } = useStore();
  const [aba, setAba] = useState<'saldos' | 'lancar' | 'extrato'>('saldos');
  const [novoItem, setNovoItem] = useState<ItemEstoque | null | 'novo'>(null);
  const criticos = d.itensEstoque.filter((i) => saldoItem(i.id, d.movEstoque) < i.minimoKg);

  return (
    <div className="space-y-5">
      <Card title="Controle integrado de estoque" action={<Button variant="secundario" onClick={() => setNovoItem('novo')}>+ Cadastrar item</Button>}>
        <div className="inline-flex rounded-xl bg-stone-100 p-1 text-sm">
          {([['saldos', 'Saldos atuais'], ['lancar', 'Lançar entrada / saída'], ['extrato', 'Extrato']] as const).map(([id, nome]) => (
            <button key={id} onClick={() => setAba(id)} className={cx('rounded-lg px-3 py-1.5 font-medium', aba === id ? 'bg-white text-pasto-800 shadow-sm' : 'text-stone-600')}>{nome}</button>
          ))}
        </div>
        {criticos.length > 0 && <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">Estoque crítico: {criticos.map((i) => i.nome).join(', ')}.</p>}
      </Card>
      {aba === 'saldos' && <Saldos onEditar={setNovoItem} />}
      {aba === 'lancar' && <Lancamentos hoje={hoje} />}
      {aba === 'extrato' && <Extrato />}
      {novoItem && <ModalItem item={novoItem === 'novo' ? null : novoItem} onClose={() => setNovoItem(null)} />}
    </div>
  );
}

function Saldos({ onEditar }: { onEditar: (i: ItemEstoque) => void }) {
  const { dados: d } = useStore();
  const [tipo, setTipo] = useState<'' | ItemEstoque['tipo']>('');
  const itens = d.itensEstoque.filter((i) => !tipo || i.tipo === tipo).sort((a, b) => a.nome.localeCompare(b.nome));
  return (
    <Card title="Saldos atuais" action={
      <Select value={tipo} onChange={(e) => setTipo(e.target.value as typeof tipo)} className="w-48">
        <option value="">Todos os itens</option>
        <option value="insumo">Insumos (matéria-prima)</option>
        <option value="comercial">Comerciais (ensacados / misturas)</option>
      </Select>
    }>
      {itens.length === 0 ? <Vazio>Nenhum item no catálogo. Cadastre os insumos e produtos que você estoca.</Vazio> : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {itens.map((i) => {
            const saldo = saldoItem(i.id, d.movEstoque);
            const pm = precoMedioItem(i.id, d.movEstoque);
            const critico = saldo < i.minimoKg;
            const pct = i.minimoKg > 0 ? Math.min(100, (saldo / (i.minimoKg * 3)) * 100) : 100;
            const vinculo = i.alimentoId ? d.alimentos.find((a) => a.id === i.alimentoId)?.nome : i.suplementoId ? d.suplementos.find((s) => s.id === i.suplementoId)?.nome : undefined;
            return (
              <button key={i.id} onClick={() => onEditar(i)} className={cx('rounded-2xl border p-3 text-left transition hover:shadow-sm', critico ? 'border-red-200 bg-red-50/40' : 'border-stone-200 bg-white')}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-stone-900">{i.nome}</div>
                    <div className="text-xs text-stone-500">{i.tipo === 'insumo' ? 'Insumo' : 'Comercial'}{vinculo ? ` · ligado a ${vinculo}` : ''}</div>
                  </div>
                  <Badge tom={critico ? 'vermelho' : 'verde'}>{critico ? 'Crítico' : 'Seguro'}</Badge>
                </div>
                <div className="mt-2 text-2xl font-semibold tabular-nums">{num(saldo)} kg</div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-stone-100"><div className={cx('h-full', critico ? 'bg-red-500' : 'bg-pasto-600')} style={{ width: `${Math.max(2, pct)}%` }} /></div>
                <div className="mt-1 flex justify-between text-xs text-stone-500"><span>mínimo {num(i.minimoKg)} kg</span><span>preço médio {pm === null ? '—' : brl(pm)}</span></div>
              </button>
            );
          })}
        </div>
      )}
    </Card>
  );
}

function Lancamentos({ hoje }: { hoje: string }) {
  const { dados: d, upsert } = useStore();
  const [eItem, setEItem] = useState('');
  const [eKg, setEKg] = useState(NaN);
  const [ePreco, setEPreco] = useState(NaN);
  const [eData, setEData] = useState(hoje);
  const [eObs, setEObs] = useState('');
  const [sItem, setSItem] = useState('');
  const [sKg, setSKg] = useState(NaN);
  const [sData, setSData] = useState(hoje);
  const [sMotivo, setSMotivo] = useState(MOTIVOS_SAIDA[0]!);
  const [sObs, setSObs] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const itens = [...d.itensEstoque].sort((a, b) => a.nome.localeCompare(b.nome));

  const entrada = () => {
    const e = validar([[eItem !== '', 'Escolha o produto recebido.'], [eKg > 0, 'Informe a quantidade.'], [ePreco >= 0, 'Informe o preço por kg (0 se doação/transferência).']]);
    if (e) return setErro(e);
    upsert('movEstoque', { id: novoId(), itemId: eItem, data: eData, tipo: 'entrada', kg: eKg, precoKg: ePreco, motivo: 'Compra', obs: eObs.trim() || undefined });
    setOk(`Entrada de ${num(eKg)} kg registrada.`); setErro(null); setEKg(NaN); setEPreco(NaN); setEObs('');
  };
  const saida = () => {
    const saldo = sItem ? saldoItem(sItem, d.movEstoque) : 0;
    const e = validar([[sItem !== '', 'Escolha o item.'], [sKg > 0, 'Informe a quantidade.'], [sKg <= saldo + 1e-6, `Saldo insuficiente (${num(saldo)} kg).`]]);
    if (e) return setErro(e);
    upsert('movEstoque', { id: novoId(), itemId: sItem, data: sData, tipo: 'saida', kg: sKg, motivo: sMotivo, obs: sObs.trim() || undefined });
    setOk(`Saída de ${num(sKg)} kg registrada.`); setErro(null); setSKg(NaN); setSObs('');
  };

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card title="Entrada de carga (compra)">
        <div className="space-y-3">
          <Field label="Produto recebido"><Select value={eItem} onChange={(e) => setEItem(e.target.value)}><option value="">Selecione…</option>{itens.map((i) => <option key={i.id} value={i.id}>{i.nome}</option>)}</Select></Field>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Quantidade (kg)"><NumInput value={eKg} onChange={setEKg} /></Field>
            <Field label="Preço (R$/kg)"><NumInput value={ePreco} onChange={setEPreco} /></Field>
            <Field label="Data"><Input type="date" value={eData} onChange={(e) => setEData(e.target.value)} /></Field>
          </div>
          <Field label="Observações"><Input value={eObs} onChange={(e) => setEObs(e.target.value)} placeholder="fornecedor, nota fiscal…" /></Field>
          {eKg > 0 && ePreco > 0 && <p className="text-sm text-stone-600">Total: <strong>{brl(eKg * ePreco)}</strong></p>}
          <Button onClick={entrada}>Confirmar entrada</Button>
        </div>
      </Card>
      <Card title="Saída / retirada manual">
        <div className="space-y-3">
          <Field label="Item retirado" hint={sItem ? `saldo: ${num(saldoItem(sItem, d.movEstoque))} kg` : undefined}><Select value={sItem} onChange={(e) => setSItem(e.target.value)}><option value="">Selecione…</option>{itens.map((i) => <option key={i.id} value={i.id}>{i.nome}</option>)}</Select></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Quantidade (kg)"><NumInput value={sKg} onChange={setSKg} /></Field>
            <Field label="Data"><Input type="date" value={sData} onChange={(e) => setSData(e.target.value)} /></Field>
          </div>
          <Field label="Motivo"><Select value={sMotivo} onChange={(e) => setSMotivo(e.target.value)}>{MOTIVOS_SAIDA.map((m) => <option key={m}>{m}</option>)}</Select></Field>
          <Field label="Observações / destinatário"><Input value={sObs} onChange={(e) => setSObs(e.target.value)} /></Field>
          <Button onClick={saida}>Confirmar saída</Button>
          <p className="text-xs text-stone-500">Fornecimentos lançados na Salga e batidas do Misturador dão baixa automaticamente.</p>
        </div>
      </Card>
      <div className="lg:col-span-2">{ok && <p className="text-sm text-pasto-700">✓ {ok}</p>}<Erro msg={erro} /></div>
    </div>
  );
}

function Extrato() {
  const { dados: d, remover } = useStore();
  const [item, setItem] = useState('');
  const movs = useMemo(() => d.movEstoque.filter((m) => !item || m.itemId === item).sort((a, b) => b.data.localeCompare(a.data) || b.id.localeCompare(a.id)), [d.movEstoque, item]);
  const excluir = async (m: MovEstoque) => {
    if (m.origem) return confirmar(`Este movimento foi gerado por ${m.origem.tipo === 'fornecimento' ? 'um fornecimento da Salga' : 'uma batida do Misturador'}. Exclua o registro de origem para desfazê-lo.`);
    if (await confirmar('Excluir este movimento de estoque?')) remover('movEstoque', m.id);
  };
  return (
    <Card title="Extrato de movimentações" action={
      <Select value={item} onChange={(e) => setItem(e.target.value)} className="w-52">
        <option value="">Todos os itens</option>
        {d.itensEstoque.map((i) => <option key={i.id} value={i.id}>{i.nome}</option>)}
      </Select>
    }>
      {movs.length === 0 ? <Vazio>Nenhuma movimentação no estoque.</Vazio> : (
        <Tabela cab={['Data', 'Item', 'Fluxo', 'Quantidade', 'Preço/kg', 'Motivo', 'Observações', '']}>
          {movs.slice(0, 300).map((m) => (
            <tr key={m.id}>
              <Td left>{fmtData(m.data)}</Td>
              <Td>{d.itensEstoque.find((i) => i.id === m.itemId)?.nome}</Td>
              <Td><Badge tom={m.tipo === 'entrada' ? 'verde' : 'amarelo'}>{m.tipo === 'entrada' ? 'Entrada' : 'Saída'}</Badge></Td>
              <Td>{m.tipo === 'entrada' ? '+' : '−'}{num(m.kg)} kg</Td>
              <Td>{m.precoKg ? brl(m.precoKg) : '—'}</Td>
              <Td>{m.motivo}{m.origem && <div className="text-xs text-stone-400">automático</div>}</Td>
              <Td>{m.obs ?? ''}</Td>
              <Td><button className="text-xs text-stone-300 hover:text-red-600" onClick={() => excluir(m)}>excluir</button></Td>
            </tr>
          ))}
        </Tabela>
      )}
    </Card>
  );
}

function ModalItem({ item, onClose }: { item: ItemEstoque | null; onClose: () => void }) {
  const { dados: d, upsert, remover } = useStore();
  const [f, setF] = useState<ItemEstoque>(item ?? { id: novoId(), nome: '', tipo: 'insumo', minimoKg: NaN });
  const [erro, setErro] = useState<string | null>(null);
  const set = <K extends keyof ItemEstoque>(k: K, v: ItemEstoque[K]) => setF((x) => ({ ...x, [k]: v }));
  const salvar = () => {
    const e = validar([
      [f.nome.trim() !== '', 'Informe o nome.'],
      [f.minimoKg >= 0, 'Informe o limite mínimo de alerta (kg).'],
      [!f.alimentoId || !d.itensEstoque.some((i) => i.id !== f.id && i.alimentoId === f.alimentoId), 'Já existe um item ligado a esse alimento.'],
      [!f.suplementoId || !d.itensEstoque.some((i) => i.id !== f.id && i.suplementoId === f.suplementoId), 'Já existe um item ligado a esse produto.'],
    ]);
    if (e) return setErro(e);
    upsert('itensEstoque', { ...f, nome: f.nome.trim(), alimentoId: f.tipo === 'insumo' ? f.alimentoId || undefined : undefined, suplementoId: f.tipo === 'comercial' ? f.suplementoId || undefined : undefined });
    onClose();
  };
  const escolherAlimento = (id: string) => setF((x) => ({ ...x, alimentoId: id, nome: x.nome || d.alimentos.find((a) => a.id === id)?.nome || '' }));
  const escolherSup = (id: string) => setF((x) => ({ ...x, suplementoId: id, nome: x.nome || d.suplementos.find((s) => s.id === id)?.nome || '' }));
  return (
    <Modal open title={item ? `Item — ${item.nome}` : 'Cadastrar item no catálogo'} onClose={onClose}
      footer={<>{item && <Button variant="perigo" className="mr-auto" onClick={() => confirmar(`Excluir "${item.nome}" e todo o extrato dele?`).then((ok) => { if (ok) { remover('itensEstoque', item.id); onClose(); } })}>Excluir</Button>}<Button variant="secundario" onClick={onClose}>Cancelar</Button><Button onClick={salvar}>Salvar</Button></>}>
      <Field label="Tipo">
        <Select value={f.tipo} onChange={(e) => set('tipo', e.target.value as ItemEstoque['tipo'])}>
          <option value="insumo">Insumo (matéria-prima)</option>
          <option value="comercial">Comercial (ensacado / mistura pronta)</option>
        </Select>
      </Field>
      {f.tipo === 'insumo' ? (
        <Field label="Ligado ao alimento" hint="o misturador dá baixa neste item">
          <Select value={f.alimentoId ?? ''} onChange={(e) => escolherAlimento(e.target.value)}>
            <option value="">— nenhum —</option>
            {d.alimentos.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
          </Select>
        </Field>
      ) : (
        <Field label="Ligado à estratégia / produto" hint="a salga dá baixa neste item">
          <Select value={f.suplementoId ?? ''} onChange={(e) => escolherSup(e.target.value)}>
            <option value="">— nenhum —</option>
            {d.suplementos.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
          </Select>
        </Field>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Nome"><Input value={f.nome} onChange={(e) => set('nome', e.target.value)} /></Field>
        <Field label="Limite mínimo de alerta (kg)"><NumInput value={f.minimoKg} onChange={(v) => set('minimoKg', v)} /></Field>
      </div>
      <Erro msg={erro} />
    </Modal>
  );
}
