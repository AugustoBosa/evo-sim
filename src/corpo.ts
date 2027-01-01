// Corpo da v2: uma lista de números contínuos vira coluna, membros e pele.
// Todo bicho tem os mesmos genes. Mudança pequena no gene, mudança pequena no corpo: toda forma intermediária funciona.

import { abrirCerebro, custoCerebro, INSTINTO, internos, type Ligacao, ligar, mutarCerebro, orgaoDe, S, SENTIDOS, traduzirCerebro } from './cerebro';

export const NOS = 12; // nós da coluna
export const PARES = 4; // pares de membros
export const JUNTAS = 3; // juntas por membro, contando a ponta
export const NT = NOS + PARES * 2 * JUNTAS; // pontos por criatura na memória
export const RMAX = 1.6; // maior raio de um nó

export interface Membro {
  tam: number; // comprimento; 0 = não existe
  pos: number; // 0 = cabeça, 1 = cauda
  ang: number; // 0 = para a frente, π/2 = para o lado, π = para trás
  larg: number;
  rig: number; // 0 = mole (tentáculo), 1 = osso
  pe: number; // agarra o chão e anda
  nad: number; // ponta larga, de nadadeira
  pinca: number;
  curva: number; // dobra das juntas
  fase: number; // atraso em relação aos outros pares, em voltas
  torto: number; // gira o par inteiro: quebra o espelho entre os lados
  outro: number; // tamanho do segundo membro em relação ao primeiro; 0 = membro sem par
  bulbo: number; // ponta inchada
  visto: number; // olho na ponta
  galho: number; // acima de 0,5 nasce do membro anterior, e não da coluna
  cone: number; // 0 = afina para a ponta, 1 = engorda
  conta: number; // gomos ao longo do membro
}
export interface Genes {
  comp: number; // comprimento da coluna; 0 = uma célula redonda
  perfil: number[]; // raio em 6 pontos, da cabeça à cauda
  sust: number; // 0 mole, 0,5 cartilagem, 1 osso
  amp: number; // músculos da coluna: amplitude, ritmo e atraso entre juntas
  freq: number;
  atraso: number;
  cilios: number;
  flagelo: number; // comprimento
  membros: Membro[];
  olho: number; // grau, 0 a 4
  olhoLado: number; // 0 = na frente, 1 = nos lados
  olhoTam: number;
  olhoPares: number;
  boca: number;
  filtro: number;
  tromba: number;
  mand: number;
  bico: number;
  couro: number;
  escama: number;
  carapaca: number;
  espinho: number;
  matiz: number;
  matiz2: number;
  cor: number; // saturação
  claro: number;
  mancha: number;
  listra: number;
  enrola: number; // curva de repouso da coluna: de reto a caracol
  olhoPos: number; // 0 = cabeça, 1 = cauda
  lobos: number; // contorno ondulado, de liso a estrela
  nLobos: number;
  roda: number; // acima de 0,5 os membros se repetem em volta do corpo, sem lado esquerdo e direito
  bracos: number; // quantos, na roda
  gomo: number; // nós da coluna alternam grosso e fino, como contas
  olhar: number; // cor do branco do olho e forma da pupila: redonda, fenda, anel
  digAlga: number; // enzimas: a soma útil é limitada, então quem digere de tudo digere pior
  digFolha: number;
  digFruto: number;
  digCarne: number;
  digCarnica: number;
  intestino: number; // longo aproveita folha, mas é lento e ocupa espaço
  gordura: number; // reserva extra
  cria: number; // tamanho da filha ao nascer, em fração do corpo adulto
  faro: number; // graus de 0 a 4: quanto maior, mais longe e mais preciso
  ouvido: number;
  voz: number;
  fero: number; // glândula de feromônio
  feroTom: number; // qual dos três feromônios
  veneno: number; // passa na mordida e na pele de quem é mordido
  resist: number; // resistência a veneno
  verde: number; // pele que vive de luz, como folha
  feitio?: number; // numeração do cérebro: falta = antes dos sinais brutos; 2 = com 12 lugares internos; 3 = sem limite
  cerebro: Ligacao[];
}

type Faixa = [min: number, max: number, nome: string];
export const FAIXAS: Record<Exclude<keyof Genes, 'perfil' | 'membros' | 'cerebro' | 'feitio'>, Faixa> = {
  comp: [0, 11, 'Comprimento'], sust: [0, 1, 'Sustentação (mole → osso)'], amp: [0, 0.6, 'Força da onda'], freq: [0.3, 3, 'Ritmo'], atraso: [0, 1.4, 'Atraso da onda'],
  cilios: [0, 1, 'Cílios'], flagelo: [0, 5, 'Flagelo'], olho: [0, 4, 'Olho'], olhoLado: [0, 1, 'Olhos (frente → lados)'], olhoTam: [0.1, 0.6, 'Tamanho do olho'], olhoPares: [1, 3, 'Pares de olhos'],
  boca: [0, 1, 'Boca'], filtro: [0, 1, 'Filtro'], tromba: [0, 1, 'Tromba'], mand: [0, 1, 'Mandíbula'], bico: [0, 1, 'Bico'],
  couro: [0, 1, 'Couro'], escama: [0, 1, 'Escamas'], carapaca: [0, 1, 'Carapaça'], espinho: [0, 1, 'Espinhos'],
  matiz: [0, 1, 'Cor'], matiz2: [0, 1, 'Segunda cor'], cor: [0, 0.2, 'Saturação'], claro: [0.4, 0.85, 'Claridade'], mancha: [0, 1, 'Manchas'], listra: [0, 1, 'Listras'],
  enrola: [-6.2, 6.2, 'Corpo enrolado'], olhoPos: [0, 1, 'Olhos (cabeça → cauda)'], lobos: [0, 1, 'Lobos no contorno'], nLobos: [2, 9, 'Quantos lobos'],
  roda: [0, 1, 'Braços em roda'], bracos: [2, 8, 'Quantos braços na roda'], gomo: [0, 1, 'Corpo em contas'], olhar: [0, 1, 'Tipo de olho'],
  digAlga: [0, 1, 'Digere alga'], digFolha: [0, 1, 'Digere folha'], digFruto: [0, 1, 'Digere fruto'], digCarne: [0, 1, 'Digere carne'], digCarnica: [0, 1, 'Digere carniça'],
  intestino: [0, 1, 'Intestino (curto → longo)'], gordura: [0, 1, 'Gordura'], cria: [0.15, 0.45, 'Tamanho da filha'],
  faro: [0, 4, 'Faro'], ouvido: [0, 4, 'Ouvido'], voz: [0, 1, 'Voz'], fero: [0, 1, 'Glândula de feromônio'], feroTom: [0, 1, 'Qual feromônio'], veneno: [0, 1, 'Veneno'], resist: [0, 1, 'Resistência a veneno'], verde: [0, 1, 'Pele verde (vive de luz)'],
};
export const FAIXAS_MEMBRO: Record<keyof Membro, Faixa> = {
  tam: [0, 5, 'Tamanho'], pos: [0, 1, 'Lugar (cabeça → cauda)'], ang: [0, 3.1, 'Direção (frente → trás)'], larg: [0.08, 1, 'Largura'], rig: [0, 1, 'Rigidez (tentáculo → osso)'],
  pe: [0, 1, 'Pé'], nad: [0, 1, 'Nadadeira'], pinca: [0, 1, 'Pinça'], curva: [-0.9, 0.9, 'Dobra'], fase: [0, 1, 'Fase'],
  torto: [-1.6, 1.6, 'Torto'], outro: [0, 1, 'Tamanho do segundo'], bulbo: [0, 1, 'Bulbo na ponta'], visto: [0, 1, 'Olho na ponta'],
  galho: [0, 1, 'Nasce de outro membro'], cone: [0, 1, 'Engorda para a ponta'], conta: [0, 1, 'Gomos'],
};
export const ESCALARES = Object.keys(FAIXAS) as (keyof typeof FAIXAS)[];
export const DO_MEMBRO = Object.keys(FAIXAS_MEMBRO) as (keyof Membro)[];

const lim = (v: number, a: number, b: number) => Math.min(b, Math.max(a, Number.isFinite(v) ? v : a));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

// ---- corpo na memória da GPU: F números por criatura ----
export const F = 144;
export const L = { nos: 0, esp: 1, sust: 2, amp: 3, freq: 4, atraso: 5, cilios: 6, flagelo: 7, raio: 8, membro: 20, olho: 60, opaco: 78, alcance: 79, extra: 80, enrola: 96, olhoPos: 97, lobos: 98, nLobos: 99, dig: 100, intestino: 105, gordura: 106, cria: 107, adulto: 108, manut: 109, andar: 110, estomago: 111, faro: 112, ouvido: 113, voz: 114, fero: 115, feroTom: 116, veneno: 117, resist: 118, defesa: 119, mordida: 120, lento: 121, olhar: 122, roda: 123, novo: 124, luz: 140, tubo: 141, carne: 142, verde: 143 } as const;

const curva = (p: number[], t: number) => {
  // Catmull-Rom nos 6 pontos: perfil sem quina
  const x = lim(t, 0, 1) * (p.length - 1), i = Math.min(p.length - 2, Math.floor(x)), f = x - i, q = (k: number) => p[lim(i + k, 0, p.length - 1)];
  const [a, b, c, d] = [q(-1), q(0), q(1), q(2)];
  return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)));
};
const raioNo = (g: Genes, i: number, n: number) => lim(curva(g.perfil, n > 1 ? i / (n - 1) : 0) * (n > 1 ? (i % 2 ? 1 - 0.6 * lim(g.gomo, 0, 1) : 1 + 0.1 * lim(g.gomo, 0, 1)) : 1), 0.12, RMAX);
export const emRoda = (g: Genes) => g.roda > 0.5;
// Os pares de membros como o corpo os usa. Na roda, a lista de genes se repete até dar o número de braços, em ângulos iguais; galho não conta como braço.
export function postos(g: Genes): Membro[] {
  if (!emRoda(g)) return g.membros;
  const ha = g.membros.filter((e) => e.tam >= 0.1), r: Membro[] = [], N = Math.round(lim(g.bracos, 2, 8));
  for (let s = 0, falta = N; ha.length && s < PARES && falta > 0; s++) {
    const e = { ...ha[s % ha.length] };
    if (s && e.galho > 0.5) { r.push(e); continue; }
    r.push({ ...e, galho: 0, pos: ha[0].pos, outro: falta > 1 ? 1 : 0 });
    falta -= 2;
  }
  const bracos = r.filter((e) => e.galho <= 0.5), n = bracos.reduce((q, e) => q + 1 + e.outro, 0), volta = 2 * Math.PI;
  bracos.forEach((e, k) => { const a = (volta * 2 * k) / n, b = (volta * (2 * k + 1)) / n; e.torto = (a + b) / 2 + ha[0].ang; e.ang = (a - b) / 2; e.fase = (e.fase + (2 * k) / n) % 1; });
  return r;
}
export const contaNos = (comp: number) => (comp < 0.25 ? 1 : lim(Math.ceil(comp / 0.95) + 1, 2, NOS));

// ---- tamanho e gasto de energia. 5 mil unidades de energia = o corpo de uma criatura de massa 1 ----
export const ENERGIA_CORPO = 5000;
export function massa(g: Genes) {
  const n = contaNos(g.comp), esp = n > 1 ? g.comp / (n - 1) : 0, r = Array.from({ length: n }, (_, i) => raioNo(g, i, n));
  let m = (r[0] ** 2 + r[n - 1] ** 2) / 2;
  for (let i = 1; i < n; i++) m += (esp * (r[i] + r[i - 1])) / Math.PI;
  for (const e of postos(g)) m += (e.tam * 0.5 * (1 + e.outro) * (e.larg * (1 + 0.8 * e.cone) + e.nad * e.tam * 0.12)) / Math.PI + e.bulbo * (0.12 + e.larg) ** 2;
  return m;
}
// Energia que a pele verde tira da luz por passo, a pleno sol e sem sombra. Conta a superfície: braço em folha rende muito mais do que bola. Pele dura deixa passar menos luz.
export function deLuz(g: Genes) {
  const folhas = postos(g).reduce((s, e) => s + e.tam * (1 + e.outro) * (e.larg * (1 + 0.8 * e.cone) + e.nad * e.tam * 0.25), 0);
  return 1.25 * g.verde * (0.6 * massa(g) + folhas) ** 0.8 * (1 - 0.6 * Math.max(g.escama, g.carapaca));
}
// Corpo comprido tem tubo digestivo comprido, de 0 a 1: desfaz a comida mais depressa e aproveita folha sem precisar de intestino enrolado.
export const tubo = (g: Genes) => lim(g.comp / 5, 0, 1);
// O que o corpo adulto gasta por passo, parado, e o que cada parte pesa nessa conta. `andar` só conta em movimento.
// Regra: todo órgão custa cada vez mais conforme se desenvolve, para manter e para construir. Do meio ao máximo sai o dobro do que do zero ao meio.
const sobe = (v: number) => 1.3 * Math.max(0, v) ** 1.6;
export function gasto(g: Genes) {
  const m = massa(g), area = Math.sqrt(m), membros = postos(g), bracos = membros.reduce((s, e) => s + e.tam * (1 + e.outro) * (0.15 + e.larg + 0.2 * e.nad * e.tam) * (0.5 + e.rig * 0.5), 0), digere = g.digAlga + g.digFolha + g.digFruto + g.digCarne + g.digCarnica;
  const pontas = membros.reduce((s, e) => s + Math.min(1, e.tam) * (1 + e.outro) * (0.15 * sobe(e.pinca) + 0.06 * sobe(e.pe)), 0);
  const partes: Record<string, number> = {
    Corpo: 1.4 * m ** 0.75 * (1 + 0.3 * g.sust),
    Pele: area * (0.5 * sobe(g.couro) + 0.8 * sobe(g.escama) + 1.2 * sobe(g.carapaca) + 0.4 * sobe(g.espinho) + 0.5 * sobe(g.verde)),
    Olhos: 0.08 * (g.olho > 0.05 ? g.olho ** 1.6 : 0) * g.olhoTam * Math.round(g.olhoPares) + 0.2 * membros.reduce((s, e) => s + (e.visto > 0.3 ? 1 + e.outro : 0), 0) * Math.max(1, g.olho),
    Boca: 0.15 * sobe(g.boca) + 0.35 * sobe(g.filtro) + 0.3 * sobe(g.tromba) + 0.5 * sobe(g.mand) + 0.5 * sobe(g.bico),
    Digestão: area * (0.28 * digere ** 1.6 + 0.4 * sobe(g.intestino)),
    Membros: 0.2 * bracos + pontas,
    Faro: 0.12 * g.faro ** 1.6,
    Ouvido: 0.1 * g.ouvido ** 1.6,
    'Voz e feromônio': area * (0.25 * sobe(g.voz) + 0.25 * sobe(g.fero)),
    'Veneno e resistência': area * (0.9 * sobe(g.veneno) + 0.35 * sobe(g.resist)),
    Cérebro: custoCerebro(g.cerebro),
    'Cílios e flagelo': 0.3 * sobe(g.cilios) * area + 0.1 * g.flagelo ** 1.6,
  };
  const andar = 0.6 * g.cilios * area + 0.45 * g.flagelo * g.freq + 0.7 * g.amp * m * g.freq + 0.25 * bracos * g.freq, parado = Object.values(partes).reduce((s, v) => s + v, 0);
  // construir, em massa: o tamanho de corpo e braços já está em `massa`; os órgãos entram na proporção do que custam para manter
  return { partes, parado, andar, massa: m, construir: 0.15 * (parado - partes.Corpo - 0.2 * bracos) };
}
// quanto cada habilidade está desenvolvida, numa escala contínua: 0 = não tem, 1 = o máximo que os genes permitem
const ESCALAS = ['olho', 'faro', 'ouvido', 'voz', 'fero', 'cilios', 'flagelo', 'boca', 'filtro', 'tromba', 'mand', 'bico', 'intestino', 'gordura', 'verde', 'couro', 'escama', 'carapaca', 'espinho', 'veneno', 'resist'] as const;
export const graus = (g: Genes): [string, number][] => [...ESCALAS.map((c): [string, number] => [FAIXAS[c][2], g[c] / FAIXAS[c][1]])];

// `escala`: tamanho em relação ao adulto; a filhote é o mesmo corpo em miniatura
export function gravarCorpo(d: Float32Array, k: number, g: Genes, escala = 1) {
  const o = k * F, n = contaNos(g.comp), v = (c: keyof typeof FAIXAS) => lim(g[c], FAIXAS[c][0], FAIXAS[c][1]);
  d[o + L.nos] = n;
  d[o + L.esp] = n > 1 ? v('comp') / (n - 1) : 0;
  d.set([v('sust'), v('amp'), v('freq'), v('atraso'), v('cilios'), v('flagelo')], o + L.sust);
  let maior = 0;
  for (let i = 0; i < NOS; i++) {
    const r = raioNo(g, i, n);
    d[o + L.raio + i] = r;
    if (i < n) maior = Math.max(maior, r);
  }
  let longe = 0, galhos = 0;
  const membros = postos(g), roda = emRoda(g);
  for (let m = 0; m < PARES; m++) {
    const e = membros[m];
    // na roda, direção e torto já são ângulos de volta inteira
    DO_MEMBRO.forEach((c, q) => { d[o + (q < 10 ? L.membro + m * 10 + q : q < 14 ? L.extra + m * 4 + q - 10 : L.novo + m * 4 + q - 14)] = !e ? 0 : roda && (c === 'ang' || c === 'torto') ? e[c] : lim(e[c], FAIXAS_MEMBRO[c][0], FAIXAS_MEMBRO[c][1]); });
    galhos = (m && e && e.galho > 0.5 ? galhos : 0) + (e?.tam ?? 0);
    longe = Math.max(longe, galhos);
  }
  d.set([v('olho'), v('olhoLado'), v('olhoTam'), Math.round(v('olhoPares')), v('boca'), v('filtro'), v('tromba'), v('mand'), v('bico'), v('couro'), v('escama'), v('carapaca'), v('espinho'), v('matiz'), v('matiz2'), v('cor'), v('claro'), v('mancha')], o + L.olho);
  // a listra divide o lugar com a opacidade: parte inteira = listra em centésimos
  const opaco = lim(Math.max(v('couro'), v('escama'), v('carapaca')) * 1.15, 0, 0.999);
  d[o + L.opaco] = Math.round(v('listra') * 100) + opaco;
  d.set([v('enrola'), v('olhoPos'), v('lobos'), v('nLobos')], o + L.enrola);
  d.set([v('olhar'), roda ? 1 : 0], o + L.olhar);
  d[o + L.alcance] = v('comp') / 2 + maior + longe;
  const e = gasto(g);
  d.set([v('digAlga'), v('digFolha'), v('digFruto'), v('digCarne'), v('digCarnica'), v('intestino'), v('gordura'), v('cria'), (e.massa + e.construir) * ENERGIA_CORPO, e.parado, e.andar, 3000 * e.massa * Math.max(0.1, 1 + 0.5 * v('boca') - 0.35 * v('intestino') - 0.25 * v('gordura') - 0.15 * v('veneno') - 0.4 * v('verde') - 0.4 * 0.3 * custoCerebro(g.cerebro)),
    v('faro'), v('ouvido'), v('voz'), v('fero'), v('feroTom'), v('veneno'), v('resist'),
    1 + 1.5 * v('couro') + 3 * v('escama') + 6 * v('carapaca'), // quanto a pele divide a mordida
    0.12 + 1.2 * v('mand') + 0.9 * v('bico') + 0.3 * v('tromba') + 0.4 * Math.min(2, membros.reduce((s, e) => s + (e.tam > 0.3 ? e.pinca : 0), 0)),
    1 / (1 + 0.12 * v('couro') + 0.25 * v('escama') + 0.5 * v('carapaca'))], o + L.dig); // pele pesada: mais lenta
  d[o + L.luz] = deLuz(g);
  d[o + L.tubo] = tubo(g);
  d[o + L.carne] = e.massa / (e.massa + e.construir); // parte do corpo que é carne, e não órgão: é ela que digere
  d[o + L.verde] = v('verde');
  if (escala !== 1) for (const i of [L.esp, L.flagelo, L.alcance, ...Array.from({ length: NOS }, (_, i) => L.raio + i), ...Array.from({ length: PARES }, (_, m) => [L.membro + m * 10, L.membro + m * 10 + 3]).flat()]) d[o + i] *= escala;
}

// ---- transformar e sortear ----
const matiz = (a: number, b: number, t: number) => { const d = b - a - Math.round(b - a); return (a + d * t + 1) % 1; };
export function misturar(a: Genes, b: Genes, t: number): Genes {
  const r = { perfil: a.perfil.map((v, i) => mix(v, b.perfil[i], t)) } as Genes;
  for (const c of ESCALARES) r[c] = c === 'matiz' || c === 'matiz2' ? matiz(a[c], b[c], t) : mix(a[c], b[c], t);
  r.cerebro = structuredClone((t < 0.5 ? a : b).cerebro);
  r.membros = Array.from({ length: PARES }, (_, m) => {
    // membro que só um dos dois tem brota no lugar certo, já com a forma do outro
    const x = a.membros[m] ?? (b.membros[m] && { ...b.membros[m], tam: 0 }), y = b.membros[m] ?? (x && { ...x, tam: 0 });
    return x && (Object.fromEntries(DO_MEMBRO.map((c) => [c, mix(x[c], y[c], t)])) as unknown as Membro);
  }).filter(Boolean);
  return r;
}
const em = ([a, b]: Faixa, rnd: () => number) => a + (b - a) * rnd();
const membroNovo = (rnd: () => number): Membro => ({
  ...(Object.fromEntries(DO_MEMBRO.map((c) => [c, em(FAIXAS_MEMBRO[c], rnd)])) as unknown as Membro),
  larg: 0.08 + 0.7 * rnd() ** 2, torto: rnd() < 0.3 ? em(FAIXAS_MEMBRO.torto, rnd) : 0, outro: rnd() < 0.3 ? rnd() : 1,
  pe: rnd() < 0.4 ? 1 : 0, nad: rnd() < 0.35 ? rnd() : 0, pinca: rnd() < 0.15 ? 1 : 0, bulbo: rnd() < 0.3 ? rnd() : 0, visto: rnd() < 0.2 ? 1 : 0,
  galho: rnd() < 0.35 ? 1 : 0, cone: rnd() < 0.4 ? rnd() : 0, conta: rnd() < 0.3 ? rnd() : 0,
});
// Partes que um corpo pode não ter. Num sorteio, cada uma aparece às vezes: com todas ligadas, tudo ficaria igual.
const OPCIONAIS = ['cilios', 'flagelo', 'filtro', 'tromba', 'mand', 'bico', 'couro', 'escama', 'carapaca', 'espinho', 'mancha', 'listra', 'enrola', 'olhoPos', 'lobos', 'gomo', 'ouvido', 'voz', 'fero', 'veneno', 'resist', 'verde'] as const;
// Qualquer combinação vale: nenhum molde de bicho conhecido.
export function sortear(rnd: () => number = Math.random): Genes {
  const g = Object.fromEntries(ESCALARES.map((c) => [c, em(FAIXAS[c], rnd)])) as unknown as Genes;
  for (const c of OPCIONAIS) if (rnd() > 0.3) g[c] = 0;
  g.comp *= rnd();
  g.roda = rnd() < 0.4 ? 1 : 0;
  if (rnd() < 0.35) g.olho = 0;
  g.cerebro = structuredClone(INSTINTO);
  const base = 0.25 + rnd() * 0.7;
  g.perfil = Array.from({ length: 6 }, () => base * (0.45 + rnd() * 1.1));
  g.membros = Array.from({ length: Math.floor(rnd() * 5) }, () => membroNovo(rnd));
  return g;
}
// Um filho: poucas mudanças pequenas e, às vezes, uma parte nova, copiada ou perdida.
export function mutar(m: Genes, rnd: () => number = Math.random, forca = 1): Genes {
  const g: Genes = { ...m, perfil: m.perfil.slice(), membros: m.membros.map((e) => ({ ...e })), cerebro: m.cerebro.map((l) => [...l] as Ligacao) }, passo = ([a, b]: Faixa, v: number) => lim(v + (b - a) * 0.16 * (rnd() + rnd() - 1), a, b);
  for (const c of ESCALARES) if (rnd() < 0.12 * forca) g[c] = c === 'matiz' || c === 'matiz2' ? (passo([-1, 2, ''], g[c]) + 1) % 1 : passo(FAIXAS[c], g[c]);
  for (let i = 0; i < 6; i++) if (rnd() < 0.12 * forca) g.perfil[i] = passo([0.12, RMAX, ''], g.perfil[i]);
  for (const e of g.membros) for (const c of DO_MEMBRO) if (rnd() < 0.1 * forca) e[c] = passo(FAIXAS_MEMBRO[c], e[c]);
  // às vezes um salto: um gene qualquer vai para um valor novo, quase sempre perto do começo da faixa
  if (rnd() < 0.08 * forca) { const c = ESCALARES[Math.floor(rnd() * ESCALARES.length)], [a, b] = FAIXAS[c]; g[c] = a + (b - a) * rnd() ** 1.5; }
  // mais raro: muda o plano do corpo. Espelho vira roda e vice-versa, um membro passa a nascer de outro, a coluna se enrola
  if (rnd() < 0.03 * forca) {
    const q = rnd(), e = g.membros[Math.floor(rnd() * g.membros.length)];
    if (q < 0.4 || !e) g.roda = emRoda(g) ? 0 : 1;
    else if (q < 0.75) e.galho = e.galho > 0.5 ? 0 : 1;
    else g.enrola = em(FAIXAS.enrola, rnd);
  }
  g.cerebro = mutarCerebro(g.cerebro, rnd, forca, SENTIDOS.flatMap((_, k) => { const o = orgaoDe(k); return !o || g[o] > 0.05 ? [k] : []; }));
  // órgão de sentido que acaba de surgir já nasce ligado a alguma ação, com força e sinal ao acaso
  for (const [c, corte, de, pares] of [['olho', 0.25, S('Lado do vermelho'), 4], ['ouvido', 0.3, S('Lado do ruído'), 2]] as const) if (g[c] > corte && m[c] <= corte) g.cerebro = ligar(ligar(g.cerebro, de + 2 * Math.floor(rnd() * pares), rnd), de + 2 * Math.floor(rnd() * pares) + 1, rnd);
  const s = rnd() / Math.max(forca, 0.01);
  if (s < 0.05 && g.membros.length < PARES) g.membros.push({ ...membroNovo(rnd), tam: 0.3 + 1.5 * rnd() });
  else if (s < 0.1 && g.membros.length && g.membros.length < PARES) { const e = g.membros[Math.floor(rnd() * g.membros.length)]; g.membros.push({ ...e, pos: lim(e.pos + 0.2, 0, 1), ang: lim(e.ang + 0.5, 0, 3.1), fase: (e.fase + 0.5) % 1 }); }
  else if (s < 0.12 && g.membros.length) g.membros.splice(Math.floor(rnd() * g.membros.length), 1);
  return g;
}

// ---- modelos feitos à mão: servem só para testar se os genes alcançam formas variadas. No mundo, as formas vêm da evolução ----
const BASE: Genes = {
  comp: 0, perfil: [0.9, 0.9, 0.9, 0.9, 0.9, 0.9], sust: 0, amp: 0, freq: 1, atraso: 0.7, cilios: 0.5, flagelo: 0, membros: [],
  olho: 0, olhoLado: 0.6, olhoTam: 0.25, olhoPares: 1, boca: 0.2, filtro: 0, tromba: 0, mand: 0, bico: 0, couro: 0, escama: 0, carapaca: 0, espinho: 0,
  matiz: 0.48, matiz2: 0.42, cor: 0.09, claro: 0.72, mancha: 0, listra: 0, enrola: 0, olhoPos: 0, lobos: 0, nLobos: 5, roda: 0, bracos: 5, gomo: 0, olhar: 0.55,
  digAlga: 0.7, digFolha: 0, digFruto: 0, digCarne: 0, digCarnica: 0, intestino: 0.2, gordura: 0.1, cria: 0.25,
  faro: 1, ouvido: 0, voz: 0, fero: 0, feroTom: 0, veneno: 0, resist: 0, verde: 0, feitio: 3, cerebro: INSTINTO,
};
const M = (e: Partial<Membro>): Membro => ({ tam: 1.5, pos: 0.3, ang: 1.5, larg: 0.2, rig: 0.8, pe: 0, nad: 0, pinca: 0, curva: 0, fase: 0, torto: 0, outro: 1, bulbo: 0, visto: 0, galho: 0, cone: 0, conta: 0, ...e });
// genoma guardado antes de um gene existir: o gene novo entra desligado, e o corpo continua como era
export function completar(g: Genes): Genes {
  if (g.feitio === undefined) { const d = [g.digAlga, g.digFolha, g.digFruto, g.digCarne, g.digCarnica]; g.cerebro = traduzirCerebro(g.cerebro, d.indexOf(Math.max(...d))); g.feitio = 3; }
  if (g.feitio === 2) { g.cerebro = abrirCerebro(g.cerebro); g.feitio = 3; }
  g.roda ??= 0; g.bracos ??= 5; g.gomo ??= 0; g.olhar ??= 0; g.verde ??= 0;
  for (const e of g.membros) { e.galho ??= 0; e.cone ??= 0; e.conta ??= 0; }
  return g;
}
const novo = (e: Partial<Genes>): Genes => ({ ...BASE, ...e });

export const MODELOS: [string, Genes][] = [
  ['Célula', novo({})],
  ['Célula com flagelo', novo({ comp: 0.9, perfil: [0.75, 0.8, 0.78, 0.7, 0.6, 0.5], cilios: 0, flagelo: 3.4, olho: 0.8, olhoTam: 0.2, olhoLado: 0.4, matiz: 0.36, matiz2: 0.3, cor: 0.12 })],
  ['Catavento', novo({ perfil: [0.8, 0.8, 0.8, 0.8, 0.8, 0.8], roda: 1, bracos: 7, cilios: 0.4, olho: 3.4, olhoTam: 0.24, olhoPares: 3, olhar: 0.95, couro: 0.7, matiz: 0.8, matiz2: 0.15, cor: 0.14, mancha: 0.5,
    membros: [M({ tam: 2.4, ang: 0, larg: 0.17, rig: 0.3, cone: 0.9, conta: 0.7, curva: 0.35 })] })],
  ['Galhada', novo({ comp: 1.6, perfil: [0.6, 0.8, 0.9, 0.9, 0.7, 0.5], sust: 0.6, cilios: 0.2, olho: 2.4, olhoTam: 0.2, olhar: 0.6, couro: 0.6, matiz: 0.12, matiz2: 0.95, cor: 0.13, claro: 0.6,
    membros: [M({ tam: 2.4, pos: 0.2, ang: 1, larg: 0.26, rig: 1, pe: 1, curva: 0.4 }), M({ tam: 1.7, pos: 0.5, ang: 0.9, larg: 0.14, rig: 0.5, galho: 1, bulbo: 0.8, visto: 1 }), M({ tam: 2.4, pos: 0.9, ang: 2, larg: 0.26, rig: 1, pe: 1, curva: -0.4, fase: 0.5 }), M({ tam: 1.8, pos: 0.5, ang: 0.8, larg: 0.12, rig: 0.2, galho: 1, cone: 1 })] })],
  ['Aro', novo({ comp: 10, perfil: [0.5, 0.45, 0.4, 0.4, 0.45, 0.5], sust: 0.9, enrola: 6, amp: 0.05, gomo: 0.35, cilios: 0.9, olho: 2.8, olhoPos: 0.5, olhoTam: 0.4, olhoLado: 0, olhar: 0.7, couro: 0.6, espinho: 0.6, matiz: 0.55, matiz2: 0.85, cor: 0.14, claro: 0.68, listra: 0.6 })],
  ['Contas', novo({ comp: 9, perfil: [0.5, 0.75, 0.9, 0.9, 0.75, 0.5], sust: 0.4, gomo: 1, amp: 0.4, freq: 1.2, atraso: 1, cilios: 0.4, olho: 1.6, olhoPos: 0.3, olhar: 0.4, matiz: 0.42, matiz2: 0.7, cor: 0.13, mancha: 0.4 })],
  ['Candelabro', novo({ perfil: [0.6, 0.6, 0.6, 0.6, 0.6, 0.6], roda: 1, bracos: 4, cilios: 0.4, olho: 0, couro: 0.5, matiz: 0.95, matiz2: 0.2, cor: 0.15, claro: 0.66,
    membros: [M({ tam: 2.2, ang: 0.8, larg: 0.24, rig: 0.6, conta: 0.5 }), M({ tam: 1.5, pos: 1, ang: 0.8, larg: 0.13, rig: 0.4, galho: 1, bulbo: 1, visto: 1 })] })],
  ['Desigual', novo({ comp: 3.4, perfil: [0.5, 1.1, 0.5, 1.2, 0.4, 0.7], sust: 0.5, amp: 0.25, cilios: 0.4, enrola: 1.2, olho: 3.6, olhoLado: 0, olhoTam: 0.6, olhoPos: 0.35, olhar: 0.5, couro: 0.8, matiz: 0.25, matiz2: 0.8, cor: 0.13, listra: 0.5,
    membros: [M({ tam: 3, pos: 0.3, ang: 1.2, larg: 0.6, rig: 0.4, outro: 0, conta: 0.6 }), M({ tam: 2.2, pos: 0.8, ang: 1.6, larg: 0.2, rig: 0.2, torto: 1.2, outro: 0.4, cone: 1 })] })],
  ['Trevo', novo({ perfil: [1.1, 1.1, 1.1, 1.1, 1.1, 1.1], roda: 1, bracos: 3, lobos: 0.6, nLobos: 3, cilios: 0.6, olho: 3, olhoLado: 0, olhoTam: 0.6, olhar: 0.2, filtro: 0.5, matiz: 0.68, matiz2: 0.4, cor: 0.12, claro: 0.76,
    membros: [M({ tam: 1.8, ang: 0.5, larg: 0.5, rig: 0.7, cone: 0.9 })] })],
  ['Véu', novo({ comp: 1.4, perfil: [0.5, 0.7, 0.6, 0.5, 0.4, 0.3], cilios: 0.4, olho: 0.8, olhoTam: 0.2, matiz: 0.88, matiz2: 0.6, cor: 0.1, claro: 0.78,
    membros: [M({ tam: 2.6, pos: 0.1, ang: 0.8, larg: 0.3, rig: 0.2, nad: 1 }), M({ tam: 2.2, pos: 0.7, ang: 0.6, larg: 0.12, rig: 0.1, nad: 0.9, galho: 1 }), M({ tam: 3, pos: 0.9, ang: 2.6, larg: 0.1, rig: 0, conta: 1 })] })],
];

// até onde cada sentido chega, em unidades do mundo. As mesmas contas estão em `sentir`, em eco.ts.
export const alcances = (g: Genes, escuro = 0) => ({
  faro: g.faro > 0.05 ? 2.1 + 0.8 * g.faro : 0, ouvido: g.ouvido > 0.05 ? Math.min(4 + 2.2 * g.ouvido, 9.6) : 0,
  olho: Math.min(2.4 * g.olho * mix(1.3, 0.85, g.olhoLado) * (0.75 + g.olhoTam), 9.6) * (1 - 0.65 * escuro), campo: Math.min(mix(0.6, 2.7, g.olhoLado) + 0.4 * (Math.round(g.olhoPares) - 1), Math.PI), // metade do ângulo de visão
});

// ---- órgãos que uma criatura tem, para contar quantas já os têm. A primeira célula só tem faro fraco e cílios ----
export const ORGAOS: [nome: string, tem: (g: Genes) => boolean][] = [
  ['Corpo em segmentos', (g) => contaNos(g.comp) > 2], ['Corpo em aro', (g) => contaNos(g.comp) > 4 && Math.abs(g.enrola) > 4.5], ['Braços em roda', (g) => emRoda(g) && g.membros.some((e) => e.tam > 0.6)], ['Membros em galho', (g) => postos(g).some((e, m) => m > 0 && e.galho > 0.5 && e.tam > 0.6)], ['Membros', (g) => g.membros.some((e) => e.tam > 0.6)], ['Pernas', (g) => g.membros.some((e) => e.tam > 0.6 && e.pe > 0.4)], ['Nadadeiras', (g) => g.membros.some((e) => e.tam > 0.6 && e.nad > 0.4)], ['Pinças', (g) => g.membros.some((e) => e.tam > 0.6 && e.pinca > 0.4)],
  ['Flagelo', (g) => g.flagelo > 0.6], ['Olhos que veem formas', (g) => g.olho > 1.3], ['Faro forte', (g) => g.faro > 2], ['Ouvido', (g) => g.ouvido > 0.6], ['Voz', (g) => g.voz > 0.3], ['Feromônio', (g) => g.fero > 0.3],
  ['Filtro', (g) => g.filtro > 0.3], ['Mandíbula', (g) => g.mand > 0.3], ['Bico', (g) => g.bico > 0.3], ['Tromba', (g) => g.tromba > 0.3],
  ['Pele verde', (g) => g.verde > 0.3], ['Pele dura', (g) => Math.max(g.couro, g.escama, g.carapaca) > 0.3], ['Espinhos', (g) => g.espinho > 0.3], ['Veneno', (g) => g.veneno > 0.3], ['Neurônios internos', (g) => internos(g.cerebro).length > 0],
];
