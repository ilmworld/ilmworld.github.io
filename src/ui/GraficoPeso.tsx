import { diasEntre, fmtData, somarDias } from '../domain/datas';
import type { Lote, Pesagem } from '../domain/types';
import { gmdEfetivo, pesoEstimado, seriePesos } from '../domain/zootecnia';
import { num } from './kit';

/** Curva de peso: pontos medidos (sólidos) + projeção até o peso-alvo (tracejada). */
export function GraficoPeso({ lote, pesagens, hoje }: { lote: Lote; pesagens: Pesagem[]; hoje: string }) {
  const pts = seriePesos(lote, pesagens);
  const gmd = gmdEfetivo(lote, pesagens);
  const pesoHoje = pesoEstimado(lote, pesagens, hoje);
  const diaHoje = diasEntre(lote.dataEntrada, hoje);
  const diasAteAlvo = gmd > 0 ? Math.max(0, (lote.pesoAlvoKg - pesoHoje) / gmd) : 0;
  const diaFim = diaHoje + Math.min(diasAteAlvo, 720);
  const pesoFim = pesoHoje + gmd * (diaFim - diaHoje);

  const W = 860, H = 280, P = { l: 44, r: 16, t: 16, b: 28 };
  const xMax = Math.max(diaFim, 30);
  const ys = [...pts.map((p) => p.peso), pesoFim, lote.pesoAlvoKg];
  const yMin = Math.floor((Math.min(...ys) - 10) / 50) * 50;
  const yMax = Math.ceil((Math.max(...ys) + 10) / 50) * 50;
  const x = (d: number) => P.l + (d / xMax) * (W - P.l - P.r);
  const y = (v: number) => H - P.b - ((v - yMin) / (yMax - yMin)) * (H - P.t - P.b);
  const ticksY = Array.from({ length: (yMax - yMin) / 50 + 1 }, (_, i) => yMin + i * 50).filter((_, i, a) => a.length <= 8 || i % 2 === 0);
  const ultimo = pts[pts.length - 1]!;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Curva de peso do lote ${lote.nome}`}>
      {ticksY.map((t) => (
        <g key={t}>
          <line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} className="stroke-stone-100" />
          <text x={P.l - 6} y={y(t) + 4} textAnchor="end" className="fill-stone-400 text-[12px]">{t}</text>
        </g>
      ))}
      <line x1={P.l} x2={W - P.r} y1={y(lote.pesoAlvoKg)} y2={y(lote.pesoAlvoKg)} className="stroke-amber-400" strokeDasharray="2 4" />
      <text x={W - P.r} y={y(lote.pesoAlvoKg) - 5} textAnchor="end" className="fill-amber-700 text-[12px]">alvo {lote.pesoAlvoKg} kg</text>
      <line x1={x(diaHoje)} x2={x(diaHoje)} y1={P.t} y2={H - P.b} className="stroke-stone-300" strokeDasharray="3 3" />
      <text x={x(diaHoje)} y={H - 10} textAnchor="middle" className="fill-stone-500 text-[12px]">hoje</text>
      <text x={P.l} y={H - 10} className="fill-stone-400 text-[12px]">{fmtData(lote.dataEntrada)}</text>
      {diasAteAlvo > 0 && <text x={W - P.r} y={H - 10} textAnchor="end" className="fill-stone-400 text-[12px]">{fmtData(somarDias(hoje, Math.round(diaFim - diaHoje)))}</text>}
      <polyline fill="none" className="stroke-pasto-700" strokeWidth={2.5} points={pts.map((p) => `${x(p.dia)},${y(p.peso)}`).join(' ')} />
      <polyline fill="none" className="stroke-pasto-500" strokeWidth={2} strokeDasharray="5 5" points={`${x(ultimo.dia)},${y(ultimo.peso)} ${x(diaHoje)},${y(pesoHoje)} ${x(diaFim)},${y(pesoFim)}`} />
      {pts.map((p) => (
        <g key={p.data}>
          <circle cx={x(p.dia)} cy={y(p.peso)} r={4} className={p.origem === 'entrada' ? 'fill-white stroke-pasto-700' : 'fill-pasto-700 stroke-white'} strokeWidth={2} />
          <title>{`${fmtData(p.data)}: ${num(p.peso, 1)} kg`}</title>
        </g>
      ))}
    </svg>
  );
}
