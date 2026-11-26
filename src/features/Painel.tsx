import { useMemo } from 'react';
import { gerarAlertas, type Alerta } from '../domain/alertas';
import { situacaoPasto, type SituacaoPasto } from '../domain/pastos';
import { cabecasNaData, gmdEfetivo, KG_POR_UA, pesoEstimado } from '../domain/zootecnia';
import { useStore } from '../store/store';
import { Badge, Card, cx, num, Stat, Vazio } from '../ui/kit';
import type { Aba } from '../App';

const corSev = { alta: 'border-l-red-500 bg-red-50/50', media: 'border-l-amber-500 bg-amber-50/40', info: 'border-l-sky-500 bg-sky-50/40' };

export function statusPasto(s: SituacaoPasto) {
  switch (s.status) {
    case 'critico': return <Badge tom="vermelho">Crítico</Badge>;
    case 'atencao': return <Badge tom="amarelo">Atenção</Badge>;
    case 'ok': return <Badge tom="verde">Equilibrado</Badge>;
    case 'sobra': return <Badge tom="azul">Sobrando capim</Badge>;
    case 'vazio': return <Badge>Vazio</Badge>;
    default: return <Badge tom="amarelo">Sem avaliação</Badge>;
  }
}

export function diasCapimTxt(s: SituacaoPasto) {
  if (s.diasDeCapim === null) return '—';
  if (s.diasDeCapim === Infinity) return 'estável';
  return `${num(s.diasDeCapim)} dias`;
}

export function Painel({ hoje, irPara }: { hoje: string; irPara: (a: Aba) => void }) {
  const { dados: d } = useStore();

  const { alertas, sits, kpis } = useMemo(() => {
    const sits = d.pastos.map((p) => situacaoPasto(p, d, hoje));
    const ativos = d.lotes.filter((l) => !l.encerrado);
    let cab = 0, pv = 0, gmdPond = 0;
    for (const l of ativos) {
      const c = cabecasNaData(l, d.ajustes, hoje);
      cab += c;
      pv += c * pesoEstimado(l, d.pesagens, hoje);
      gmdPond += c * gmdEfetivo(l, d.pesagens);
    }
    const area = d.pastos.reduce((s, p) => s + p.areaHa, 0);
    return {
      alertas: gerarAlertas(d, hoje),
      sits,
      kpis: { cab, ua: pv / KG_POR_UA, area, uaHa: area > 0 ? pv / KG_POR_UA / area : 0, gmd: cab > 0 ? gmdPond / cab : 0, pesoMedio: cab > 0 ? pv / cab : 0 },
    };
  }, [d, hoje]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Rebanho" value={`${num(kpis.cab)} cab.`} hint={`peso médio ${num(kpis.pesoMedio)} kg`} />
        <Stat label="Lotação geral" value={`${num(kpis.uaHa, 2)} UA/ha`} hint={`${num(kpis.ua)} UA em ${num(kpis.area)} ha`} />
        <Stat label="GMD médio" value={`${num(kpis.gmd, 3)} kg`} hint="ponderado por cabeça" tone={kpis.gmd >= 0.5 ? 'bom' : kpis.gmd < 0.3 ? 'ruim' : 'alerta'} />
        <Stat label="Pendências" value={alertas.length} hint={`${alertas.filter((a) => a.severidade === 'alta').length} prioritárias`} tone={alertas.some((a) => a.severidade === 'alta') ? 'ruim' : alertas.length ? 'alerta' : 'bom'} />
      </div>

      <div className="grid gap-5 lg:grid-cols-5">
        <Card title="O que precisa de atenção" className="lg:col-span-3">
          {alertas.length === 0 ? (
            <Vazio>Tudo em ordem. Nenhuma pendência hoje. 🌱</Vazio>
          ) : (
            <ul className="space-y-2">
              {alertas.map((a: Alerta) => (
                <li key={a.id}>
                  <button onClick={() => irPara(a.aba)} className={cx('w-full rounded-xl border-l-4 px-3 py-2.5 text-left transition hover:brightness-95', corSev[a.severidade])}>
                    <div className="text-sm font-medium text-stone-900">{a.titulo}</div>
                    <div className="text-xs text-stone-600">{a.detalhe}</div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Pastos" className="lg:col-span-2" action={<button className="text-xs font-medium text-pasto-700" onClick={() => irPara('pastos')}>ver todos →</button>}>
          <ul className="space-y-3">
            {sits.map((s) => {
              const pct = s.diasDeCapim === null ? 0 : s.diasDeCapim === Infinity ? 100 : Math.min(100, (s.diasDeCapim / 60) * 100);
              return (
                <li key={s.pasto.id}>
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="font-medium text-stone-800">{s.pasto.nome}</span>
                    {statusPasto(s)}
                  </div>
                  <div className="mt-1 flex items-center gap-2">
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-stone-100">
                      <div className={cx('h-full rounded-full', s.status === 'critico' ? 'bg-red-500' : s.status === 'atencao' ? 'bg-amber-500' : 'bg-pasto-600')} style={{ width: `${pct}%` }} />
                    </div>
                    <span className="w-20 text-right text-xs tabular-nums text-stone-500">{diasCapimTxt(s)}</span>
                  </div>
                  <div className="mt-0.5 text-xs text-stone-500">{num(s.carga.cabecas)} cab. · {num(s.uaHa, 2)} UA/ha · {s.pasto.capim}</div>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>
    </div>
  );
}
