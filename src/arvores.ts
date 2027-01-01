// Duas árvores: a das espécies, no tempo, e a da família de uma criatura.
import { type Genes, ORGAOS } from './corpo';
import { t } from './idioma';
import type { Eco } from './eco';
import type { Especie } from './historia';
import { el, type Filho, minutos, num, svg } from './ui';

const MORTE = ['', 'de fome', 'de velhice', 'caçada', 'envenenada', 'num desastre'];
export const corDe = (g: Genes) => `oklch(${Math.max(0.6, g.claro)} ${Math.max(0.05, g.cor)} ${g.matiz * 360})`;

export function criarArvores(retratar: (g: Genes) => HTMLCanvasElement, acompanhar: (id: number) => void) {
  const corpo = el('div', { className: 'arvore' }), detalhe = el('div', { className: 'detalhe' }), zoom = el<HTMLInputElement>('input', { type: 'range', min: '1', max: '6', step: '0.25', value: '1' }), quantas = el<HTMLSelectElement>('select', {}, ...[12, 30, 80].map((n) => el('option', { value: String(n) }, t('As {0} maiores', n))));
  const titulo = el('h1', {}), controles = el('div', { className: 'par' }, el('label', {}, 'Esticar o tempo', zoom), el('label', {}, 'Mostrar', quantas)), dlg = el<HTMLDialogElement>('dialog', { className: 'arvores' });
  const abas = ['Espécies', 'Família'].map((n, k) => el('button', { onclick: () => { modo = k; desenhar(); } }, n));
  dlg.setAttribute('aria-label', t('Árvores genealógicas'));
  dlg.append(el('header', {}, titulo, el('nav', {}, ...abas), controles, el('button', { onclick: () => dlg.close() }, 'Fechar')), corpo, detalhe);
  let eco: Eco, modo = 0, quem = 0, aberta: Especie | null = null;
  quantas.value = '30';
  zoom.oninput = quantas.onchange = () => desenhar();
  const segura = (id: number) => { if (quem) eco.historia.soltar(quem); quem = eco.historia.segurar(id) ? id : 0; return id; };
  let foco = 0; // a criatura no centro da família, mesmo sem genoma guardado

  function detalhar(e: Especie | null) {
    aberta = e;
    if (!e) { detalhe.replaceChildren(); return; }
    const mae = eco.historia.especies[e.mae], viva = eco.lugares.find((s) => s && eco.historia.especie[s.id] === e.id), tem = ORGAOS.filter(([, x]) => x(e.ref)).map(([q]) => t(q).toLowerCase());
    detalhe.replaceChildren(retratar(e.ref), el('div', {}, el('h2', {}, e.nome),
      el('p', {}, [mae ? t('Surgiu aos {0}, de {1}.', minutos(e.nasceu / 60), mae.nome) : t('Surgiu aos {0}.', minutos(e.nasceu / 60)), e.vivas ? t('{0} vivas agora; no auge, {1}.', num(e.vivas), num(e.pico)) : t('Extinta aos {0}; no auge, {1}.', minutos(e.fim / 60), num(e.pico)), t('Ao todo, {0} nasceram.', num(e.total))].join(' ')),
      el('p', {}, tem.length ? t('Tem: {0}.', tem.join(', ')) : 'Uma célula simples.'), ...(viva ? [el('button', { className: 'forte', onclick: () => { dlg.close(); acompanhar(viva.id); } }, 'Acompanhar uma viva')] : [])));
  }
  function especies() {
    const h = eco.historia, lista = h.arvore(+quantas.value), agora = Math.max(1, eco.b.passo), L = Math.max(320, corpo.clientWidth - 250) * +zoom.value, P = 62, x = (p: number) => 8 + (p / agora) * L, linha = new Map(lista.map((q, k) => [q.e.id, k])), maior = Math.max(...lista.map((q) => q.e.pico));
    titulo.textContent = t('Árvore das espécies: {0} vivas, {1} ao todo', num(h.especies.filter((e) => e.vivas).length), num(h.especies.length));
    const fundo = svg('svg', { width: L + 250, height: lista.length * P + 34, 'aria-hidden': 'true' });
    const passos = [1, 2, 5, 10, 20, 50, 100, 200, 500].find((m) => (m * 3600 * L) / agora > 70) ?? 1000;
    for (let m = 0; m * 3600 <= agora; m += passos) fundo.append(svg('path', { d: `M${x(m * 3600)} 22V${lista.length * P + 34}`, class: 'tempo' }), svg('text', { x: x(m * 3600) + 3, y: 14 }, `${m} min`));
    const botoes = lista.map((q, k) => {
      const { e } = q, y = 34 + k * P + 50, cor = corDe(e.ref), alt = (v: number) => (v ? 1 + 8 * Math.sqrt(v / maior) : 0), fim = e.vivas ? agora : e.fim;
      const pts = [[e.nasceu, 1], ...e.hist.filter(([p]) => p > e.nasceu && p < fim), [fim, e.vivas]] as [number, number][];
      if (q.mae >= 0) fundo.append(svg('path', { d: `M${x(e.nasceu)} ${34 + linha.get(q.mae)! * P + 50}V${y}`, class: 'ramo' }));
      fundo.append(svg('path', { d: `M${pts.map(([p, v]) => `${x(p).toFixed(1)} ${(y - alt(v)).toFixed(1)}`).join('L')}L${[...pts].reverse().map(([p, v]) => `${x(p).toFixed(1)} ${(y + alt(v) * 0.4).toFixed(1)}`).join('L')}Z`, fill: cor, 'fill-opacity': e.vivas ? 0.95 : 0.45 }));
      const novo = [...q.surgiu.map((s) => `+ ${t(s)}`), ...q.perdeu.map((s) => `− ${t(s)}`)], b = el('button', { className: e.vivas ? 'especie' : 'especie extinta', style: `left:${x(e.nasceu)}px;top:${34 + k * P}px`, onclick: () => detalhar(e) }, retratar(e.ref), el('span', {}, el('b', {}, e.nome), ` ${e.vivas ? t('{0} vivas', num(e.vivas)) : t('extinta')}`, el('small', {}, novo.slice(0, 3).join('  ') + (novo.length > 3 ? `  ${t('e mais {0}', novo.length - 3)}` : ''))));
      return b;
    });
    const area = el('div', { className: 'linhas', style: `width:${L + 250}px;height:${lista.length * P + 34}px` }, fundo, ...botoes);
    const { scrollLeft, scrollTop } = corpo;
    corpo.replaceChildren(area); corpo.scrollLeft = scrollLeft; corpo.scrollTop = scrollTop;
    if (!aberta) detalhar(lista.reduce((a, b) => (b.e.vivas > a.e.vivas ? b : a)).e); else detalhar(aberta);
  }
  function familia() {
    const h = eco.historia;
    detalhe.replaceChildren();
    if (!foco) { titulo.textContent = t('Família'); corpo.replaceChildren(el('p', { className: 'vazio' }, 'Escolha uma criatura no mundo para ver a família dela.')); return; }
    titulo.textContent = t('Família da criatura {0}', foco);
    const acima: number[] = []; for (let m = h.mae[foco]; m && acima.length < 4; m = h.mae[m]) acima.push(m);
    const no = (id: number) => {
      const g = h.genomas.get(id), viva = h.viva(id), f = h.filhas(id).length, vida = ((viva ? eco.b.passo : h.morreu[id]) - h.nasceu[id]) / 60;
      const b = el('button', { className: `pessoa${acima.includes(id) ? ' antes' : ''}${id === foco ? ' foco' : ''}${viva ? '' : ' extinta'}`, onclick: () => { foco = segura(id); desenhar(); } }, g ? retratar(g) : el('div', { className: 'retrato sem', title: t('Sem descendente vivo: o corpo dela não foi guardado') }, '?'),
        el('b', {}, `${id}`), el('span', {}, h.especies[h.especie[id]].nome), el('small', {}, viva ? t('viva há {0}', minutos(vida)) : t('morreu {0}, {1}', t(MORTE[h.motivo[id]]), minutos(vida))), el('small', {}, f === 1 ? '1 filha' : t('{0} filhas', num(f))));
      b.dataset.id = String(id); return b;
    };
    const MAX = 8, fila = (nome: string, ids: number[], total = ids.length): Filho[] => (ids.length ? [el('section', { className: ids.length === 1 && acima.includes(ids[0]) ? 'so' : '' }, el('h2', {}, nome), el('div', { className: 'fila' }, ...ids.slice(0, MAX).map(no), ...(total > MAX ? [el('p', {}, t('e mais {0}', num(total - MAX)))] : [])))] : []);
    const NOMES = ['Mãe', 'Avó', 'Bisavó', 'Trisavó'], vivasAntes = (l: number[]) => [...l].sort((a, b) => +h.viva(b) - +h.viva(a) || h.filhas(b).length - h.filhas(a).length), irmas = h.mae[foco] ? h.filhas(h.mae[foco]).filter((k) => k !== foco) : [], filhas = vivasAntes(h.filhas(foco)), netas = vivasAntes(filhas.slice(0, MAX).flatMap((k) => h.filhas(k)));
    let raiz = foco; while (h.mae[raiz]) raiz = h.mae[raiz];
    const area = el('div', { className: 'familia' }, ...(raiz !== foco ? [el('button', { onclick: () => { foco = segura(raiz); desenhar(); } }, t('Ir à primeira ancestral, {0} gerações antes', num(h.geracao[foco])))] : []),
      ...acima.map((id, k) => fila(NOMES[k], [id])).reverse().flat(), ...fila(irmas.length ? 'Ela e as irmãs' : 'Ela', [foco, ...vivasAntes(irmas)]), ...fila('Filhas', filhas), ...fila('Netas', netas),
      el('p', { className: 'legenda' }, '“?” é quem morreu sem deixar descendente vivo: a história fica, o corpo não.'),
      ...(h.viva(foco) ? [el('button', { className: 'forte', onclick: () => { dlg.close(); acompanhar(foco); } }, 'Acompanhar no mundo')] : []));
    corpo.replaceChildren(area);
    // liga cada uma à mãe
    const caixa = area.getBoundingClientRect(), fios = svg('svg', { class: 'fios', width: area.scrollWidth, height: area.scrollHeight, 'aria-hidden': 'true' }), onde = new Map([...area.querySelectorAll<HTMLElement>('.pessoa')].map((b) => [+b.dataset.id!, b.getBoundingClientRect()]));
    for (const [id, r] of onde) { const m = onde.get(h.mae[id]); if (m) { const x = r.x + r.width / 2 - caixa.x, y = r.y - caixa.y, u = m.x + m.width / 2 - caixa.x, v = m.bottom - caixa.y; fios.append(svg('path', { d: `M${u} ${v}C${u} ${(v + y) / 2} ${x} ${(v + y) / 2} ${x} ${y}`, class: 'ramo' })); } }
    area.prepend(fios);
    area.querySelector('.foco')?.scrollIntoView({ block: 'center', inline: 'center' });
  }
  function desenhar() {
    abas.forEach((b, k) => b.setAttribute('aria-pressed', String(k === modo)));
    controles.hidden = modo === 1;
    if (modo) familia(); else especies();
  }
  dlg.onclose = () => { if (quem) { eco.historia.soltar(quem); quem = 0; } corpo.replaceChildren(); };
  return { dlg, abrir(e: Eco, id = 0, qual = 0) { eco = e; modo = qual; aberta = null; foco = id; if (id) segura(id); dlg.showModal(); desenhar(); } };
}
