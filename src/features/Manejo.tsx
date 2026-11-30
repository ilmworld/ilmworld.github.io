import { useMemo, useRef, useState } from 'react';
import { alocacaoNaData, animaisDoLote } from '../domain/animais';
import { diasEntre, fmtData } from '../domain/datas';
import { apartar, unificar } from '../domain/operacoes';
import { situacaoPasto } from '../domain/pastos';
import type { Animal, Lote } from '../domain/types';
import { cabecasNaData, estrategiaVigente, ocupacaoNaData, pesoEstimado } from '../domain/zootecnia';
import { aplicarAlteracoes, logLote } from '../store/acoes';
import { novoId, useStore } from '../store/store';
import { Badge, Button, Card, confirmar, cx, Erro, Field, Input, num, NumInput, Select, Stat, Tabela, Td, validar, Vazio } from '../ui/kit';
import { ConsultaBrinco, RACAS } from './Animais';
import { ModalMover } from './Lotes';
import { diasCapimTxt, statusPasto } from './Painel';

export function Manejo({ hoje }: { hoje: string }) {
  const [sub, setSub] = useState<'mov' | 'curral'>('mov');
  return (
    <div className="space-y-5">
      <div className="inline-flex rounded-xl bg-stone-100 p-1 text-sm">
        {([['mov', 'Movimentação de animais'], ['curral', 'Manejo de curral (pesagem individual)']] as const).map(([id, nome]) => (
          <button key={id} onClick={() => setSub(id)} className={cx('rounded-lg px-3 py-1.5 font-medium', sub === id ? 'bg-white text-pasto-800 shadow-sm' : 'text-stone-600')}>{nome}</button>
        ))}
      </div>
      {sub === 'mov' ? <Movimentacao hoje={hoje} /> : <Curral hoje={hoje} />}
    </div>
  );
}

/* ================= Movimentação ================= */

function Movimentacao({ hoje }: { hoje: string }) {
  const { dados: d } = useStore();
  const [retiro, setRetiro] = useState('');
  const [mover, setMover] = useState<Lote | null>(null);
  const retiros = [...new Set(d.pastos.map((p) => p.retiro))].sort();
  const sits = useMemo(() => d.pastos.filter((p) => !retiro || p.retiro === retiro).map((p) => situacaoPasto(p, d, hoje)), [d, hoje, retiro]);
  const ocupados = sits.filter((s) => s.carga.cabecas > 0).length;
  const semPasto = d.lotes.filter((l) => !l.encerrado && !ocupacaoNaData(l.id, d.ocupacoes, hoje));

  return (
    <>
      <div className="grid grid-cols-3 gap-3">
        <Stat label="Pastos ocupados" value={`${ocupados} de ${sits.length}`} />
        <Stat label="Cabeças" value={num(sits.reduce((s, x) => s + x.carga.cabecas, 0))} hint={`${num(sits.reduce((s, x) => s + x.carga.ua, 0), 1)} UA`} />
        <Stat label="Lotes sem pasto" value={semPasto.length} tone={semPasto.length ? 'alerta' : 'bom'} />
      </div>

      <Card title="Central de movimentação" action={
        <Select value={retiro} onChange={(e) => setRetiro(e.target.value)} className="w-48">
          <option value="">Todos os retiros</option>
          {retiros.map((r) => <option key={r}>{r}</option>)}
        </Select>
      }>
        {semPasto.length > 0 && (
          <div className="mb-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
            Lotes sem pasto: {semPasto.map((l) => <button key={l.id} className="ml-2 font-medium underline" onClick={() => setMover(l)}>{l.nome}</button>)}
          </div>
        )}
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {sits.map((s) => {
            const lotes = s.carga.loteIds.map((id) => d.lotes.find((l) => l.id === id)!).filter(Boolean);
            const sup = s.pasto.suplementacaoPrevista;
            return (
              <div key={s.pasto.id} className={cx('rounded-2xl border p-3', s.carga.cabecas ? 'border-stone-200 bg-white' : 'border-dashed border-stone-300 bg-stone-50')}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-stone-900">{s.pasto.nome}</div>
                    <div className="text-xs text-stone-500">{s.pasto.retiro} · {num(s.pasto.areaHa, 1)} ha</div>
                  </div>
                  {s.carga.cabecas ? statusPasto(s) : <Badge>Vazio</Badge>}
                </div>
                <div className="mt-2 grid grid-cols-3 gap-1 text-xs">
                  <div><div className="text-stone-500">Lotação</div><div className="font-medium tabular-nums">{num(s.uaHa, 2)} UA/ha</div></div>
                  <div><div className="text-stone-500">Equilíbrio</div><div className="font-medium tabular-nums">{num(s.lotacaoEquilibrioUaHa, 2)} UA/ha</div></div>
                  <div><div className="text-stone-500">Capim</div><div className="font-medium tabular-nums">{diasCapimTxt(s)}</div></div>
                </div>
                {sup && <div className="mt-2 text-xs text-stone-600">Suplementação prevista: {num(sup.kgCabDia, 3)} kg/cab/dia · a cada {sup.intervaloDias} d</div>}
                <div className="mt-2 space-y-1">
                  {lotes.length === 0 ? <p className="text-xs text-stone-500">Pasto descansando / livre</p> : lotes.map((l) => {
                    const oc = ocupacaoNaData(l.id, d.ocupacoes, hoje);
                    return (
                      <div key={l.id} className="flex items-center justify-between gap-2 rounded-lg bg-stone-50 px-2 py-1 text-sm">
                        <span>{l.nome} <span className="text-xs text-stone-500">{cabecasNaData(l, d.ajustes, hoje)} cab. · {oc ? diasEntre(oc.inicio, hoje) : 0} d</span></span>
                        <button className="shrink-0 whitespace-nowrap text-xs font-medium text-pasto-700" onClick={() => setMover(l)}>mudar</button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      <ConsultaBrinco hoje={hoje} />
      <Operacoes hoje={hoje} />
      {mover && <ModalMover lote={mover} hoje={hoje} onClose={() => setMover(null)} />}
    </>
  );
}

function Operacoes({ hoje }: { hoje: string }) {
  const [op, setOp] = useState<'unificar' | 'apartar'>('unificar');
  return (
    <Card title="Operações de manejo" action={
      <div className="inline-flex rounded-xl bg-stone-100 p-1 text-sm">
        {([['unificar', 'Unificar lotes'], ['apartar', 'Apartar animais']] as const).map(([id, nome]) => (
          <button key={id} onClick={() => setOp(id)} className={cx('rounded-lg px-3 py-1 font-medium', op === id ? 'bg-white text-pasto-800 shadow-sm' : 'text-stone-600')}>{nome}</button>
        ))}
      </div>
    }>
      {op === 'unificar' ? <Unificar hoje={hoje} /> : <Apartar hoje={hoje} />}
    </Card>
  );
}

function SeletorAnimais({ animais, sel, setSel }: { animais: Animal[]; sel: string[]; setSel: (v: string[]) => void }) {
  const [q, setQ] = useState('');
  if (animais.length === 0) return <p className="text-sm text-stone-500">Nenhum animal identificado nesse lote.</p>;
  const vis = animais.filter((a) => a.brinco.includes(q.trim()));
  return (
    <div>
      <div className="mb-1 flex items-center gap-2">
        <Input placeholder="Filtrar brinco…" value={q} onChange={(e) => setQ(e.target.value)} className="w-40 py-1" />
        <button className="text-xs text-pasto-700" onClick={() => setSel([...new Set([...sel, ...vis.map((a) => a.id)])])}>marcar todos</button>
        <button className="text-xs text-stone-500" onClick={() => setSel([])}>limpar</button>
        <span className="text-xs text-stone-500">{sel.length} marcado(s)</span>
      </div>
      <div className="flex max-h-32 flex-wrap gap-1 overflow-y-auto rounded-xl border border-stone-200 p-2">
        {vis.map((a) => (
          <label key={a.id} className={cx('flex cursor-pointer items-center gap-1 rounded-lg px-2 py-0.5 text-xs ring-1', sel.includes(a.id) ? 'bg-pasto-50 ring-pasto-300' : 'ring-stone-200')}>
            <input type="checkbox" className="hidden" checked={sel.includes(a.id)} onChange={(e) => setSel(e.target.checked ? [...sel, a.id] : sel.filter((x) => x !== a.id))} />
            {a.brinco}
          </label>
        ))}
      </div>
    </div>
  );
}

function Unificar({ hoje }: { hoje: string }) {
  const { dados: d, upsert } = useStore();
  const ativos = d.lotes.filter((l) => !l.encerrado);
  const [origemId, setOrigemId] = useState('');
  const [destinoId, setDestinoId] = useState('');
  const [total, setTotal] = useState(true);
  const [qtd, setQtd] = useState(NaN);
  const [data, setData] = useState(hoje);
  const [animais, setAnimais] = useState<string[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const origem = d.lotes.find((l) => l.id === origemId);
  const destino = d.lotes.find((l) => l.id === destinoId);
  const cabOrig = origem ? cabecasNaData(origem, d.ajustes, data) : 0;
  const cabDest = destino ? cabecasNaData(destino, d.ajustes, data) : 0;
  const n = total ? cabOrig : animais.length || qtd;
  const pO = origem ? pesoEstimado(origem, d.pesagens, data) : 0;
  const pD = destino ? pesoEstimado(destino, d.pesagens, data) : 0;
  const media = n > 0 && cabDest + n > 0 ? (cabDest * pD + n * pO) / (cabDest + n) : 0;

  const executar = async () => {
    setOk(null);
    const e = validar([
      [!!origem && !!destino, 'Escolha os lotes de origem e destino.'],
      [origemId !== destinoId, 'Origem e destino devem ser lotes diferentes.'],
      [n > 0 && Number.isInteger(n) && n <= cabOrig, `Quantidade inválida (a origem tem ${cabOrig} cabeças).`],
    ]);
    if (e) return setErro(e);
    if (!(await confirmar(`Unificar ${n} cabeças de "${origem!.nome}" em "${destino!.nome}"? Nova média: ${num(media, 1)} kg.`))) return;
    try {
      const ids = total ? animaisDoLote(origem!.id, d, data).map((a) => a.id) : animais;
      aplicarAlteracoes(upsert, unificar(d, origem!, destino!, n, data, novoId, ids));
      setErro(null);
      setOk(`Unificação concluída: ${n} cab. em "${destino!.nome}".`);
      setOrigemId(''); setAnimais([]); setQtd(NaN);
    } catch (err) { setErro((err as Error).message); }
  };

  return (
    <div className="space-y-3">
      <p className="text-sm text-stone-600">Junta animais de um lote em outro. O peso do lote de destino passa a ser a <strong>média ponderada</strong> dos dois grupos e o GMD real recomeça a ser medido a partir dela.</p>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Field label="Lote de origem (será descontado)">
          <Select value={origemId} onChange={(e) => { setOrigemId(e.target.value); setAnimais([]); }}>
            <option value="">Selecione…</option>
            {ativos.map((l) => <option key={l.id} value={l.id}>{l.nome} ({cabecasNaData(l, d.ajustes, data)} cab.)</option>)}
          </Select>
        </Field>
        <Field label="Lote de destino (recebe)">
          <Select value={destinoId} onChange={(e) => setDestinoId(e.target.value)}>
            <option value="">Selecione…</option>
            {ativos.filter((l) => l.id !== origemId).map((l) => <option key={l.id} value={l.id}>{l.nome} ({cabecasNaData(l, d.ajustes, data)} cab.)</option>)}
          </Select>
        </Field>
        <Field label="Quanto unir">
          <Select value={total ? 't' : 'p'} onChange={(e) => setTotal(e.target.value === 't')}>
            <option value="t">100% do lote de origem</option>
            <option value="p">Parte (quantidade ou brincos)</option>
          </Select>
        </Field>
        <Field label="Data"><Input type="date" value={data} onChange={(e) => setData(e.target.value)} /></Field>
        {!total && <Field label="Quantidade" hint="ou marque os brincos abaixo"><NumInput value={animais.length || qtd} onChange={setQtd} step={1} disabled={animais.length > 0} /></Field>}
      </div>
      {!total && origem && <SeletorAnimais animais={animaisDoLote(origem.id, d, data)} sel={animais} setSel={setAnimais} />}
      {origem && destino && n > 0 && (
        <div className="rounded-xl bg-stone-50 p-3 text-sm">
          {num(cabDest)} cab. × {num(pD, 1)} kg + {num(n)} cab. × {num(pO, 1)} kg → <strong>{num(cabDest + n)} cab. com {num(media, 1)} kg</strong>
          {total && <span className="text-stone-500"> · "{origem.nome}" será encerrado.</span>}
        </div>
      )}
      <div className="flex items-center gap-3"><Button onClick={executar}>Concluir unificação</Button>{ok && <span className="text-sm text-pasto-700">✓ {ok}</span>}</div>
      <Erro msg={erro} />
    </div>
  );
}

function Apartar({ hoje }: { hoje: string }) {
  const { dados: d, upsert } = useStore();
  const ativos = d.lotes.filter((l) => !l.encerrado);
  const [matrizId, setMatrizId] = useState('');
  const [qtd, setQtd] = useState(NaN);
  const [data, setData] = useState(hoje);
  const [animais, setAnimais] = useState<string[]>([]);
  const [nome, setNome] = useState('');
  const [peso, setPeso] = useState(NaN);
  const [idade, setIdade] = useState(NaN);
  const [arroba, setArroba] = useState(NaN);
  const [supId, setSupId] = useState('');
  const [pastoId, setPastoId] = useState('');
  const [origemTxt, setOrigemTxt] = useState('');
  const [parceiro, setParceiro] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const matriz = d.lotes.find((l) => l.id === matrizId);
  const cab = matriz ? cabecasNaData(matriz, d.ajustes, data) : 0;
  const pM = matriz ? pesoEstimado(matriz, d.pesagens, data) : NaN;
  const n = animais.length || qtd;
  // Com brincos marcados, o peso sugerido é a média do último peso deles
  const pesoSugerido = animais.length
    ? animais.reduce((s, id) => {
        const a = d.animais.find((x) => x.id === id)!;
        const ps = d.pesagensAnimais.filter((p) => p.animalId === id).sort((x, y) => y.data.localeCompare(x.data));
        return s + (ps[0]?.pesoKg ?? a.pesoInicialKg);
      }, 0) / animais.length
    : pM;
  const pesoFinal = Number.isFinite(peso) ? peso : pesoSugerido;

  const escolherMatriz = (id: string) => {
    setMatrizId(id); setAnimais([]);
    const m = d.lotes.find((l) => l.id === id);
    if (m) {
      setSupId(estrategiaVigente(m, data) ?? '');
      setPastoId(ocupacaoNaData(m.id, d.ocupacoes, data)?.pastoId ?? '');
      setNome(`${m.nome} — apartados`);
      setOrigemTxt(m.origem ?? ''); setParceiro(m.parceiro ?? ''); setIdade(m.idadeMeses ?? NaN);
      setArroba(m.precoArrobaCompra ?? NaN);
    }
  };

  const executar = async () => {
    setOk(null);
    const e = validar([
      [!!matriz, 'Escolha o lote matriz.'],
      [nome.trim() !== '', 'Dê um nome ao novo lote.'],
      [n > 0 && Number.isInteger(n) && n < cab, `Quantidade inválida (a matriz tem ${cab} cabeças; precisa sobrar pelo menos 1).`],
      [pesoFinal > 0, 'Informe o peso de entrada do novo lote.'],
    ]);
    if (e) return setErro(e);
    if (!(await confirmar(`Apartar ${n} cabeças de "${matriz!.nome}" criando "${nome.trim()}"?`))) return;
    const rend = d.parametros.rendimentoCarcacaEntradaPct;
    const novo: Lote = {
      id: novoId(), nome: nome.trim(), categoria: matriz!.categoria, dataEntrada: data, cabecasEntrada: n, pesoEntradaKg: Math.round(pesoFinal * 10) / 10,
      custoAquisicaoCab: Number.isFinite(arroba) ? (pesoFinal * rend) / 100 / 15 * arroba : matriz!.custoAquisicaoCab,
      precoArrobaCompra: Number.isFinite(arroba) ? arroba : undefined,
      gmdPrevistoKg: matriz!.gmdPrevistoKg, pesoAlvoKg: matriz!.pesoAlvoKg, idadeMeses: Number.isFinite(idade) ? idade : undefined,
      origem: origemTxt.trim() || undefined, parceiro: parceiro.trim() || undefined,
      estrategias: supId ? [{ suplementoId: supId, inicio: data }] : [],
    };
    try {
      aplicarAlteracoes(upsert, apartar(d, matriz!, novo, n, data, novoId, { pastoId: pastoId || undefined, animaisIds: animais }));
      setErro(null);
      setOk(`Lote "${novo.nome}" criado com ${n} cab.`);
      setMatrizId(''); setAnimais([]); setQtd(NaN); setPeso(NaN); setNome('');
    } catch (err) { setErro((err as Error).message); }
  };

  return (
    <div className="space-y-3">
      <p className="text-sm text-stone-600">Separa parte de um lote (ex.: fundo de lote, cabeceira) num lote novo. Se o peso dos apartados for diferente da média, os que ficam também têm a média recalculada.</p>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Field label="Lote matriz">
          <Select value={matrizId} onChange={(e) => escolherMatriz(e.target.value)}>
            <option value="">Selecione…</option>
            {ativos.map((l) => <option key={l.id} value={l.id}>{l.nome} ({cabecasNaData(l, d.ajustes, data)} cab.)</option>)}
          </Select>
        </Field>
        <Field label="Quantas cabeças separar" hint="ou marque os brincos"><NumInput value={animais.length || qtd} onChange={setQtd} step={1} disabled={animais.length > 0} /></Field>
        <Field label="Data"><Input type="date" value={data} onChange={(e) => setData(e.target.value)} /></Field>
      </div>
      {matriz && <SeletorAnimais animais={animaisDoLote(matriz.id, d, data)} sel={animais} setSel={setAnimais} />}
      {matriz && (
        <section className="rounded-2xl border border-stone-200 p-3">
          <h4 className="mb-2 text-sm font-semibold text-stone-800">Dados do novo lote</h4>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <div className="col-span-2"><Field label="Nome do lote"><Input value={nome} onChange={(e) => setNome(e.target.value)} /></Field></div>
            <Field label="Peso de entrada (kg)" hint={`sugerido: ${num(pesoSugerido, 1)} kg`}><NumInput value={peso} onChange={setPeso} placeholder={num(pesoSugerido, 1)} /></Field>
            <Field label="Idade (meses)"><NumInput value={idade} onChange={setIdade} /></Field>
            <Field label="Preço da @ (R$/@)" hint="opcional"><NumInput value={arroba} onChange={setArroba} /></Field>
            <Field label="Estratégia">
              <Select value={supId} onChange={(e) => setSupId(e.target.value)}>
                <option value="">Nenhuma</option>
                {d.suplementos.filter((s) => s.ativo).map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
              </Select>
            </Field>
            <Field label="Pasto">
              <Select value={pastoId} onChange={(e) => setPastoId(e.target.value)}>
                <option value="">— sem pasto —</option>
                {d.pastos.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
              </Select>
            </Field>
            <Field label="Origem"><Input value={origemTxt} onChange={(e) => setOrigemTxt(e.target.value)} /></Field>
            <Field label="Parceiro"><Input value={parceiro} onChange={(e) => setParceiro(e.target.value)} /></Field>
          </div>
        </section>
      )}
      <div className="flex items-center gap-3"><Button onClick={executar}>Apartar e criar lote</Button>{ok && <span className="text-sm text-pasto-700">✓ {ok}</span>}</div>
      <Erro msg={erro} />
    </div>
  );
}

/* ================= Curral ================= */

function Curral({ hoje }: { hoje: string }) {
  const { dados: d, upsert, remover } = useStore();
  const ativos = d.lotes.filter((l) => !l.encerrado);
  const [loteId, setLoteId] = useState(ativos[0]?.id ?? '');
  const [data, setData] = useState(hoje);
  const [brinco, setBrinco] = useState('');
  const [rfid, setRfid] = useState('');
  const [peso, setPeso] = useState(NaN);
  const [raca, setRaca] = useState('Nelore');
  const [sexo, setSexo] = useState<'M' | 'F'>('M');
  const [filtroLote, setFiltroLote] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [ultimo, setUltimo] = useState<string | null>(null);
  const refBrinco = useRef<HTMLInputElement>(null);

  const termo = brinco.trim().toLowerCase();
  const existente = termo ? d.animais.find((a) => a.situacao === 'ativo' && (a.brinco.toLowerCase() === termo || a.rfid?.toLowerCase() === termo)) : undefined;
  const loteAtualDoAnimal = existente ? alocacaoNaData(existente.id, d.alocacoesAnimais, data)?.loteId : undefined;
  const ultimoPeso = existente ? (d.pesagensAnimais.filter((p) => p.animalId === existente.id).sort((a, b) => b.data.localeCompare(a.data))[0]?.pesoKg ?? existente.pesoInicialKg) : undefined;

  const salvar = () => {
    const e = validar([
      [loteId !== '', 'Selecione o lote.'],
      [termo !== '', 'Informe o brinco.'],
      [peso > 0 && peso < 1500, 'Informe o peso da balança.'],
    ]);
    if (e) return setErro(e);
    let animal = existente;
    if (!animal) {
      animal = { id: novoId(), brinco: brinco.trim(), rfid: rfid.trim() || undefined, raca, sexo, pesoInicialKg: peso, dataEntrada: data, situacao: 'ativo' };
      upsert('animais', animal);
      upsert('alocacoesAnimais', { id: novoId(), animalId: animal.id, loteId, inicio: data });
    } else {
      upsert('pesagensAnimais', { id: novoId(), animalId: animal.id, data, pesoKg: peso });
      if (loteAtualDoAnimal !== loteId) {
        const al = d.alocacoesAnimais.find((a) => a.animalId === animal!.id && !a.fim);
        if (al) upsert('alocacoesAnimais', { ...al, fim: data });
        upsert('alocacoesAnimais', { id: novoId(), animalId: animal.id, loteId, inicio: data });
      }
    }
    setUltimo(`${animal.brinco}: ${num(peso, 1)} kg${existente ? '' : ' (novo cadastro)'}`);
    setBrinco(''); setRfid(''); setPeso(NaN); setErro(null);
    refBrinco.current?.focus();
  };

  // Coleta: pesos registrados na data (entrada do animal ou pesagem) dos animais
  const coleta = useMemo(() => {
    const out: { id: string; tipo: 'pesagem' | 'entrada'; animal: Animal; peso: number; data: string; loteId?: string }[] = [];
    for (const p of d.pesagensAnimais) {
      const a = d.animais.find((x) => x.id === p.animalId);
      if (a) out.push({ id: p.id, tipo: 'pesagem', animal: a, peso: p.pesoKg, data: p.data, loteId: alocacaoNaData(a.id, d.alocacoesAnimais, p.data)?.loteId });
    }
    return out
      .filter((x) => !filtroLote || x.loteId === filtroLote)
      .sort((a, b) => b.data.localeCompare(a.data) || b.id.localeCompare(a.id));
  }, [d, filtroLote]);
  const doDia = coleta.filter((x) => x.data === data && x.loteId === loteId);
  const mediaDia = doDia.length ? doDia.reduce((s, x) => s + x.peso, 0) / doDia.length : null;
  const lote = d.lotes.find((l) => l.id === loteId);

  const gerarPesagemLote = async () => {
    if (!lote || mediaDia === null) return;
    if (!(await confirmar(`Registrar pesagem do lote "${lote.nome}" com a média do curral: ${num(mediaDia, 1)} kg (${doDia.length} animais)?`))) return;
    upsert('pesagens', { id: novoId(), loteId: lote.id, data, pesoMedioKg: mediaDia, cabecasPesadas: doDia.length, tipo: 'curral' });
    logLote(upsert, lote.id, 'pesagem', `Pesagem do curral: ${num(mediaDia, 1)} kg (média de ${doDia.length} animais)`, data);
    setUltimo(`Pesagem do lote registrada: ${num(mediaDia, 1)} kg.`);
  };

  return (
    <>
      <Card title="Pesagem individual no curral">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Lote de destino">
                <Select value={loteId} onChange={(e) => setLoteId(e.target.value)}>
                  <option value="">Selecione o lote</option>
                  {ativos.map((l) => <option key={l.id} value={l.id}>{l.nome}</option>)}
                </Select>
              </Field>
              <Field label="Data"><Input type="date" value={data} max={hoje} onChange={(e) => setData(e.target.value)} /></Field>
            </div>
            <Field label="Brinco (ou RFID)">
              <Input ref={refBrinco} value={brinco} onChange={(e) => setBrinco(e.target.value)} autoFocus inputMode="numeric" className="text-lg font-semibold" />
            </Field>
            {termo && (existente ? (
              <div className="rounded-xl bg-stone-50 px-3 py-2 text-sm">
                Animal cadastrado · {existente.raca} · último peso <strong>{num(ultimoPeso!, 1)} kg</strong>
                {loteAtualDoAnimal !== loteId && <div className="text-amber-700">Está em "{d.lotes.find((l) => l.id === loteAtualDoAnimal)?.nome ?? 'sem lote'}" — será transferido para o lote selecionado.</div>}
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2 rounded-xl bg-amber-50 p-2">
                <span className="col-span-3 text-xs font-medium text-amber-900">Brinco novo — cadastro rápido:</span>
                <Select value={raca} onChange={(e) => setRaca(e.target.value)}>{RACAS.map((r) => <option key={r}>{r}</option>)}</Select>
                <Select value={sexo} onChange={(e) => setSexo(e.target.value as 'M' | 'F')}><option value="M">Macho</option><option value="F">Fêmea</option></Select>
                <div className="flex gap-1"><Input value={rfid} onChange={(e) => setRfid(e.target.value)} placeholder="RFID" /><Button variant="secundario" onClick={() => setRfid(`982${String(Date.now()).slice(-12)}`)}>Gerar</Button></div>
              </div>
            ))}
            <Field label="Peso na balança (kg)">
              <NumInput value={peso} onChange={setPeso} className="text-lg font-semibold" onKeyDown={(e) => e.key === 'Enter' && salvar()} />
            </Field>
            <Button className="w-full py-3 text-base" onClick={salvar}>Salvar pesagem</Button>
            {ultimo && <p className="text-sm text-pasto-700">✓ {ultimo}</p>}
            <Erro msg={erro} />
          </div>
          <div className="space-y-3">
            <Stat label={`Coletados hoje em ${lote?.nome ?? '—'}`} value={doDia.length} hint={mediaDia === null ? 'sem pesagens na data' : `média ${num(mediaDia, 1)} kg`} />
            {lote && <Stat label="Peso projetado do lote" value={`${num(pesoEstimado(lote, d.pesagens, data), 1)} kg`} hint={`${cabecasNaData(lote, d.ajustes, data)} cab. no lote`} />}
            <Button variant="secundario" disabled={mediaDia === null} onClick={gerarPesagemLote} className="w-full">Registrar a média como pesagem do lote</Button>
            <p className="text-xs text-stone-500">A média do curral vira uma pesagem do lote (com o número de animais pesados), entrando no GMD real. O peso de entrada do lote não é alterado.</p>
          </div>
        </div>
      </Card>

      <Card title="Histórico de pesagens no curral" action={
        <Select value={filtroLote} onChange={(e) => setFiltroLote(e.target.value)} className="w-52">
          <option value="">Todos os lotes</option>
          {d.lotes.map((l) => <option key={l.id} value={l.id}>{l.nome}</option>)}
        </Select>
      }>
        {coleta.length === 0 ? <Vazio>Nenhuma pesagem individual.</Vazio> : (
          <>
            <Tabela cab={['Brinco / RFID', 'Lote', 'Peso', 'Data', '']}>
              {coleta.slice(0, 100).map((x) => (
                <tr key={x.id}>
                  <Td left>{x.animal.brinco}{x.animal.rfid && <span className="text-xs text-stone-500"> · {x.animal.rfid}</span>}</Td>
                  <Td>{d.lotes.find((l) => l.id === x.loteId)?.nome ?? '—'}</Td>
                  <Td>{num(x.peso, 1)} kg</Td>
                  <Td>{fmtData(x.data)}</Td>
                  <Td><button className="text-xs text-stone-300 hover:text-red-600" onClick={() => confirmar('Excluir esta pesagem?').then((ok) => ok && remover('pesagensAnimais', x.id))}>excluir</button></Td>
                </tr>
              ))}
            </Tabela>
            <p className="mt-2 text-sm text-stone-600">Média de peso coletado: <strong>{num(coleta.reduce((s, x) => s + x.peso, 0) / coleta.length, 1)} kg</strong> ({coleta.length} pesagens)</p>
          </>
        )}
      </Card>
    </>
  );
}
