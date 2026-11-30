import { useRef, useState } from 'react';
import { hoje as hojeFn } from '../domain/datas';
import type { Parametros } from '../domain/types';
import { dadosDemo, dadosVazios } from '../store/demo';
import { migrar, useStore } from '../store/store';
import { ESTACOES } from '../domain/planejamento';
import { Button, Card, confirmar, Field, Input, NumInput, Select } from '../ui/kit';

export const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

const PARAMS: { k: Exclude<keyof Parametros, 'inicioEstacoes'>; label: string; hint: string }[] = [
  { k: 'precoArrobaVenda', label: 'Preço da @ (R$)', hint: 'Boi gordo na sua praça' },
  { k: 'rendimentoCarcacaEntradaPct', label: 'Rendimento entrada (%)', hint: 'Animal magro ~50%' },
  { k: 'rendimentoCarcacaSaidaPct', label: 'Rendimento saída (%)', hint: 'Boi gordo a pasto ~52–54%' },
  { k: 'custoFixoCabDia', label: 'Custo fixo (R$/cab/dia)', hint: 'Pasto/arrendamento, mão de obra, sanidade, juros' },
  { k: 'consumoForragemPctPV', label: 'Consumo de forragem (% PV)', hint: 'Base MS, usual 2,0–2,5' },
  { k: 'eficienciaPastejoPct', label: 'Eficiência de pastejo (%)', hint: 'Contínuo ~40–50; rotacionado ~60–70' },
  { k: 'toleranciaConsumoPct', label: 'Tolerância do cocho (±%)', hint: 'Desvio aceito antes de alertar' },
  { k: 'diasMaxSemPesagem', label: 'Máx. dias sem pesagem', hint: 'Para o alerta de pesagem' },
];

export function DadosTab() {
  const { dados: d, setParametros, setFazenda, substituir, status, pode } = useStore();
  const remoto = status.modo === 'remoto';
  const arq = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const exportar = () => {
    const blob = new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `mrpasto-backup-${hojeFn()}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  // Fallback para ambientes que bloqueiam download (ex.: visualizador do Claude).
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(d));
      setMsg('Backup copiado. Cole num arquivo .json ou numa nota para guardar.');
    } catch {
      setMsg('Não foi possível copiar neste navegador.');
    }
  };

  const importar = async (f: File) => {
    try {
      const nd = migrar(JSON.parse(await f.text()));
      if (await confirmar(`Substituir os dados atuais pelo backup de "${nd.fazenda.nome}"?`)) {
        substituir(nd);
        setMsg('Backup restaurado.');
      }
    } catch (e) {
      setMsg(`Não foi possível importar: ${(e as Error).message}`);
    }
  };

  return (
    <div className="space-y-5">
      <Card title="Fazenda">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nome"><Input value={d.fazenda.nome} onChange={(e) => setFazenda({ ...d.fazenda, nome: e.target.value })} /></Field>
          <Field label="Cidade"><Input value={d.fazenda.cidade} onChange={(e) => setFazenda({ ...d.fazenda, cidade: e.target.value })} /></Field>
        </div>
      </Card>

      <Card title="Parâmetros de cálculo">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {PARAMS.map(({ k, label, hint }) => (
            <Field key={k} label={label} hint={hint}>
              <NumInput value={d.parametros[k]} onChange={(v) => Number.isFinite(v) && setParametros({ [k]: v })} />
            </Field>
          ))}
        </div>
      </Card>

      <Card title="Estações do ano na região">
        <p className="mb-3 text-sm text-stone-600">Mês de início de cada estação. Usado no planejamento anual, no calendário e no GMD por estação das estratégias.</p>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {ESTACOES.map((e) => (
            <Field key={e.id} label={e.nome}>
              <Select value={d.parametros.inicioEstacoes[e.id]} onChange={(ev) => setParametros({ inicioEstacoes: { ...d.parametros.inicioEstacoes, [e.id]: Number(ev.target.value) } })}>
                {MESES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
              </Select>
            </Field>
          ))}
        </div>
      </Card>

      <Card title="Backup">
        <p className="mb-3 text-sm text-stone-600">
          {remoto
            ? 'Os dados ficam no banco e são compartilhados com a equipe da fazenda. O backup em arquivo serve como cópia extra e para levar dados de um lugar para outro.'
            : 'Modo local: os dados ficam só neste navegador. Exporte um backup com frequência — e antes de trocar de celular ou limpar o navegador.'}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={exportar}>Exportar backup (.json)</Button>
          <Button variant="secundario" onClick={copiar}>Copiar backup</Button>
          <Button variant="secundario" onClick={() => arq.current?.click()}>Importar backup</Button>
          <input ref={arq} type="file" accept="application/json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) importar(f); e.target.value = ''; }} />
          {pode('config') && <Button variant="secundario" onClick={() => confirmar(`Carregar a fazenda de demonstração? Os dados atuais serão substituídos${remoto ? ' para TODOS os usuários desta fazenda' : ''}.`).then((ok) => ok && substituir({ ...dadosDemo(), fazenda: d.fazenda }))}>Carregar demonstração</Button>}
          {pode('config') && <Button variant="perigo" onClick={() => confirmar(`Apagar TODOS os dados${remoto ? ' desta fazenda, para todos os usuários' : ''}? Exporte um backup antes.`).then((ok) => ok && substituir({ ...dadosVazios(), fazenda: d.fazenda }))}>Começar do zero</Button>}
        </div>
        {msg && <p className="mt-3 text-sm text-stone-700">{msg}</p>}
      </Card>
    </div>
  );
}
