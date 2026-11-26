import { useMemo, useState } from 'react';
import { diasEntre, fmtData } from '../domain/datas';
import { situacaoPasto } from '../domain/pastos';
import type { Pasto } from '../domain/types';
import { novoId, useStore } from '../store/store';
import { Button, Card, confirmar, Erro, Field, Input, Modal, num, NumInput, Select, validar, Vazio } from '../ui/kit';
import { diasCapimTxt, statusPasto } from './Painel';

export function Pastos({ hoje }: { hoje: string }) {
  const { dados: d, remover } = useStore();
  const [retiro, setRetiro] = useState('');
  const [modal, setModal] = useState<null | { tipo: 'pasto'; pasto: Pasto | null } | { tipo: 'aval'; pasto: Pasto }>(null);
  const retiros = [...new Set(d.pastos.map((p) => p.retiro))].sort();
  const sits = useMemo(() => d.pastos.filter((p) => !retiro || p.retiro === retiro).map((p) => situacaoPasto(p, d, hoje)), [d, hoje, retiro]);

  return (
    <div className="space-y-5">
      <Card
        title="Pastos"
        action={
          <div className="flex gap-2">
            <Select value={retiro} onChange={(e) => setRetiro(e.target.value)} className="w-40">
              <option value="">Todos os retiros</option>
              {retiros.map((r) => <option key={r}>{r}</option>)}
            </Select>
            <Button onClick={() => setModal({ tipo: 'pasto', pasto: null })}>+ Pasto</Button>
          </div>
        }
      >
        <p className="text-sm text-stone-600">
          Os <strong>dias de capim</strong> partem da última avaliação de massa de forragem e descontam, dia a dia, o consumo dos lotes (considerando a eficiência de pastejo) e somam o crescimento do capim.
          Quando o crescimento cobre o consumo, o pasto fica <em>estável</em>.
        </p>
      </Card>

      {sits.length === 0 && <Vazio>Nenhum pasto cadastrado.</Vazio>}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {sits.map((s) => {
          const lotes = s.carga.loteIds.map((id) => d.lotes.find((l) => l.id === id)?.nome).filter(Boolean);
          return (
            <Card key={s.pasto.id}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-semibold text-stone-900">{s.pasto.nome}</h3>
                  <p className="text-xs text-stone-500">{s.pasto.retiro} · {s.pasto.capim} · {num(s.pasto.areaHa, 1)} ha</p>
                </div>
                {statusPasto(s)}
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
                <Item k="Dias de capim" v={diasCapimTxt(s)} forte />
                <Item k="Massa estimada" v={s.massaAtualKgMSHa === null ? '—' : `${num(s.massaAtualKgMSHa)} kg MS/ha`} />
                <Item k="Lotação atual" v={`${num(s.uaHa, 2)} UA/ha`} />
                <Item k="Lotação de equilíbrio" v={`${num(s.lotacaoEquilibrioUaHa, 2)} UA/ha`} />
                <Item k="Saldo diário" v={s.saldoDiarioKgMSHa === null ? '—' : `${s.saldoDiarioKgMSHa > 0 ? '+' : ''}${num(s.saldoDiarioKgMSHa, 1)} kg/ha`} />
                <Item k="Avaliação" v={s.avaliacao ? `${fmtData(s.avaliacao.data)} (${diasEntre(s.avaliacao.data, hoje)}d)` : '—'} />
              </dl>
              <p className="mt-3 text-xs text-stone-500">{lotes.length ? `Lotes: ${lotes.join(', ')} · ${num(s.carga.cabecas)} cab.` : 'Sem animais'}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button onClick={() => setModal({ tipo: 'aval', pasto: s.pasto })}>Avaliar forragem</Button>
                <Button variant="secundario" onClick={() => setModal({ tipo: 'pasto', pasto: s.pasto })}>Editar</Button>
                <Button variant="fantasma" className="text-red-700" onClick={() => confirmar(`Excluir "${s.pasto.nome}" com avaliações, abastecimentos e ocupações?`).then((ok) => ok && remover('pastos', s.pasto.id))}>Excluir</Button>
              </div>
            </Card>
          );
        })}
      </div>

      {modal?.tipo === 'pasto' && <ModalPasto pasto={modal.pasto} onClose={() => setModal(null)} />}
      {modal?.tipo === 'aval' && <ModalAvaliacao pasto={modal.pasto} hoje={hoje} onClose={() => setModal(null)} />}
    </div>
  );
}

function Item({ k, v, forte }: { k: string; v: string; forte?: boolean }) {
  return (
    <div>
      <dt className="text-xs text-stone-500">{k}</dt>
      <dd className={forte ? 'text-base font-semibold text-stone-900 tabular-nums' : 'text-stone-800 tabular-nums'}>{v}</dd>
    </div>
  );
}

function ModalPasto({ pasto, onClose }: { pasto: Pasto | null; onClose: () => void }) {
  const { upsert } = useStore();
  const [f, setF] = useState<Pasto>(pasto ?? { id: novoId(), nome: '', retiro: '', areaHa: NaN, capim: '', residuoKgMSHa: 1800, taxaAcumuloKgMSHaDia: 40 });
  const [erro, setErro] = useState<string | null>(null);
  const set = <K extends keyof Pasto>(k: K, v: Pasto[K]) => setF((x) => ({ ...x, [k]: v }));
  const salvar = () => {
    const e = validar([
      [f.nome.trim() !== '', 'Informe o nome do pasto.'],
      [f.areaHa > 0, 'Área deve ser maior que zero.'],
      [f.residuoKgMSHa >= 0, 'Resíduo inválido.'],
      [f.taxaAcumuloKgMSHaDia >= 0, 'Taxa de acúmulo inválida (use 0 na seca).'],
    ]);
    if (e) return setErro(e);
    upsert('pastos', { ...f, nome: f.nome.trim(), retiro: f.retiro.trim() || 'Geral' });
    onClose();
  };
  return (
    <Modal open title={pasto ? 'Editar pasto' : 'Novo pasto'} onClose={onClose} footer={<><Button variant="secundario" onClick={onClose}>Cancelar</Button><Button onClick={salvar}>Salvar</Button></>}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Nome"><Input value={f.nome} onChange={(e) => set('nome', e.target.value)} autoFocus /></Field>
        <Field label="Retiro"><Input value={f.retiro} onChange={(e) => set('retiro', e.target.value)} /></Field>
        <Field label="Área (ha)"><NumInput value={f.areaHa} onChange={(v) => set('areaHa', v)} /></Field>
        <Field label="Capim"><Input value={f.capim} onChange={(e) => set('capim', e.target.value)} placeholder="Marandu, Mombaça…" /></Field>
        <Field label="Resíduo mínimo (kg MS/ha)" hint="Brachiaria ~1.500–2.000; Panicum ~2.000–2.500"><NumInput value={f.residuoKgMSHa} onChange={(v) => set('residuoKgMSHa', v)} /></Field>
        <Field label="Acúmulo (kg MS/ha/dia)" hint="Águas 40–80; transição 15–30; seca 0–10"><NumInput value={f.taxaAcumuloKgMSHaDia} onChange={(v) => set('taxaAcumuloKgMSHaDia', v)} /></Field>
      </div>
      <Erro msg={erro} />
    </Modal>
  );
}

function ModalAvaliacao({ pasto, hoje, onClose }: { pasto: Pasto; hoje: string; onClose: () => void }) {
  const { upsert } = useStore();
  const [data, setData] = useState(hoje);
  const [massa, setMassa] = useState(NaN);
  const [altura, setAltura] = useState(NaN);
  const [erro, setErro] = useState<string | null>(null);
  const salvar = () => {
    const e = validar([[massa > 0 && massa < 20000, 'Massa de forragem fora da faixa esperada (kg MS/ha).']]);
    if (e) return setErro(e);
    upsert('avaliacoes', { id: novoId(), pastoId: pasto.id, data, massaKgMSHa: massa, alturaCm: Number.isFinite(altura) ? altura : undefined });
    onClose();
  };
  return (
    <Modal open title={`Avaliação — ${pasto.nome}`} onClose={onClose} footer={<><Button variant="secundario" onClick={onClose}>Cancelar</Button><Button onClick={salvar}>Salvar</Button></>}>
      <Field label="Data"><Input type="date" value={data} onChange={(e) => setData(e.target.value)} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Massa de forragem (kg MS/ha)" hint="Quadrado de 1 m², secagem e extrapolação"><NumInput value={massa} onChange={setMassa} autoFocus /></Field>
        <Field label="Altura média (cm)" hint="opcional"><NumInput value={altura} onChange={setAltura} /></Field>
      </div>
      <Erro msg={erro} />
    </Modal>
  );
}
