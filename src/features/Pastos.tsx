import { useMemo, useState } from 'react';
import { diasEntre, fmtData } from '../domain/datas';
import { moverLote } from '../domain/operacoes';
import { capimPrincipal, descricaoCapins, NOME_AGUA, situacaoPasto, type SituacaoPasto } from '../domain/pastos';
import type { Capim, Pasto, Piquete, TipoAgua } from '../domain/types';
import { cabecasNaData, ocupacaoNaData } from '../domain/zootecnia';
import { aplicarAlteracoes } from '../store/acoes';
import { novoId, useStore } from '../store/store';
import { Button, Card, confirmar, cx, Erro, Field, Input, Modal, num, NumInput, Select, Stat, Tabela, Td, validar, Vazio } from '../ui/kit';
import { diasCapimTxt, statusPasto } from './Painel';

export function Pastos({ hoje }: { hoje: string }) {
  const { dados: d } = useStore();
  const [busca, setBusca] = useState('');
  const [retiro, setRetiro] = useState('');
  const [especie, setEspecie] = useState('');
  const [uaMin, setUaMin] = useState(NaN);
  const [uaMax, setUaMax] = useState(NaN);
  const [ficha, setFicha] = useState<string | null>(null);
  const [modal, setModal] = useState<null | { tipo: 'pasto'; pasto: Pasto | null } | { tipo: 'aval'; pasto: Pasto }>(null);
  const retiros = [...new Set(d.pastos.map((p) => p.retiro))].sort();
  const especies = [...new Set(d.pastos.flatMap((p) => p.capins.map((c) => c.nome)))].sort();

  const todas = useMemo(() => d.pastos.map((p) => situacaoPasto(p, d, hoje)), [d, hoje]);
  const sits = todas.filter(
    (s) =>
      (!busca || `${s.pasto.nome} ${s.pasto.fazenda}`.toLowerCase().includes(busca.trim().toLowerCase())) &&
      (!retiro || s.pasto.retiro === retiro) &&
      (!especie || s.pasto.capins.some((c) => c.nome === especie)) &&
      (!Number.isFinite(uaMin) || s.uaHa >= uaMin) &&
      (!Number.isFinite(uaMax) || s.uaHa <= uaMax),
  );
  const area = sits.reduce((s, x) => s + x.pasto.areaHa, 0);
  const cab = sits.reduce((s, x) => s + x.carga.cabecas, 0);
  const sel = todas.find((s) => s.pasto.id === ficha);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Pastos" value={`${sits.length}${sits.length !== todas.length ? ` de ${todas.length}` : ''}`} hint="filtrados" />
        <Stat label="Área mapeada" value={`${num(area, 1)} ha`} />
        <Stat label="Tamanho médio" value={`${num(sits.length ? area / sits.length : 0, 1)} ha`} />
        <Stat label="Animais em pastejo" value={`${num(cab)} cab.`} />
      </div>

      <Card title="Gestão de pastos" action={<Button onClick={() => setModal({ tipo: 'pasto', pasto: null })}>+ Cadastrar pasto</Button>}>
        <div className="mb-3 grid grid-cols-2 gap-2 md:grid-cols-5">
          <Input placeholder="Buscar pasto…" value={busca} onChange={(e) => setBusca(e.target.value)} />
          <Select value={retiro} onChange={(e) => setRetiro(e.target.value)}>
            <option value="">Todos os retiros</option>
            {retiros.map((r) => <option key={r}>{r}</option>)}
          </Select>
          <Select value={especie} onChange={(e) => setEspecie(e.target.value)}>
            <option value="">Todas as espécies</option>
            {especies.map((r) => <option key={r}>{r}</option>)}
          </Select>
          <NumInput placeholder="UA/ha mín." value={uaMin} onChange={setUaMin} />
          <NumInput placeholder="UA/ha máx." value={uaMax} onChange={setUaMax} />
        </div>
        {sits.length === 0 ? (
          <Vazio>Nenhum pasto cadastrado ou correspondente aos filtros.</Vazio>
        ) : (
          <Tabela cab={['Pasto / fazenda', 'Área · capim', 'Massa estimada', 'Lotação', 'Dias de capim', 'Situação']}>
            {sits.map((s) => (
              <tr key={s.pasto.id} className={cx('cursor-pointer hover:bg-stone-50', ficha === s.pasto.id && 'bg-pasto-50/60')} onClick={() => setFicha(s.pasto.id)}>
                <Td left>
                  <div className="font-medium text-stone-900">{s.pasto.nome}</div>
                  <div className="text-xs text-stone-500">{s.pasto.fazenda} · {s.pasto.retiro}{s.pasto.piquetes.length ? ` · rotacionado (${s.pasto.piquetes.length} piquetes)` : ''}</div>
                </Td>
                <Td>{num(s.pasto.areaHa, 1)} ha<div className="text-xs text-stone-500">{capimPrincipal(s.pasto)}</div></Td>
                <Td>{s.massaAtualKgMSHa === null ? '—' : `${num(s.massaAtualKgMSHa)} kg MS/ha`}</Td>
                <Td>{s.carga.cabecas ? `${num(s.uaHa, 2)} UA/ha` : 'vazio'}<div className="text-xs text-stone-500">{s.carga.cabecas ? `${num(s.carga.cabecas)} cab.` : ''}</div></Td>
                <Td>{diasCapimTxt(s)}</Td>
                <Td>{statusPasto(s)}</Td>
              </tr>
            ))}
          </Tabela>
        )}
        <p className="mt-2 text-xs text-stone-500">
          <strong>Dias de capim</strong>: parte da última avaliação de massa, desconta o consumo dos lotes (com a eficiência de pastejo) e soma o crescimento. Quando o crescimento cobre o consumo, o pasto fica <em>estável</em>.
        </p>
      </Card>

      {sel && <FichaPasto s={sel} hoje={hoje} onEditar={() => setModal({ tipo: 'pasto', pasto: sel.pasto })} onAvaliar={() => setModal({ tipo: 'aval', pasto: sel.pasto })} onExcluido={() => setFicha(null)} />}

      {modal?.tipo === 'pasto' && <ModalPasto pasto={modal.pasto} hoje={hoje} onClose={() => setModal(null)} onSalvo={setFicha} />}
      {modal?.tipo === 'aval' && <ModalAvaliacao pasto={modal.pasto} hoje={hoje} onClose={() => setModal(null)} />}
    </div>
  );
}

function FichaPasto({ s, hoje, onEditar, onAvaliar, onExcluido }: { s: SituacaoPasto; hoje: string; onEditar: () => void; onAvaliar: () => void; onExcluido: () => void }) {
  const { dados: d, remover } = useStore();
  const p = s.pasto;
  const lotes = s.carga.loteIds.map((id) => d.lotes.find((l) => l.id === id)!).filter(Boolean);
  const avaliacoes = d.avaliacoes.filter((a) => a.pastoId === p.id).sort((a, b) => b.data.localeCompare(a.data));
  const sup = p.suplementacaoPrevista;
  const ciclo = p.piquetes.reduce((s, q) => s + q.diasPermanencia, 0);
  return (
    <Card
      title={<span>Ficha técnica — {p.nome}</span>}
      action={
        <div className="flex flex-wrap gap-2">
          <Button onClick={onAvaliar}>Ajustar massa de forragem</Button>
          <Button variant="secundario" onClick={onEditar}>Editar</Button>
          <Button variant="fantasma" className="text-red-700" onClick={() => confirmar(`Excluir "${p.nome}" com avaliações, abastecimentos e ocupações?`).then((ok) => { if (ok) { remover('pastos', p.id); onExcluido(); } })}>Excluir</Button>
        </div>
      }
    >
      <div className="grid gap-3 md:grid-cols-3">
        <Bloco titulo="Identificação">
          <L k="Fazenda" v={p.fazenda} />
          <L k="Retiro" v={p.retiro} />
          <L k="Área total" v={`${num(p.areaHa, 2)} ha`} />
          <L k="Capins" v={descricaoCapins(p)} />
          <L k="Água" v={NOME_AGUA[p.tipoAgua]} />
          <L k="Cocho" v={p.metrosCocho ? `${num(p.metrosCocho)} m` : '—'} />
          <L k="Cocho por cabeça" v={s.carga.cabecas && p.metrosCocho ? `${num((p.metrosCocho * 100) / s.carga.cabecas, 1)} cm/cab` : '—'} />
        </Bloco>
        <Bloco titulo="Forragem e lotação">
          <L k="Massa estimada" v={s.massaAtualKgMSHa === null ? 'sem avaliação' : `${num(s.massaAtualKgMSHa)} kg MS/ha`} />
          <L k="Resíduo mínimo" v={`${num(p.residuoKgMSHa)} kg MS/ha`} />
          <L k="Acúmulo" v={`${num(p.taxaAcumuloKgMSHaDia)} kg MS/ha/dia`} />
          <L k="Lotação atual" v={`${num(s.uaHa, 2)} UA/ha (${num(s.carga.ua, 1)} UA)`} />
          <L k="Lotação de equilíbrio" v={`${num(s.lotacaoEquilibrioUaHa, 2)} UA/ha`} />
          <L k="Dias de capim" v={diasCapimTxt(s)} />
        </Bloco>
        <Bloco titulo="Ocupação e suplementação">
          {lotes.length === 0 ? <L k="Situação" v="Pasto descansando / livre" /> : lotes.map((l) => {
            const oc = ocupacaoNaData(l.id, d.ocupacoes, hoje);
            return <L key={l.id} k={l.nome} v={`${cabecasNaData(l, d.ajustes, hoje)} cab. · ${oc ? diasEntre(oc.inicio, hoje) : 0} dias`} />;
          })}
          {sup && <L k="Suplementação prevista" v={`${num(sup.kgCabDia, 3)} kg/cab/dia · a cada ${sup.intervaloDias} d`} />}
          {sup?.suplementoId && <L k="Produto" v={d.suplementos.find((x) => x.id === sup.suplementoId)?.nome ?? '—'} />}
        </Bloco>
      </div>
      {p.piquetes.length > 0 && (
        <div className="mt-3">
          <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-stone-500">Piquetes (pastejo rotacionado)</h4>
          <div className="flex flex-wrap gap-2 text-sm">
            {p.piquetes.map((q) => <span key={q.nome} className="rounded-lg bg-stone-100 px-2.5 py-1">{q.nome} · {q.diasPermanencia} d</span>)}
            <span className="rounded-lg px-2.5 py-1 text-stone-500">ciclo de {ciclo} dias</span>
          </div>
        </div>
      )}
      <h4 className="mt-4 mb-1 text-xs font-semibold uppercase tracking-wide text-stone-500">Avaliações de forragem</h4>
      {avaliacoes.length === 0 ? <p className="text-sm text-stone-500">Nenhuma avaliação.</p> : (
        <ul className="divide-y divide-stone-100 text-sm">
          {avaliacoes.slice(0, 10).map((a) => (
            <li key={a.id} className="flex justify-between py-1">
              <span>{num(a.massaKgMSHa)} kg MS/ha{a.alturaCm ? ` · ${a.alturaCm} cm` : ''}</span>
              <span className="flex items-center gap-2 text-stone-500">{fmtData(a.data)}<button className="text-xs text-stone-300 hover:text-red-600" onClick={() => confirmar('Excluir esta avaliação?').then((ok) => ok && remover('avaliacoes', a.id))}>✕</button></span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function Bloco({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-stone-50 p-3">
      <h4 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-stone-500">{titulo}</h4>
      <dl className="space-y-1 text-sm">{children}</dl>
    </div>
  );
}
function L({ k, v }: { k: string; v: string }) {
  return <div className="flex justify-between gap-3"><dt className="text-stone-500">{k}</dt><dd className="text-right tabular-nums text-stone-900">{v}</dd></div>;
}

function ModalPasto({ pasto, hoje, onClose, onSalvo }: { pasto: Pasto | null; hoje: string; onClose: () => void; onSalvo: (id: string) => void }) {
  const { dados: d, upsert } = useStore();
  const [f, setF] = useState<Pasto>(
    pasto ?? { id: novoId(), nome: '', fazenda: d.fazenda.nome, retiro: '', areaHa: NaN, capins: [{ nome: '', proporcao: 100 }], tipoAgua: 'bebedouro', metrosCocho: NaN, piquetes: [], residuoKgMSHa: 1800, taxaAcumuloKgMSHaDia: 40 },
  );
  const [massa, setMassa] = useState(NaN);
  const [lotesAlocar, setLotesAlocar] = useState<string[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const set = <K extends keyof Pasto>(k: K, v: Pasto[K]) => setF((x) => ({ ...x, [k]: v }));
  const somaCapins = f.capins.reduce((s, c) => s + (c.proporcao || 0), 0);
  const setCapim = (i: number, patch: Partial<Capim>) => set('capins', f.capins.map((c, k) => (k === i ? { ...c, ...patch } : c)));
  const setPiquete = (i: number, patch: Partial<Piquete>) => set('piquetes', f.piquetes.map((c, k) => (k === i ? { ...c, ...patch } : c)));
  const nPiquetes = (n: number) => {
    const qtd = Math.max(0, Math.min(60, Math.floor(n || 0)));
    set('piquetes', Array.from({ length: qtd }, (_, i) => f.piquetes[i] ?? { nome: `Piquete ${i + 1}`, diasPermanencia: 5 }));
  };
  const ajustar100 = () => {
    if (somaCapins <= 0) return;
    set('capins', f.capins.map((c) => ({ ...c, proporcao: Math.round(((c.proporcao || 0) / somaCapins) * 1000) / 10 })));
  };
  const fazendas = [...new Set([d.fazenda.nome, ...d.pastos.map((p) => p.fazenda)])];
  const retiros = [...new Set(d.pastos.map((p) => p.retiro))];
  const lotesLivres = d.lotes.filter((l) => !l.encerrado && ocupacaoNaData(l.id, d.ocupacoes, hoje)?.pastoId !== f.id);

  const salvar = () => {
    const e = validar([
      [f.nome.trim() !== '', 'Informe o nome do pasto.'],
      [f.retiro.trim() !== '', 'Informe o retiro / setor.'],
      [f.areaHa > 0, 'Área deve ser maior que zero.'],
      [f.capins.length > 0 && f.capins.every((c) => c.nome.trim() && c.proporcao > 0), 'Informe as espécies de capim e a proporção de cada uma.'],
      [Math.abs(somaCapins - 100) < 0.5, `A soma das proporções dos capins deve dar 100% (está em ${num(somaCapins, 1)}%).`],
      [f.residuoKgMSHa >= 0 && f.taxaAcumuloKgMSHaDia >= 0, 'Resíduo e acúmulo não podem ser negativos.'],
      [f.piquetes.every((q) => q.nome.trim() && q.diasPermanencia > 0), 'Dê nome e dias de permanência a todos os piquetes.'],
      [!Number.isFinite(massa) || (massa > 0 && massa < 20000), 'Massa de forragem fora da faixa.'],
    ]);
    if (e) return setErro(e);
    const final: Pasto = { ...f, nome: f.nome.trim(), retiro: f.retiro.trim(), fazenda: f.fazenda.trim() || d.fazenda.nome, metrosCocho: Number.isFinite(f.metrosCocho) ? f.metrosCocho : 0, capins: f.capins.map((c) => ({ ...c, nome: c.nome.trim() })) };
    try {
      const dComPasto = { ...d, pastos: [...d.pastos.filter((p) => p.id !== final.id), final] };
      const alteracoes = lotesAlocar.map((id) => moverLote(dComPasto, d.lotes.find((l) => l.id === id)!, final.id, hoje, novoId));
      upsert('pastos', final);
      if (Number.isFinite(massa)) upsert('avaliacoes', { id: novoId(), pastoId: f.id, data: hoje, massaKgMSHa: massa });
      alteracoes.forEach((a) => aplicarAlteracoes(upsert, a));
    } catch (err) {
      return setErro((err as Error).message);
    }
    onSalvo(final.id);
    onClose();
  };

  return (
    <Modal open largo title={pasto ? `Editar — ${pasto.nome}` : 'Cadastrar novo pasto'} onClose={onClose} footer={<><Button variant="secundario" onClick={onClose}>Cancelar</Button><Button onClick={salvar}>Salvar</Button></>}>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Field label="Fazenda">
          <Input value={f.fazenda} onChange={(e) => set('fazenda', e.target.value)} list="fazendas" />
          <datalist id="fazendas">{fazendas.map((x) => <option key={x} value={x} />)}</datalist>
        </Field>
        <Field label="Retiro / setor">
          <Input value={f.retiro} onChange={(e) => set('retiro', e.target.value)} list="retiros" />
          <datalist id="retiros">{retiros.map((x) => <option key={x} value={x} />)}</datalist>
        </Field>
        <Field label="Nome do pasto"><Input value={f.nome} onChange={(e) => set('nome', e.target.value)} autoFocus /></Field>
        <Field label="Área total (ha)"><NumInput value={f.areaHa} onChange={(v) => set('areaHa', v)} /></Field>
        <Field label="Água">
          <Select value={f.tipoAgua} onChange={(e) => set('tipoAgua', e.target.value as TipoAgua)}>
            {(Object.keys(NOME_AGUA) as TipoAgua[]).map((k) => <option key={k} value={k}>{NOME_AGUA[k]}</option>)}
          </Select>
        </Field>
        <Field label="Metros de cocho"><NumInput value={f.metrosCocho} onChange={(v) => set('metrosCocho', v)} /></Field>
        <Field label="Resíduo mínimo (kg MS/ha)" hint="Brachiaria 1.500–2.000; Panicum 2.000–2.500"><NumInput value={f.residuoKgMSHa} onChange={(v) => set('residuoKgMSHa', v)} /></Field>
        <Field label="Acúmulo (kg MS/ha/dia)" hint="águas 40–80; transição 15–30; seca 0–10"><NumInput value={f.taxaAcumuloKgMSHaDia} onChange={(v) => set('taxaAcumuloKgMSHaDia', v)} /></Field>
      </div>

      <section className="rounded-2xl border border-stone-200 p-3">
        <div className="mb-2 flex items-center justify-between">
          <h4 className="text-sm font-semibold text-stone-800">Espécies de capim</h4>
          <div className="flex gap-2">
            <Button variant="fantasma" onClick={ajustar100}>Ajustar para 100%</Button>
            <Button variant="secundario" onClick={() => set('capins', [...f.capins, { nome: '', proporcao: NaN }])}>+ Capim</Button>
          </div>
        </div>
        {f.capins.map((c, i) => (
          <div key={i} className="mb-2 flex items-center gap-2">
            <Input value={c.nome} onChange={(e) => setCapim(i, { nome: e.target.value })} placeholder="Marandu, Mombaça, Piatã…" list="capins" />
            <NumInput value={c.proporcao} onChange={(v) => setCapim(i, { proporcao: v })} className="w-24 text-right" />
            <span className="text-sm text-stone-500">%</span>
            <button className="text-stone-300 hover:text-red-600" onClick={() => set('capins', f.capins.filter((_, k) => k !== i))} aria-label="Remover capim">✕</button>
          </div>
        ))}
        <datalist id="capins">{['Marandu', 'Piatã', 'Xaraés', 'Decumbens', 'Humidícola', 'Mombaça', 'Tanzânia', 'Massai', 'Zuri', 'Quênia', 'Tifton 85', 'Ruziziensis'].map((x) => <option key={x} value={x} />)}</datalist>
        <p className={cx('text-sm', Math.abs(somaCapins - 100) < 0.5 ? 'text-pasto-700' : 'text-red-700')}>Soma das proporções: {num(somaCapins, 1)}%</p>
      </section>

      <section className="rounded-2xl border border-stone-200 p-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-semibold text-stone-800">Pastejo rotacionado</h4>
          <label className="flex items-center gap-2 text-sm text-stone-600">Nº de piquetes <NumInput value={f.piquetes.length} onChange={nPiquetes} step={1} className="w-20" /></label>
        </div>
        {f.piquetes.length === 0 ? <p className="text-sm text-stone-500">Pastejo contínuo (0 piquetes).</p> : (
          <div className="grid gap-2 sm:grid-cols-2">
            {f.piquetes.map((q, i) => (
              <div key={i} className="flex items-center gap-2">
                <Input value={q.nome} onChange={(e) => setPiquete(i, { nome: e.target.value })} />
                <NumInput value={q.diasPermanencia} onChange={(v) => setPiquete(i, { diasPermanencia: v })} className="w-20 text-right" />
                <span className="text-xs text-stone-500">dias</span>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <Field label={pasto ? 'Nova massa de forragem (kg MS/ha)' : 'Massa de forragem estimada (kg MS/ha)'} hint="opcional — registra uma avaliação com a data de hoje">
          <NumInput value={massa} onChange={setMassa} />
        </Field>
        <Field label="Alocar lotes neste pasto (entram hoje)">
          <div className="max-h-32 space-y-1 overflow-y-auto rounded-xl border border-stone-200 p-2 text-sm">
            {lotesLivres.length === 0 ? <span className="text-stone-500">Sem lotes para vincular.</span> : lotesLivres.map((l) => (
              <label key={l.id} className="flex items-center gap-2">
                <input type="checkbox" checked={lotesAlocar.includes(l.id)} onChange={(e) => setLotesAlocar(e.target.checked ? [...lotesAlocar, l.id] : lotesAlocar.filter((x) => x !== l.id))} />
                {l.nome} <span className="text-xs text-stone-500">{d.pastos.find((p) => p.id === ocupacaoNaData(l.id, d.ocupacoes, hoje)?.pastoId)?.nome ?? 'sem pasto'}</span>
              </label>
            ))}
          </div>
        </Field>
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
    <Modal open title={`Massa de forragem — ${pasto.nome}`} onClose={onClose} footer={<><Button variant="secundario" onClick={onClose}>Cancelar</Button><Button onClick={salvar}>Confirmar e salvar</Button></>}>
      <Field label="Data"><Input type="date" value={data} onChange={(e) => setData(e.target.value)} /></Field>
      <div className="flex flex-wrap gap-2">
        {([['Baixa', 1500], ['Média', 2500], ['Alta', 4000]] as const).map(([n, v]) => (
          <Button key={n} variant={massa === v ? 'primario' : 'secundario'} onClick={() => setMassa(v)}>{n} ({num(v)})</Button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Massa de forragem (kg MS/ha)" hint="ou meça: quadrado de 1 m², secagem e extrapolação"><NumInput value={massa} onChange={setMassa} autoFocus /></Field>
        <Field label="Altura média (cm)" hint="opcional"><NumInput value={altura} onChange={setAltura} /></Field>
      </div>
      <Erro msg={erro} />
    </Modal>
  );
}
