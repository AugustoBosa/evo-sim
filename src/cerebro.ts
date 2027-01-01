// Cérebro da v2: ligações entre sentidos, neurônios internos e ações. Só as ligações que existem custam energia.
// Regra: o órgão só transmite sinal bruto, com mais alcance e qualidade quanto maior o grau. Saber o que é comida, parente ou perigo é com o cérebro.
export const SENTIDOS = ['Sempre', 'Fome', 'Estômago cheio', 'Dor', 'Ritmo', 'Claridade', 'Lado da luz',
  'Lado do cheiro de alga', 'Cheiro de alga', 'Lado do cheiro de folha', 'Cheiro de folha', 'Lado do cheiro de fruto', 'Cheiro de fruto', 'Lado do cheiro de carne', 'Cheiro de carne', 'Lado do cheiro de carniça', 'Cheiro de carniça',
  'Lado do vermelho', 'Vermelho', 'Lado do verde', 'Verde', 'Lado do azul', 'Azul', 'Lado do movimento', 'Movimento',
  'Lado do ruído', 'Ruído', 'Lado da voz', 'Voz ouvida', 'Lado do feromônio 1', 'Lado do feromônio 2', 'Lado do feromônio 3', 'Feromônio 1', 'Feromônio 2', 'Feromônio 3',
  'Lado do amarelo', 'Amarelo', 'Lado do ciano', 'Ciano', 'Lado do magenta', 'Magenta'] as const;
export const ACOES = ['Avançar', 'Virar', 'Atacar', 'Chamar', 'Soltar feromônio', 'Fechar a boca'] as const;
// Neurônios: primeiro os sentidos, depois as ações e, de NN em diante, os internos, quantos forem. O cérebro não tem tamanho máximo: só custa.
export const NS = SENTIDOS.length, NN = NS + ACOES.length;
export const S = (nome: (typeof SENTIDOS)[number]) => SENTIDOS.indexOf(nome), A = (nome: (typeof ACOES)[number]) => NS + ACOES.indexOf(nome);
export type Ligacao = [de: number, para: number, peso: number];
export const nomeNeuronio = (k: number) => (k < NS ? SENTIDOS[k] : k < NN ? ACOES[k - NS] : `Neurônio ${k - NN + 1}`);

// o que toda primeira célula já sabe: andar, serpentear e virar para o cheiro de alga
export const INSTINTO: Ligacao[] = [[S('Sempre'), A('Avançar'), 1.2], [S('Ritmo'), A('Virar'), 0.6], [S('Lado do cheiro de alga'), A('Virar'), 2.5]];
export const internos = (l: Ligacao[]) => [...new Set(l.flatMap(([a, b]) => [a, b]).filter((k) => k >= NN))].sort((a, b) => a - b);
// cada ligação e cada neurônio custam sempre o mesmo: cérebro grande é caro, mas não proibido
export const custoCerebro = (l: Ligacao[]) => 0.02 * l.length + 0.06 * internos(l).length;
// genoma de antes dos sinais brutos: cada ligação vai para o sinal mais parecido; o que só o órgão antigo sabia (tamanho, parentesco) some
export function traduzirCerebro(c: Ligacao[], cheiro: number): Ligacao[] {
  const para = (k: number) => (k < 7 ? k : k < 15 ? [S('Lado do cheiro de alga') + 2 * cheiro, S('Cheiro de alga') + 2 * cheiro, S('Lado do verde'), S('Verde'), S('Lado do movimento'), S('Movimento'), -1, -1][k - 7] : k < 25 ? k - 15 + S('Lado do ruído') : k < 33 ? k - 25 + NN : k - 33 + NS);
  return c.map(([a, b, p]): Ligacao => [para(a), para(b), p]).filter(([a]) => a >= 0);
}

// genoma do tempo em que havia 12 lugares para neurônios internos, entre os 35 sentidos e as ações
export const abrirCerebro = (c: Ligacao[]): Ligacao[] => { const para = (k: number) => (k < 35 ? k : k < 47 ? k - 35 + NN : k - 47 + NS); return c.map(([a, b, p]) => [para(a), para(b), p]); };

// sentido que diz o lado liga ao virar, a única ação que tem lado; os outros, a qualquer ação. Força e sinal ao acaso: fugir ou perseguir é a seleção que decide
export function ligar(c: Ligacao[], de: number, rnd: () => number): Ligacao[] {
  const para = SENTIDOS[de].startsWith('Lado') ? A('Virar') : NS + Math.floor(rnd() * ACOES.length);
  return c.some((l) => l[0] === de && l[1] === para) ? c : [...c, [de, para, (rnd() * 2 - 1) * 3]];
}
// de que órgão vem cada sentido; os sete primeiros, menos a luz, são do próprio corpo
export const orgaoDe = (k: number) => (/luz|Clar|ermelho|erde|zul|ovimento|marelo|iano|agenta/.test(SENTIDOS[k]) ? 'olho' : /cheiro|eiro de|erom/.test(SENTIDOS[k]) ? 'faro' : /uído|oz/.test(SENTIDOS[k]) ? 'ouvido' : null);
// `sentidos`: os que o corpo tem. Ligação nova só sai de órgão que existe
export function mutarCerebro(c: Ligacao[], rnd: () => number, forca: number, sentidos = SENTIDOS.map((_, k) => k)): Ligacao[] {
  const r = c.map((l) => [...l] as Ligacao), algum = (n: number) => Math.floor(rnd() * n), peso = (v: number) => Math.min(5, Math.max(-5, v));
  // cérebro grande muda tantas ligações por filhote quanto um pequeno: senão, crescer embaralharia tudo o que ele aprendeu
  const muda = 0.15 * forca * Math.min(1, 10 / r.length);
  for (const l of r) if (rnd() < muda) l[2] = peso(l[2] + (rnd() + rnd() + rnd() - 1.5) * 1.6);
  const usados = internos(r);
  if (rnd() < 0.14 * forca) {
    const de = algum(sentidos.length + usados.length), para = algum(ACOES.length + usados.length), a = de < sentidos.length ? sentidos[de] : usados[de - sentidos.length], b = para < ACOES.length ? NS + para : usados[para - ACOES.length];
    if (!r.some((l) => l[0] === a && l[1] === b)) r.push([a, b, (rnd() * 2 - 1) * 2]);
  }
  // duplicar e mudar: copia uma ligação que já existe, saindo de outro sentido do mesmo tipo. O que serve para o faro pode servir para o olho; a seleção decide
  if (rnd() < 0.12 * forca && r.length) {
    const [de, para, p] = r[algum(r.length)], lado = de < NS && SENTIDOS[de].startsWith('Lado'), iguais = sentidos.filter((k) => k !== de && SENTIDOS[k].startsWith('Lado') === lado), a = iguais[algum(iguais.length)];
    if (de < NS && a !== undefined && !r.some((l) => l[0] === a && l[1] === para)) r.push([a, para, p * (0.4 + 0.8 * rnd())]);
  }
  // um neurônio novo nasce no meio de uma ligação: no começo quase não muda o que ela faz
  if (rnd() < 0.04 * forca && r.length) {
    const l = r[algum(r.length)], para = l[1];
    let n = NN; while (usados.includes(n)) n++;
    l[1] = n; r.push([n, para, l[2]]); l[2] = 1;
  }
  if (rnd() < 0.08 * forca && r.length > 1) r.splice(algum(r.length), 1);
  return r;
}
