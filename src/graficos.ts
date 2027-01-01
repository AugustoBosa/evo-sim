// Gráficos do mundo ao longo do tempo, a partir das amostras de `eco.serie`: população, mortes e órgãos.
import { ORGAOS } from './corpo';
import { type Eco, MORTES } from './eco';
import { t } from './idioma';
import { el, minutos, num, svg } from './ui';

interface Serie { nome: string; cor: string; v: number[] }
const NOME = { fome: 'Fome', velhice: 'Velhice', caca: 'Caça', veneno: 'Veneno', desastre: 'Desastre' } as Record<string, string>;
const CORES = ['#3987e5', '#d95926', '#199e70', '#c98500', '#9085e9']; // conferidas para daltônicos sobre o fundo da janela
const CAUSAS = MORTES.slice(1), ORGAO0 = 2 + CAUSAS.length;
const teto = (v: number) => { const p = 10 ** Math.floor(Math.log10(v)); return [1, 2, 5, 10].find((k) => k * p >= v)! * p; };

// Linhas no tempo, com a leitura exata sob o mouse, o dedo ou as setas do teclado, e a tabela dos mesmos números
function grafico(titulo: string, series: Serie[], tempos: number[], L: number, A: number, mostra: (v: number) => string, maximo = 0) {
  const M = { e: 46, d: 10, c: 8, b: 20 }, de = tempos[0], ate = Math.max(tempos.at(-1)!, de + 1), alto = maximo || teto(Math.max(1, ...series.flatMap((s) => s.v)));
  const x = (p: number) => M.e + ((p - de) / (ate - de)) * (L - M.e - M.d), y = (v: number) => A - M.b - (v / alto) * (A - M.c - M.b);
  const desenho = svg('svg', { width: L, height: A, class: 'grafico', tabindex: 0, role: 'img', 'aria-label': t('{0}: de {1} a {2}', t(titulo), minutos(de / 60), minutos(ate / 60)) });
  for (const v of [0, alto / 2, alto]) desenho.append(svg('path', { d: `M${M.e} ${y(v)}H${L - M.d}`, class: 'tempo' }), svg('text', { x: M.e - 6, y: y(v) + 4, 'text-anchor': 'end' }, mostra(v)));
  const passos = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000].find((m) => (m * 3600 * (L - M.e)) / (ate - de) > 64) ?? 10000;
  for (let m = Math.ceil(de / 3600 / passos) * passos; m * 3600 <= ate; m += passos) desenho.append(svg('text', { x: Math.min(x(m * 3600), L - 24), y: A - 4, 'text-anchor': 'middle' }, `${m} min`));
  for (const s of series) desenho.append(svg('path', { d: `M${s.v.map((v, k) => `${x(tempos[k]).toFixed(1)} ${y(v).toFixed(1)}`).join('L')}`, stroke: s.cor, class: 'linha' }));
  const fio = svg('path', { class: 'fio-tempo' }), leitura = el('div', { className: 'leitura', hidden: true });
  desenho.append(fio);
  let em = tempos.length - 1;
  const ler = (k: number) => {
    em = Math.min(tempos.length - 1, Math.max(0, k));
    const px = x(tempos[em]);
    fio.setAttribute('d', `M${px} ${M.c}V${A - M.b}`);
    leitura.hidden = false;
    leitura.replaceChildren(el('small', {}, minutos(tempos[em] / 60)), ...series.map((s) => el('span', { style: `--c:${s.cor}` }, el('b', {}, mostra(s.v[em])), ...(series.length > 1 ? [` ${t(s.nome)}`] : []))));
    leitura.style.left = `${Math.min(px + 10, L - leitura.offsetWidth - 4)}px`;
  };
  const sair = () => { fio.setAttribute('d', ''); leitura.hidden = true; };
  desenho.addEventListener('pointermove', (e) => { const p = de + (((e as PointerEvent).clientX - desenho.getBoundingClientRect().left - M.e) / (L - M.e - M.d)) * (ate - de); ler(tempos.reduce((m, v, k) => (Math.abs(v - p) < Math.abs(tempos[m] - p) ? k : m), 0)); });
  desenho.addEventListener('pointerleave', sair); desenho.addEventListener('blur', sair); desenho.addEventListener('focus', () => ler(em));
  desenho.addEventListener('keydown', (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[(e as KeyboardEvent).key]; if (d) { e.preventDefault(); ler(em + d); } });
  const tabela = el<HTMLDetailsElement>('details', {}, el('summary', {}, 'Ver em tabela'));
  tabela.ontoggle = () => {
    if (!tabela.open || tabela.children.length > 1) return;
    const cada = Math.ceil(tempos.length / 12), linhas = tempos.map((_, k) => k).filter((k) => (tempos.length - 1 - k) % cada === 0);
    tabela.append(el('table', {}, el('tr', {}, el('th', {}, 'Tempo'), ...series.map((s) => el('th', {}, s.nome))), ...linhas.map((k) => el('tr', {}, el('td', {}, minutos(tempos[k] / 60)), ...series.map((s) => el('td', {}, mostra(s.v[k])))))));
  };
  return el('section', {}, el('h2', {}, titulo), ...(series.length > 1 ? [el('ul', {}, ...series.map((s) => el('li', { style: `--c:${s.cor}` }, s.nome)))] : []), el('div', { className: 'quadro' }, desenho as unknown as Node, leitura), tabela);
}

export function criarGraficos() {
  const corpo = el('div', { className: 'graficos' }), dlg = el<HTMLDialogElement>('dialog', { className: 'arvores' }, el('header', {}, el('h1', {}, 'Gráficos do mundo'), el('button', { onclick: () => dlg.close() }, 'Fechar')), corpo);
  dlg.setAttribute('aria-label', t('Gráficos do mundo'));
  let eco: Eco, feito = -1;
  function desenhar() {
    const s = eco.serie, tempos = s.map((q) => q[0]);
    feito = tempos.at(-1) ?? 0;
    if (s.length < 3) { corpo.replaceChildren(el('p', { className: 'vazio' }, 'Ainda não há o que mostrar. O mundo anota os números a cada 10 segundos: volte daqui a pouco.')); return; }
    const L = Math.max(280, corpo.clientWidth - 32), porLinha = Math.max(1, Math.floor(L / 300)), l = Math.floor((L - (porLinha - 1) * 20) / porLinha), inteiro = (v: number) => num(v), pct = (v: number) => `${num(v * 100)}%`;
    // as amostras guardam o total de mortes: por minuto, é a diferença entre uma e a seguinte
    const ritmo = CAUSAS.map((q, k) => ({ nome: NOME[q], cor: CORES[k], v: s.slice(1).map((a, i) => Math.max(0, ((a[2 + k] - s[i][2 + k]) * 3600) / (a[0] - s[i][0]))) })).filter((q) => q.v.some((v) => v > 0));
    const orgaos = ORGAOS.map(([nome], k) => ({ nome, cor: '#3987e5', v: s.map((a) => a[ORGAO0 + k] / Math.max(1, a[1])) })).filter((q) => q.v.some((v) => v > 0)).sort((a, b) => b.v.at(-1)! - a.v.at(-1)!);
    corpo.replaceChildren(grafico('Criaturas vivas', [{ nome: 'Vivas', cor: '#3987e5', v: s.map((a) => a[1]) }], tempos, L, 200, inteiro),
      ...(ritmo.length ? [grafico('Mortes por minuto', ritmo, tempos.slice(1), L, 200, inteiro)] : []),
      el('h2', {}, 'Parte das vivas com cada órgão'),
      orgaos.length ? el('div', { className: 'miudos', style: `grid-template-columns:repeat(${porLinha},${l}px)` }, ...orgaos.map((o) => grafico(o.nome, [o], tempos, l, 110, pct, 1))) : el('p', {}, 'Nada ainda: todas são quase iguais à primeira célula.'));
  }
  addEventListener('resize', () => { if (dlg.open) desenhar(); });
  dlg.onclose = () => corpo.replaceChildren();
  return {
    dlg, abrir(e: Eco) { eco = e; dlg.showModal(); desenhar(); },
    // chegou amostra nova; quem está lendo um número ou uma tabela não perde o lugar
    atualizar() { if (dlg.open && eco.serie.at(-1)?.[0] !== feito && !corpo.matches(':hover, :focus-within') && !corpo.querySelector('details[open]')) desenhar(); },
  };
}
