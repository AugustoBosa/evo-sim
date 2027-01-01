import { local, t } from './idioma';
// Texto passado a `el`, `svg` e `barra` já sai no idioma da vez; frase com número no meio usa `t` na chamada.
export type Filho = Node | string;
const traduz = (f: Filho[]) => f.map((x) => (typeof x === 'string' ? t(x) : x));
export function el<T extends HTMLElement = HTMLElement>(tag: string, props: object = {}, ...filhos: Filho[]) { const e = Object.assign(document.createElement(tag), props) as unknown as T; e.append(...traduz(filhos)); return e; }
export function svg(tag: string, attrs: Record<string, string | number> = {}, ...filhos: Filho[]) { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); e.append(...traduz(filhos)); return e; }
export const num = (v: number, casas = 0) => v.toLocaleString(local(), { maximumFractionDigits: casas });
export const minutos = (s: number) => `${Math.floor(s / 60)} min ${String(Math.floor(s % 60)).padStart(2, '0')} s`;
export const barra = (nome: string, valor: string, partes: [string, number][]) => el('div', { className: 'barra' }, el('span', {}, nome), el('span', {}, valor), el('i', {}, ...partes.map(([c, v]) => el('b', { className: c, style: `width:${Math.min(100, 100 * v)}%` }))));
const NOMES = 'ba be bi bo bra dra du fe flo gru ga li lo ma me mu na ni no nu or pa pli quo ra ri ro sa se tri ta to u va ve vi xa xe zo zu'.split(' ');
export const nome = (rnd = Math.random) => { const n = Array.from({ length: 3 }, () => NOMES[Math.floor(rnd() * NOMES.length)]).join(''); return n[0].toUpperCase() + n.slice(1); };
