import { lazy, Suspense, useEffect, useState } from 'react';
import { fmtData, hoje as hojeFn } from './domain/datas';
import { Painel } from './features/Painel';
import { useStore } from './store/store';
import { ConfirmHost, cx, Modal } from './ui/kit';

// Cada tela é carregada sob demanda: o primeiro carregamento fica leve no celular.
const carregar = <K extends string>(imp: () => Promise<Record<K, React.ComponentType<{ hoje: string }>>>, nome: K) =>
  lazy(() => imp().then((m) => ({ default: m[nome] })));
const Lotes = carregar(() => import('./features/Lotes'), 'Lotes');
const Animais = carregar(() => import('./features/Animais'), 'Animais');
const Manejo = carregar(() => import('./features/Manejo'), 'Manejo');
const Pastos = carregar(() => import('./features/Pastos'), 'Pastos');
const Cocho = carregar(() => import('./features/Cocho'), 'Cocho');
const Misturas = carregar(() => import('./features/Misturas'), 'Misturas');
const Misturador = carregar(() => import('./features/Misturador'), 'Misturador');
const Estoque = carregar(() => import('./features/Estoque'), 'Estoque');
const Planejamento = carregar(() => import('./features/Planejamento'), 'Planejamento');
const Simulador = carregar(() => import('./features/Simulador'), 'Simulador');
const DadosTab = lazy(() => import('./features/DadosTab').then((m) => ({ default: m.DadosTab })));

export type Aba = 'painel' | 'lotes' | 'animais' | 'manejo' | 'pastos' | 'cocho' | 'misturas' | 'misturador' | 'estoque' | 'planejamento' | 'simulador' | 'dados';

/** `celular: true` = aparece na barra inferior; as demais ficam no menu "Mais". */
const ABAS: { id: Aba; nome: string; icone: string; grupo: string; celular?: boolean }[] = [
  { id: 'painel', nome: 'Painel zootécnico', icone: '◉', grupo: 'Visão geral', celular: true },
  { id: 'lotes', nome: 'Lotes', icone: '🐂', grupo: 'Rebanho', celular: true },
  { id: 'animais', nome: 'Gestão individual', icone: '🏷', grupo: 'Rebanho' },
  { id: 'manejo', nome: 'Manejo e curral', icone: '⇄', grupo: 'Rebanho' },
  { id: 'pastos', nome: 'Pastos', icone: '🌾', grupo: 'Pastagem', celular: true },
  { id: 'cocho', nome: 'Salga', icone: '🧂', grupo: 'Pastagem', celular: true },
  { id: 'misturas', nome: 'Misturas e alimentos', icone: '⚗', grupo: 'Nutrição' },
  { id: 'misturador', nome: 'Misturador', icone: '⚖', grupo: 'Nutrição' },
  { id: 'estoque', nome: 'Estoque', icone: '📦', grupo: 'Nutrição' },
  { id: 'planejamento', nome: 'Calendário e planejamento', icone: '📅', grupo: 'Planejamento' },
  { id: 'simulador', nome: 'Simulador', icone: '＄', grupo: 'Planejamento' },
  { id: 'dados', nome: 'Ajustes e backup', icone: '⚙', grupo: 'Fazenda' },
];
const GRUPOS = [...new Set(ABAS.map((a) => a.grupo))];
const curto = (a: (typeof ABAS)[number]) => (a.id === 'painel' ? 'Painel' : a.nome.split(' ')[0]!);

export default function App() {
  const { dados } = useStore();
  const [aba, setAba] = useState<Aba>(() => {
    const h = location.hash.slice(1) as Aba;
    return ABAS.some((a) => a.id === h) ? h : 'painel';
  });
  const [hoje, setHoje] = useState(hojeFn());
  const [mais, setMais] = useState(false);

  useEffect(() => {
    history.replaceState(null, '', `#${aba}`);
    window.scrollTo({ top: 0 });
  }, [aba]);

  // Vira o dia sozinho se o app ficar aberto de um dia para o outro.
  useEffect(() => {
    const t = setInterval(() => setHoje(hojeFn()), 60_000);
    return () => clearInterval(t);
  }, []);

  const atual = ABAS.find((a) => a.id === aba)!;

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900">
      {/* Menu lateral (computador) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-stone-200 bg-white lg:flex">
        <div className="flex items-center gap-2.5 px-4 py-4">
          <img src="icone-192.png" alt="" className="h-9 w-9 rounded-xl" />
          <div className="leading-tight">
            <div className="font-semibold">Mr. Pasto</div>
            <div className="text-xs text-stone-500">{dados.fazenda.nome}</div>
          </div>
        </div>
        <nav className="flex-1 overflow-y-auto px-2 pb-4" aria-label="Seções">
          {GRUPOS.map((g) => (
            <div key={g} className="mt-3">
              <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-stone-400">{g}</div>
              {ABAS.filter((a) => a.grupo === g).map((a) => (
                <button key={a.id} onClick={() => setAba(a.id)} aria-current={aba === a.id ? 'page' : undefined}
                  className={cx('flex w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-sm transition', aba === a.id ? 'bg-pasto-50 font-semibold text-pasto-800' : 'text-stone-600 hover:bg-stone-50')}>
                  <span className="w-5 text-center">{a.icone}</span>{a.nome}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <div className="border-t border-stone-100 px-4 py-3 text-xs text-stone-500">{fmtData(hoje)}</div>
      </aside>

      <div className="pb-24 lg:pb-8 lg:pl-60">
        <header className="sticky top-0 z-20 border-b border-stone-200 bg-stone-50/90 backdrop-blur">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
            <div className="flex items-center gap-2.5 lg:hidden">
              <img src="icone-192.png" alt="" className="h-9 w-9 rounded-xl" />
              <div className="leading-tight">
                <div className="font-semibold">Mr. Pasto</div>
                <div className="text-xs text-stone-500">{dados.fazenda.nome} · {fmtData(hoje)}</div>
              </div>
            </div>
            <h1 className="hidden text-lg font-semibold lg:block">{atual.nome}</h1>
            <span className="text-sm text-stone-500 lg:hidden">{atual.icone} {curto(atual)}</span>
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-4 py-5">
          <Suspense fallback={<div className="py-20 text-center text-sm text-stone-400">Carregando…</div>}>
            {aba === 'painel' && <Painel hoje={hoje} irPara={setAba} />}
            {aba === 'lotes' && <Lotes hoje={hoje} />}
            {aba === 'animais' && <Animais hoje={hoje} />}
            {aba === 'manejo' && <Manejo hoje={hoje} />}
            {aba === 'pastos' && <Pastos hoje={hoje} />}
            {aba === 'cocho' && <Cocho hoje={hoje} />}
            {aba === 'misturas' && <Misturas hoje={hoje} />}
            {aba === 'misturador' && <Misturador hoje={hoje} />}
            {aba === 'estoque' && <Estoque hoje={hoje} />}
            {aba === 'planejamento' && <Planejamento hoje={hoje} />}
            {aba === 'simulador' && <Simulador hoje={hoje} />}
            {aba === 'dados' && <DadosTab />}
          </Suspense>
        </main>
      </div>

      <ConfirmHost />

      {/* Navegação inferior no celular — uso no campo, com uma mão. */}
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-stone-200 bg-white lg:hidden" aria-label="Seções">
        {ABAS.filter((a) => a.celular).map((a) => (
          <button key={a.id} onClick={() => setAba(a.id)} className={cx('flex flex-col items-center gap-0.5 py-2 text-[11px]', aba === a.id ? 'font-semibold text-pasto-700' : 'text-stone-500')}>
            <span className="text-base leading-none">{a.icone}</span>
            {curto(a)}
          </button>
        ))}
        <button onClick={() => setMais(true)} className={cx('flex flex-col items-center gap-0.5 py-2 text-[11px]', !atual.celular ? 'font-semibold text-pasto-700' : 'text-stone-500')}>
          <span className="text-base leading-none">☰</span>
          Mais
        </button>
      </nav>
      <Modal open={mais} title="Seções" onClose={() => setMais(false)}>
        {GRUPOS.map((g) => (
          <div key={g}>
            <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-stone-400">{g}</div>
            <div className="grid grid-cols-2 gap-2">
              {ABAS.filter((a) => a.grupo === g).map((a) => (
                <button key={a.id} onClick={() => { setAba(a.id); setMais(false); }} className={cx('flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-sm', aba === a.id ? 'border-pasto-600 bg-pasto-50 font-semibold text-pasto-800' : 'border-stone-200 text-stone-700')}>
                  <span>{a.icone}</span>{a.nome}
                </button>
              ))}
            </div>
          </div>
        ))}
      </Modal>
    </div>
  );
}
