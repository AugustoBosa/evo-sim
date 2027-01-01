// Criaturas guardadas pela pessoa. Ficam no navegador e valem em qualquer mundo.
import { completar, type Genes } from './corpo';

export interface Guardada { id: number; nome: string; geracao: number; g: Genes }
const CHAVE = 'evo-sim:criaturas', MAX = 40; // a chave da primeira versão era outra: os corpos de lá não servem aqui

export function lerColecao(): Guardada[] { try { const l: Guardada[] = JSON.parse(localStorage.getItem(CHAVE) ?? '[]'); l.forEach((c) => completar(c.g)); return l; } catch { return []; } }
const gravar = (l: Guardada[]) => localStorage.setItem(CHAVE, JSON.stringify(l));
// lança erro se passar do teto ou se o navegador não deixar gravar
export function guardarCriatura(nome: string, geracao: number, g: Genes) {
  const l = lerColecao();
  if (l.length >= MAX) throw new Error('cheia');
  gravar([{ id: Math.max(Date.now(), ...l.map((c) => c.id + 1)), nome, geracao, g }, ...l]);
}
export const esquecerCriatura = (id: number) => gravar(lerColecao().filter((c) => c.id !== id));
