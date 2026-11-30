import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Colecao, Dados, Parametros } from '../domain/types';
import { dadosDemo, dadosVazios, PARAMETROS_PADRAO } from './demo';

/**
 * Persistência atrás de uma interface: hoje localStorage, amanhã Supabase/Firebase
 * sem mexer nas telas. Para multiusuário de verdade, troque esta implementação por
 * uma que fale com um backend com autenticação (nunca guarde senhas no navegador).
 */
export interface Repositorio {
  carregar(): Dados | null;
  salvar(d: Dados): void;
}

const CHAVE = 'mrpasto:v1';
export const VERSAO_ATUAL = 3;

export const repositorioLocal: Repositorio = {
  carregar() {
    try {
      const raw = localStorage.getItem(CHAVE);
      return raw ? migrar(JSON.parse(raw)) : null;
    } catch {
      return null;
    }
  },
  salvar(d) {
    try {
      localStorage.setItem(CHAVE, JSON.stringify(d));
    } catch {
      /* armazenamento indisponível (aba anônima, cota cheia) — segue em memória */
    }
  },
};

/** Migrações de esquema: cada versão nova ganha um passo aqui. */
export function migrar(raw: unknown): Dados {
  const d = raw as Partial<Dados>;
  if (!d || typeof d !== 'object' || !Array.isArray(d.lotes)) throw new Error('Arquivo não parece um backup do Mr. Pasto.');
  const base = dadosVazios();
  const out = {
    ...base,
    ...d,
    parametros: { ...PARAMETROS_PADRAO, ...(d.parametros ?? {}) },
    versao: VERSAO_ATUAL,
  } as Dados;
  // v1 → v2: banco de alimentos, misturas formuladas e log das estratégias
  out.alimentos = (d.alimentos ?? []).map((a) => ({ ...a, precos: a.precos ?? [], nutrientes: a.nutrientes ?? {} }));
  out.logsSuplementos = d.logsSuplementos ?? [];
  out.suplementos = (d.suplementos ?? []).map((s) => ({
    ...s,
    modo: s.modo ?? 'comercial',
    ingredientes: s.ingredientes ?? [],
    fornecidoEmSacos: s.fornecidoEmSacos ?? true,
    ativo: s.ativo ?? true,
  }));
  // v2 → v3: pastos com vários capins, água, cocho e piquetes; lotes com estratégia e dados comerciais
  out.pastos = (d.pastos ?? []).map((p) => {
    const antigo = p as typeof p & { capim?: string };
    return {
      ...p,
      fazenda: p.fazenda ?? out.fazenda.nome,
      capins: p.capins ?? (antigo.capim ? [{ nome: antigo.capim, proporcao: 100 }] : []),
      tipoAgua: p.tipoAgua ?? 'bebedouro',
      metrosCocho: p.metrosCocho ?? 0,
      piquetes: p.piquetes ?? [],
    };
  });
  out.lotes = (d.lotes ?? []).map((l) => ({ ...l, estrategias: l.estrategias ?? [] }));
  for (const k of ['logsLotes', 'animais', 'alocacoesAnimais', 'pesagensAnimais', 'itensEstoque', 'movEstoque', 'batidas', 'planejamentos', 'eventos', 'cenarios'] as const) {
    (out as unknown as Record<string, unknown[]>)[k] = (d[k] as unknown[] | undefined) ?? [];
  }
  return out;
}

export const novoId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

type Item<C extends Colecao> = Dados[C][number];

interface Store {
  dados: Dados;
  upsert<C extends Colecao>(c: C, item: Item<C>): void;
  remover(c: Colecao, id: string): void;
  setParametros(p: Partial<Parametros>): void;
  setFazenda(f: Dados['fazenda']): void;
  substituir(d: Dados): void;
}

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children, repo = repositorioLocal }: { children: ReactNode; repo?: Repositorio }) {
  const [dados, setDados] = useState<Dados>(() => repo.carregar() ?? dadosDemo());

  useEffect(() => repo.salvar(dados), [dados, repo]);

  const upsert = useCallback(<C extends Colecao>(c: C, item: Item<C>) => {
    setDados((d) => {
      const lista = d[c] as Item<C>[];
      const i = lista.findIndex((x) => x.id === item.id);
      const nova = i >= 0 ? lista.map((x, k) => (k === i ? item : x)) : [...lista, item];
      return { ...d, [c]: nova };
    });
  }, []);

  // Exclusão em cascata: nada de registros órfãos apontando para IDs que não existem.
  const remover = useCallback((c: Colecao, id: string) => {
    setDados((d) => {
      const n: Dados = { ...d, [c]: (d[c] as { id: string }[]).filter((x) => x.id !== id) };
      if (c === 'lotes') {
        n.pesagens = d.pesagens.filter((x) => x.loteId !== id);
        n.ajustes = d.ajustes.filter((x) => x.loteId !== id);
        n.ocupacoes = d.ocupacoes.filter((x) => x.loteId !== id);
        n.logsLotes = d.logsLotes.filter((x) => x.loteId !== id);
        n.alocacoesAnimais = d.alocacoesAnimais.filter((x) => x.loteId !== id);
        n.planejamentos = d.planejamentos.filter((x) => x.loteId !== id);
        n.eventos = d.eventos.filter((x) => x.loteId !== id);
      }
      if (c === 'animais') {
        n.alocacoesAnimais = d.alocacoesAnimais.filter((x) => x.animalId !== id);
        n.pesagensAnimais = d.pesagensAnimais.filter((x) => x.animalId !== id);
      }
      if (c === 'itensEstoque') n.movEstoque = d.movEstoque.filter((x) => x.itemId !== id);
      if (c === 'fornecimentos' || c === 'batidas') {
        const tipo = c === 'fornecimentos' ? 'fornecimento' : 'batida';
        n.movEstoque = d.movEstoque.filter((x) => !(x.origem?.tipo === tipo && x.origem.id === id));
      }
      if (c === 'pastos') {
        n.avaliacoes = d.avaliacoes.filter((x) => x.pastoId !== id);
        const fornRemovidos = new Set(d.fornecimentos.filter((x) => x.pastoId === id).map((x) => x.id));
        n.fornecimentos = d.fornecimentos.filter((x) => x.pastoId !== id);
        n.movEstoque = d.movEstoque.filter((x) => !(x.origem?.tipo === 'fornecimento' && fornRemovidos.has(x.origem.id)));
        n.ocupacoes = d.ocupacoes.filter((x) => x.pastoId !== id);
      }
      if (c === 'suplementos') {
        n.fornecimentos = d.fornecimentos.filter((x) => x.suplementoId !== id);
        n.logsSuplementos = d.logsSuplementos.filter((x) => x.suplementoId !== id);
      }
      return n;
    });
  }, []);

  const value = useMemo<Store>(
    () => ({
      dados,
      upsert,
      remover,
      setParametros: (p) => setDados((d) => ({ ...d, parametros: { ...d.parametros, ...p } })),
      setFazenda: (f) => setDados((d) => ({ ...d, fazenda: f })),
      substituir: (nd) => setDados(nd),
    }),
    [dados, upsert, remover],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore fora do StoreProvider');
  return s;
}
