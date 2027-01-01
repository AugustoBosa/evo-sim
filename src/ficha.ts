// O cérebro da criatura escolhida, ao vivo: sentidos à esquerda, neurônios no meio, ações à direita.
import { ACOES, internos, type Ligacao, nomeNeuronio, NN, NS } from './cerebro';
import { t } from './idioma';
import { num, svg } from './ui';

const nome = (k: number) => (k >= NN ? t('Neurônio {0}', k - NN + 1) : t(nomeNeuronio(k)));
export function diagrama(c: Ligacao[]) {
  const usados = [...new Set(c.flatMap(([a, b]) => [a, b]))], sentidos = usados.filter((k) => k < NS).sort((a, b) => a - b), meio = internos(c), acoes = ACOES.map((_, k) => NS + k);
  const linhas = Math.max(sentidos.length, meio.length, acoes.length), P = 26, A = linhas * P + 8, W = 330, lugar = new Map<number, [number, number]>();
  const coluna = (l: number[], x: number) => l.forEach((k, i) => lugar.set(k, [x, ((i + 0.5) * A) / l.length]));
  coluna(sentidos, 142); coluna(meio, 194); coluna(acoes, 246);
  const fios = c.map(([de, para, p]) => {
    const [x, y] = lugar.get(de)!, [u, v] = lugar.get(para)!, volta = u <= x ? 26 : 0, d = de === para ? `M${x} ${y - 5} c-16 -20 16 -20 0 0` : `M${x} ${y} C${x + 26 + volta} ${y - volta} ${u - 26 - volta} ${v - volta} ${u} ${v}`;
    return svg('path', { d, class: p < 0 ? 'fio freia' : 'fio aciona', 'stroke-width': 0.8 + Math.min(4, Math.abs(p)) }, svg('title', {}, `${nome(de)} → ${nome(para)}: ${num(p, 1)}`));
  });
  const nos = new Map(usados.concat(acoes).map((k) => { const [x, y] = lugar.get(k)!; return [k, svg('circle', { cx: x, cy: y, r: 6, class: 'neuronio' }, svg('title', {}, nome(k)))]; }));
  const textos = [...sentidos.map((k) => [k, 'end', -11] as const), ...acoes.map((k) => [k, 'start', 11] as const)].map(([k, ancora, dx]) => { const [x, y] = lugar.get(k)!; return svg('text', { x: x + dx, y: y + 4, 'text-anchor': ancora }, t(nomeNeuronio(k).replace('Soltar feromônio', 'Feromônio'))); });
  const desenho = svg('svg', { viewBox: `0 0 ${W} ${A}`, class: 'cerebro', style: `aspect-ratio:${W}/${A}`, role: 'img', 'aria-label': t('Cérebro com {0} ligações: {1}', c.length, c.map(([a, b]) => `${nome(a)} → ${nome(b)}`).join('; ')) }, ...fios, ...nos.values(), ...textos);
  // brilho = quanto cada neurônio está ativo e quanto passa em cada ligação agora
  return { desenho, acender(v: Float32Array) {
    c.forEach(([de, , p], k) => { fios[k].setAttribute('stroke-opacity', String(0.15 + 0.85 * Math.min(1, Math.abs(v[de] * p)))); });
    for (const [k, n] of nos) { n.setAttribute('fill', v[k] < 0 ? '#e0605c' : '#a5dc62'); n.setAttribute('fill-opacity', String(0.08 + 0.92 * Math.min(1, Math.abs(v[k])))); }
  } };
}
