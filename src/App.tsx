import { lazy, Suspense, useEffect, useState } from 'react';
import { fmtData, hoje as hojeFn } from './domain/datas';
import { Painel } from './features/Painel';
import { useStore } from './store/store';
import { ConfirmHost, cx } from './ui/kit';

// Cada aba é carregada sob demanda: o primeiro carregamento fica leve no celular.
const Lotes = lazy(() => import('./features/Lotes').then((m) => ({ default: m.Lotes })));
const Pastos = lazy(() => import('./features/Pastos').then((m) => ({ default: m.Pastos })));
const Cocho = lazy(() => import('./features/Cocho').then((m) => ({ default: m.Cocho })));
const Simulador = lazy(() => import('./features/Simulador').then((m) => ({ default: m.Simulador })));
const DadosTab = lazy(() => import('./features/DadosTab').then((m) => ({ default: m.DadosTab })));

export type Aba = 'painel' | 'lotes' | 'pastos' | 'cocho' | 'simulador' | 'dados';

const ABAS: { id: Aba; nome: string; icone: string }[] = [
  { id: 'painel', nome: 'Painel', icone: '◉' },
  { id: 'lotes', nome: 'Lotes', icone: '🐂' },
  { id: 'pastos', nome: 'Pastos', icone: '🌾' },
  { id: 'cocho', nome: 'Cocho', icone: '🧂' },
  { id: 'simulador', nome: 'Simulador', icone: '＄' },
  { id: 'dados', nome: 'Ajustes', icone: '⚙' },
];

export default function App() {
  const { dados } = useStore();
  const [aba, setAba] = useState<Aba>(() => (location.hash.slice(1) as Aba) || 'painel');
  const [hoje, setHoje] = useState(hojeFn());

  useEffect(() => {
    history.replaceState(null, '', `#${aba}`);
    window.scrollTo({ top: 0 });
  }, [aba]);

  // Vira o dia sozinho se o app ficar aberto de um dia para o outro.
  useEffect(() => {
    const t = setInterval(() => setHoje(hojeFn()), 60_000);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="min-h-screen bg-stone-50 pb-24 text-stone-900 sm:pb-8">
      <header className="sticky top-0 z-30 border-b border-stone-200 bg-stone-50/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="grid h-9 w-9 place-items-center rounded-xl bg-pasto-700 text-lg text-white">🌱</div>
            <div className="leading-tight">
              <div className="font-semibold">Mr. Pasto</div>
              <div className="text-xs text-stone-500">{dados.fazenda.nome} · {fmtData(hoje)}</div>
            </div>
          </div>
          <nav className="hidden gap-1 sm:flex" aria-label="Seções">
            {ABAS.map((a) => (
              <button key={a.id} onClick={() => setAba(a.id)} aria-current={aba === a.id ? 'page' : undefined} className={cx('rounded-xl px-3 py-1.5 text-sm font-medium transition', aba === a.id ? 'bg-white text-pasto-800 shadow-sm ring-1 ring-stone-200' : 'text-stone-600 hover:bg-white/60')}>
                {a.nome}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-5">
        <Suspense fallback={<div className="py-20 text-center text-sm text-stone-400">Carregando…</div>}>
          {aba === 'painel' && <Painel hoje={hoje} irPara={setAba} />}
          {aba === 'lotes' && <Lotes hoje={hoje} />}
          {aba === 'pastos' && <Pastos hoje={hoje} />}
          {aba === 'cocho' && <Cocho hoje={hoje} />}
          {aba === 'simulador' && <Simulador hoje={hoje} />}
          {aba === 'dados' && <DadosTab />}
        </Suspense>
      </main>

      <ConfirmHost />

      {/* Navegação inferior no celular — uso no campo, com uma mão. */}
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-6 border-t border-stone-200 bg-white sm:hidden" aria-label="Seções">
        {ABAS.map((a) => (
          <button key={a.id} onClick={() => setAba(a.id)} className={cx('flex flex-col items-center gap-0.5 py-2 text-[11px]', aba === a.id ? 'font-semibold text-pasto-700' : 'text-stone-500')}>
            <span className="text-base leading-none">{a.icone}</span>
            {a.nome}
          </button>
        ))}
      </nav>
    </div>
  );
}
