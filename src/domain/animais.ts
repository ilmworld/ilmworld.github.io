import { diasEntre } from './datas';
import { consumoPorCabecaNaJanela } from './economia';
import type { AlocacaoAnimal, Animal, Dados, ISODate } from './types';

export function alocacaoNaData(animalId: string, alocacoes: AlocacaoAnimal[], data: ISODate): AlocacaoAnimal | undefined {
  return alocacoes.find((a) => a.animalId === animalId && a.inicio <= data && (!a.fim || a.fim > data));
}

export function animaisDoLote(loteId: string, d: Pick<Dados, 'animais' | 'alocacoesAnimais'>, data: ISODate): Animal[] {
  const ids = new Set(d.alocacoesAnimais.filter((a) => a.loteId === loteId && a.inicio <= data && (!a.fim || a.fim > data)).map((a) => a.animalId));
  return d.animais.filter((a) => ids.has(a.id) && a.situacao === 'ativo');
}

export function idadeMeses(nascimento: string | undefined, data: ISODate): number | null {
  if (!nascimento) return null;
  const [y, m] = nascimento.split('-').map(Number);
  const [yy, mm] = data.split('-').map(Number);
  if (!y || !m || !yy || !mm) return null;
  return (yy - y) * 12 + (mm - m);
}

export function categoriaAnimal(sexo: Animal['sexo'], idade: number | null): string {
  if (idade === null) return sexo === 'M' ? 'Macho' : 'Fêmea';
  if (sexo === 'M') return idade < 12 ? 'Bezerro' : idade <= 24 ? 'Garrote' : 'Boi';
  return idade < 12 ? 'Bezerra' : idade <= 24 ? 'Novilha' : 'Vaca';
}

export interface PontoAnimal { data: ISODate; peso: number }

export function seriePesosAnimal(a: Animal, d: Pick<Dados, 'pesagensAnimais'>): PontoAnimal[] {
  return [
    { data: a.dataEntrada, peso: a.pesoInicialKg },
    ...d.pesagensAnimais.filter((p) => p.animalId === a.id && p.data >= a.dataEntrada).sort((x, y) => x.data.localeCompare(y.data)).map((p) => ({ data: p.data, peso: p.pesoKg })),
  ];
}

/** GMD individual (regressão sobre entrada + pesagens). */
export function gmdAnimal(a: Animal, d: Pick<Dados, 'pesagensAnimais'>): number | null {
  const pts = seriePesosAnimal(a, d);
  if (pts.length < 2) return null;
  const xs = pts.map((p) => diasEntre(a.dataEntrada, p.data));
  const mx = xs.reduce((s, x) => s + x, 0) / xs.length;
  const my = pts.reduce((s, p) => s + p.peso, 0) / pts.length;
  let num = 0, den = 0;
  pts.forEach((p, i) => { num += (xs[i]! - mx) * (p.peso - my); den += (xs[i]! - mx) ** 2; });
  return den > 0 ? num / den : null;
}

export function ultimoPesoAnimal(a: Animal, d: Pick<Dados, 'pesagensAnimais'>): PontoAnimal {
  const pts = seriePesosAnimal(a, d);
  return pts[pts.length - 1]!;
}

export interface LinhaTrajetoria {
  loteId: string;
  loteNome: string;
  pastoNome: string;
  inicio: ISODate;
  fim?: ISODate;
  dias: number;
  suplementos: string[];
  consumoKg: number;
  custo: number;
}

/** Trajetória do animal: cada trecho (lote × pasto) com dias, suplemento consumido e custo. */
export function trajetoriaAnimal(a: Animal, d: Dados, hojeISO: ISODate): LinhaTrajetoria[] {
  const linhas: LinhaTrajetoria[] = [];
  const alocs = d.alocacoesAnimais.filter((x) => x.animalId === a.id).sort((x, y) => x.inicio.localeCompare(y.inicio));
  for (const al of alocs) {
    const lote = d.lotes.find((l) => l.id === al.loteId);
    if (!lote) continue;
    const fimAl = al.fim ?? hojeISO;
    const ocs = d.ocupacoes.filter((o) => o.loteId === lote.id && o.inicio < fimAl && (!o.fim || o.fim > al.inicio)).sort((x, y) => x.inicio.localeCompare(y.inicio));
    const trechos = ocs.length ? ocs : [{ pastoId: '', inicio: al.inicio, fim: al.fim }];
    for (const oc of trechos) {
      const ini = oc.inicio > al.inicio ? oc.inicio : al.inicio;
      const fim = (oc.fim ?? hojeISO) < fimAl ? (oc.fim ?? hojeISO) : fimAl;
      if (fim < ini) continue;
      const c = consumoPorCabecaNaJanela(lote, d, ini, fim, hojeISO);
      linhas.push({
        loteId: lote.id,
        loteNome: lote.nome,
        pastoNome: d.pastos.find((p) => p.id === oc.pastoId)?.nome ?? '—',
        inicio: ini,
        fim: fim === hojeISO && !al.fim && !oc.fim ? undefined : fim,
        dias: diasEntre(ini, fim),
        suplementos: [...c.suplementoIds].map((id) => d.suplementos.find((s) => s.id === id)?.nome ?? '?'),
        consumoKg: c.kgMN,
        custo: c.custo,
      });
    }
  }
  return linhas;
}
