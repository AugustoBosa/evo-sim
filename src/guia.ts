// Guia e suporte: como o mundo funciona, as contas, os órgãos e o repositório.
// Custos, faixas, sentidos e bocas são lidos do próprio código, para o guia não ficar para trás das regras.
import { ACOES, INSTINTO, NS, SENTIDOS } from './cerebro';
import { alcances, DO_MEMBRO, ENERGIA_CORPO, ESCALARES, FAIXAS, FAIXAS_MEMBRO, gasto, type Genes, type Membro, MODELOS, ORGAOS, PARES } from './corpo';
import { DIGERE, MORDE } from './eco';
import { lingua } from './idioma';
import { el, type Filho, num } from './ui';

// o texto do guia fica aqui, nas duas línguas lado a lado, e não na tabela de idioma.ts
const d = (pt: string, en: string) => (lingua() === 'pt' ? pt : en);
const p = (pt: string, en: string) => el('p', {}, d(pt, en));
const h = (pt: string, en: string) => el('h2', {}, d(pt, en));
const lista = (...itens: [pt: string, en: string][]) => el('ul', {}, ...itens.map(([a, b]) => el('li', {}, d(a, b))));
const formula = (pt: string, en = pt) => el('pre', {}, d(pt, en));
const tabela = (cabeca: string[], linhas: Filho[][]) => el('div', { className: 'rola' }, el('table', {}, el('tr', {}, ...cabeca.map((c) => el('th', {}, c))), ...linhas.map((l) => el('tr', {}, ...l.map((c) => el('td', {}, c))))));

// ---- custos medidos na primeira célula: o que muda ao ganhar cada órgão ----
const celula = (e: Partial<Genes> = {}): Genes => ({ ...structuredClone(MODELOS[0][1]), ...e });
const porSegundo = (v: number) => num(v * 60, 1);
const obra = (g: Genes) => { const q = gasto(g); return (q.massa + q.construir) * ENERGIA_CORPO; };
const membro = (e: Partial<Membro> = {}): Membro => ({ tam: 1.5, pos: 0.3, ang: 1.5, larg: 0.2, rig: 0.8, pe: 0, nad: 0, pinca: 0, curva: 0, fase: 0, torto: 0, outro: 1, bulbo: 0, visto: 0, galho: 0, cone: 0, conta: 0, ...e });
type Escala = 'olho' | 'faro' | 'ouvido' | 'voz' | 'fero' | 'cilios' | 'flagelo' | 'boca' | 'filtro' | 'tromba' | 'mand' | 'bico' | 'intestino' | 'gordura' | 'verde' | 'couro' | 'escama' | 'carapaca' | 'espinho' | 'veneno' | 'resist';

const ORGAO: [gene: Escala, ptFaz: string, enFaz: string, ptCusto: string, enCusto: string][] = [
  ['olho', 'Informa cores e movimento, cada um com o lado. Grau baixo borra tudo em 3 cores largas; alto separa objetos, vê mais longe e ganha amarelo, ciano e magenta.', 'Reports colors and motion, each with its side. Low grade blurs everything into 3 broad colors; high grade separates objects, sees farther and adds yellow, cyan and magenta.', 'O sentido mais barato. Cresce com o tamanho e o número de pares de olhos.', 'The cheapest sense. Grows with eye size and number of eye pairs.'],
  ['faro', 'Um cheiro por alimento, com o lado, e os 3 feromônios. Fraco mistura os cheiros; forte separa e segue o rastro.', 'One smell per food, with its side, plus the 3 pheromones. Weak smell mixes them; strong smell separates and follows the trail.', 'Caro no grau alto. A primeira célula já tem grau 1.', 'Expensive at high grade. The first cell already has grade 1.'],
  ['ouvido', 'Ruído de quem se move (corpo grande faz mais) e voz, com o lado.', 'Noise of whoever moves (big bodies are louder) and voices, with their side.', 'Caro no grau alto.', 'Expensive at high grade.'],
  ['voz', 'Permite chamar; quem tem ouvido escuta.', 'Lets it call; whoever has hearing hears it.', 'Só rende se outras ouvirem.', 'Only pays off if others listen.'],
  ['fero', 'Deixa um rastro de cheiro (3 tipos) que se espalha e some aos poucos.', 'Leaves a scent trail (3 kinds) that spreads and slowly fades.', 'Só rende se outras farejarem.', 'Only pays off if others smell it.'],
  ['cilios', 'Move o corpo na água.', 'Moves the body through water.', 'Também gasta enquanto se move.', 'Also costs energy while moving.'],
  ['flagelo', 'Cauda que empurra.', 'A pushing tail.', 'O gasto em movimento sobe com o ritmo.', 'Cost while moving rises with beat rate.'],
  ['boca', 'Arranca mais alga, folha e fruto; aumenta o estômago.', 'Tears off more algae, leaf and fruit; enlarges the stomach.', 'Moderado.', 'Moderate.'],
  ['filtro', 'Ótimo para alga.', 'Great for algae.', 'Quase só ajuda com alga e fruto.', 'Mostly helps with algae and fruit.'],
  ['tromba', 'Ajuda em fruto, carne e carniça; deixa a mordida um pouco mais forte.', 'Helps with fruit, meat and carrion; bite slightly stronger.', 'Moderado.', 'Moderate.'],
  ['mand', 'Arranca folha, carne e carniça; mordida muito mais forte.', 'Tears leaf, meat and carrion; much stronger bite.', 'Caro.', 'Expensive.'],
  ['bico', 'Quebra fruto e arranca carne; mordida mais forte.', 'Cracks fruit and tears meat; stronger bite.', 'Caro.', 'Expensive.'],
  ['intestino', 'Tira mais energia da folha.', 'Gets more energy out of leaves.', 'Digere mais devagar e ocupa o lugar do estômago.', 'Digests more slowly and shrinks the stomach.'],
  ['gordura', 'Reserva máxima maior: aguenta mais fome.', 'Bigger energy reserve: survives longer without food.', 'Estômago menor. Não gasta por si.', 'Smaller stomach. No upkeep of its own.'],
  ['verde', 'Pele que vive de luz. Rende mais parada, com braços largos e sem vizinhas fazendo sombra.', 'Skin that lives on light. Earns most when still, with broad limbs and no neighbors shading it.', 'Quase não rende na sombra ou nadando. Estômago menor.', 'Earns little in shade or while swimming. Smaller stomach.'],
  ['couro', 'Divide a mordida recebida (até 2,5x).', 'Divides incoming bites (up to 2.5x).', 'Fica um pouco mais lenta.', 'Slightly slower.'],
  ['escama', 'Divide a mordida (até 4x).', 'Divides bites (up to 4x).', 'Mais lenta; a pele deixa de absorver comida e a luz passa menos.', 'Slower; skin stops absorbing food and lets less light in.'],
  ['carapaca', 'Divide a mordida (até 7x): a melhor defesa.', 'Divides bites (up to 7x): the best defense.', 'A mais lenta e a mais cara das peles.', 'The slowest and most expensive skin.'],
  ['espinho', 'Quem morde se fere.', 'Whoever bites gets hurt.', 'Só vale onde há caçadoras.', 'Only worth it where there are hunters.'],
  ['veneno', 'Entra em quem ela morde e em quem a morde: queima reserva e deixa lenta.', 'Enters whoever it bites or whoever bites it: burns reserve and slows.', 'Muito caro. Estômago menor.', 'Very expensive. Smaller stomach.'],
  ['resist', 'Divide o veneno recebido (até 8x).', 'Divides incoming poison (up to 8x).', 'Inútil sem venenosas por perto.', 'Useless with no poisonous neighbors.'],
];

function comeco(): Filho[] {
  return [
    h('Em uma frase', 'In one sentence'),
    p('Ninguém controla as criaturas: elas sentem, decidem com o próprio cérebro, comem, têm filhas um pouco diferentes e morrem. O que ajuda a viver se espalha. Não existe nota nem objetivo.', 'Nobody controls the creatures: they sense, decide with their own brain, eat, have slightly different daughters and die. Whatever helps them live spreads. There is no score and no goal.'),
    h('O que fazer na tela', 'What to do on screen'),
    lista(['Arraste para andar; roda do mouse ou dois dedos para aproximar. Espaço pausa.', 'Drag to move; mouse wheel or two fingers to zoom. Space pauses.'],
      ['Toque numa criatura: corpo, cérebro ao vivo, gasto de energia, família e história da linhagem.', 'Tap a creature: body, live brain, energy use, family and lineage story.'],
      ['Velocidade, Ritmo da evolução (mutações), Cor das criaturas.', 'Speed, Pace of evolution (mutations), Creature color.'],
      ['Árvore das espécies e Gráficos: o que surgiu e do que morreram.', 'Species tree and Charts: what appeared and how they died.'],
      ['Mexer no mundo: plantar comida, pôr pedra, mudar a luz, extinção em massa, soltar criaturas guardadas.', 'Change the world: plant food, add rocks, change sunlight, mass extinction, release saved creatures.']),
    h('O mundo', 'The world'),
    tabela([d('Região', 'Region'), d('O que há', 'What is there')], [
      [d('Raso', 'Shallows'), d('Luz plena. Algas.', 'Full light. Algae.')],
      [d('Água funda', 'Deep water'), d('70% da luz. Algas.', '70% light. Algae.')],
      [d('Folhagem', 'Foliage'), d('Folhas, que dão frutos. Meia luz: quase não há alga.', 'Leaves, which bear fruit. Half light: almost no algae.')],
      [d('Fundo escuro', 'Dark bottom'), d('Sem luz e pouca visão. Restos caem de fora.', 'No light, poor sight. Scraps fall from outside.')],
    ]),
    p('O mundo emenda nas bordas. Pedra barra o corpo e a vista; som e cheiro passam.', 'The world wraps around at the edges. Rock blocks bodies and sight; sound and smell pass.'),
    h('Comida', 'Food'),
    lista(['Alga e folha crescem com a luz. Boca nenhuma leva a raiz: é dela que a planta volta.', 'Algae and leaves grow with light. No mouth takes the root: the plant regrows from it.'],
      ['Fruto: feito por folha madura; vira carniça depois de 100 s.', 'Fruit: made by a mature leaf; turns into carrion after 100 s.'],
      ['Carne: o corpo de quem morreu, em 4 pedaços; vira carniça depois de 40 s e some aos poucos.', 'Meat: a dead body, in 4 pieces; turns into carrion after 40 s and slowly vanishes.']),
  ];
}

function evolucao(): Filho[] {
  return [
    h('O ciclo', 'The cycle'),
    lista(['1. Nasce como miniatura do adulto, com parte da energia da mãe.', '1. Born as a miniature adult, with part of the mother’s energy.'],
      ['2. Come e digere. Com folga de reserva, cresce.', '2. Eats and digests. With spare reserve, it grows.'],
      ['3. Adulta e com reserva sobrando, tem uma filha mutada, sozinha (sem par).', '3. Adult with spare reserve, it has one mutated daughter, alone (no partner).'],
      ['4. Morre de fome, velhice, caça, veneno ou desastre, e vira carne.', '4. Dies of hunger, old age, hunting, poison or disaster, and becomes meat.']),
    h('Mutações por filhote (no ritmo 1)', 'Mutations per newborn (at pace 1)'),
    p('O controle “Ritmo da evolução” multiplica estas chances (0 = filhas idênticas).', 'The “Pace of evolution” control multiplies these chances (0 = identical daughters).'),
    tabela([d('O que muda', 'What changes'), d('Chance', 'Chance')], [
      [d('Cada gene do corpo: passo pequeno (até 16% da faixa)', 'Each body gene: small step (up to 16% of range)'), '12%'],
      [d('Cada gene de cada membro', 'Each gene of each limb'), '10%'],
      [d('Salto: um gene vai para um valor novo', 'Jump: one gene takes a new value'), '8%'],
      [d('Plano do corpo: roda ↔ espelho, membro em galho, coluna enrolada', 'Body plan: radial ↔ mirrored, branching limb, curled spine'), '3%'],
      [d('Ganhar um membro novo / copiar um / perder um', 'Gain a new limb / copy one / lose one'), '5% / 5% / 2%'],
      [d('Cérebro: peso de cada ligação (menos em cérebro com mais de 10)', 'Brain: weight of each link (less in brains with over 10)'), '15%'],
      [d('Cérebro: ligação nova / copiada / neurônio novo / ligação perdida', 'Brain: new link / copied link / new neuron / lost link'), '14% / 12% / 4% / 8%'],
    ]),
    p('Olho ou ouvido que acaba de surgir já nasce ligado a alguma ação, com força e sinal ao acaso.', 'A brand new eye or ear is born already wired to some action, with random strength and sign.'),
    h('Espécies', 'Species'),
    p('Uma criatura começa uma espécie nova quando a distância genética até a referência da sua espécie passa de 1,1. A distância soma diferenças de genes (cor pesa pouco), órgãos que só uma tem e a diferença de massa.', 'A creature starts a new species when its genetic distance from its species reference exceeds 1.1. Distance adds gene differences (color counts little), organs only one of them has, and the mass difference.'),
  ];
}

function energia(): Filho[] {
  const base = celula(), q = gasto(base), massa = (m: number) => num(2 + 2 * Math.sqrt(m), 1);
  return [
    h('Regras', 'Rules'),
    p('Energia é inteira. Entra só pela luz e sai só como calor: comida + criaturas + calor = luz recebida. 60 passos = 1 segundo.', 'Energy is an integer. It enters only as light and leaves only as heat: food + creatures + heat = light received. 60 steps = 1 second.'),
    p(`5.000 de energia = um corpo de massa 1. A primeira célula tem massa ${num(q.massa, 2)}, custa ${num(obra(base))} para ser feita e gasta ${porSegundo(q.parado)} por segundo parada.`, `5,000 energy = a body of mass 1. The first cell has mass ${num(q.massa, 2)}, costs ${num(obra(base))} to build and spends ${porSegundo(q.parado)} per second at rest.`),
    h('Gasto', 'Upkeep'),
    formula('por passo = manutenção × (tamanho/adulto)^0,75 + mover × (tamanho/adulto) × velocidade', 'per step = upkeep × (size/adult)^0.75 + moving × (size/adult) × speed'),
    formula('custo de um órgão ∝ 1,3 × grau^1,6\n(do meio ao máximo custa o dobro do zero ao meio)', 'organ cost ∝ 1.3 × grade^1.6\n(half-to-max costs twice zero-to-half)'),
    formula('corpo = 1,4 × massa^0,75 × (1 + 0,3 × sustentação)\ncérebro = 0,02 por ligação + 0,06 por neurônio interno', 'body = 1.4 × mass^0.75 × (1 + 0.3 × support)\nbrain = 0.02 per link + 0.06 per inner neuron'),
    h('Vida, reserva e filhas', 'Life, reserve and daughters'),
    formula('vida = 60 s × (2 + 2√massa) × sorte (0,8 a 1,2)\n  (massa = custo de construir ÷ 5.000: corpo + órgãos)\nreserva máxima = corpo × (0,9 + 0,8 × gordura)\ncresce só com reserva > metade do corpo (0,08% do adulto por passo)\ntem filha se adulta e reserva > adulto × (1,8 × tamanho da filha + 0,2)\na mãe paga 1,8 × o corpo da filha', 'life = 60 s × (2 + 2√mass) × luck (0.8 to 1.2)\n  (mass = build cost ÷ 5,000: body + organs)\nmax reserve = body × (0.9 + 0.8 × fat)\ngrows only with reserve > half its body (0.08% of adult per step)\ndaughter if adult and reserve > adult × (1.8 × daughter size + 0.2)\nthe mother pays 1.8 × the daughter’s body'),
    p(`Exemplos de vida média: massa 1 = ${massa(1)} min; massa 4 = ${massa(4)} min; massa 16 = ${massa(16)} min.`, `Average lifespan: mass 1 = ${massa(1)} min; mass 4 = ${massa(4)} min; mass 16 = ${massa(16)} min.`),
    h('Boca: o que arranca de cada alimento', 'Mouth: how much it tears from each food'),
    p('Soma da base com cada órgão no máximo. Por passo: 60 × raio da cabeça × este valor.', 'Base plus each organ at maximum. Per step: 60 × head radius × this value.'),
    tabela([d('Alimento', 'Food'), d('Sem nada', 'Nothing'), d('Boca', 'Mouth'), d('Filtro', 'Filter'), d('Tromba', 'Proboscis'), d('Mandíbula', 'Jaw'), d('Bico', 'Beak'), d('Digestão (pressa / rende)', 'Digestion (speed / yield)')],
      ['Alga', 'Folha', 'Fruto', 'Carne', 'Carniça'].map((n, t) => [n, ...MORDE[t].map((v) => (v ? num(v, 2) : '–')), `${num(DIGERE.pressa[t], 1)} / ${num(DIGERE.rende[t], 2)}`])),
    formula('z = enzima do alimento ÷ soma das enzimas (mínimo 1)\npressa = (0,2 + 0,9z) × (1 − 0,4 intestino) × (1 + 0,8 tubo)\nrende = (0,3 + 0,7√z); folha ainda × (0,45 + 0,55 × max(intestino, tubo))\ntubo = comprimento ÷ 5, até 1', 'z = enzyme for the food ÷ sum of enzymes (at least 1)\nspeed = (0.2 + 0.9z) × (1 − 0.4 gut) × (1 + 0.8 tube)\nyield = (0.3 + 0.7√z); leaf also × (0.45 + 0.55 × max(gut, tube))\ntube = length ÷ 5, up to 1'),
    p('Quem digere de tudo digere pior: as enzimas dividem a mesma soma.', 'Generalists digest worse: enzymes share the same total.'),
    h('Caça e veneno', 'Hunting and poison'),
    formula('mordida = 30 × raio × força ÷ defesa\nforça = 0,12 + 1,2 mandíbula + 0,9 bico + 0,3 tromba + 0,4 × pinças (até 2)\ndefesa = 1 + 1,5 couro + 3 escama + 6 carapaça\ncada mordida custa 1 de energia', 'bite = 30 × radius × strength ÷ defense\nstrength = 0.12 + 1.2 jaw + 0.9 beak + 0.3 proboscis + 0.4 × claws (up to 2)\ndefense = 1 + 1.5 leather + 3 scales + 6 shell\neach bite costs 1 energy'),
    p('A mordida leva carne e a parte da reserva que estava nela. Ferida e veneno deixam a vítima lenta, dando tempo de alcançar. Perder metade do corpo mata.', 'A bite takes meat and the share of reserve stored in it. Wounds and poison slow the victim, giving time to catch it. Losing half the body kills.'),
  ];
}

function orgaos(): Filho[] {
  const base = celula(), m0 = gasto(celula({ membros: [] }));
  const linhas = ORGAO.map(([c, ptFaz, enFaz, ptCusto, enCusto]) => {
    const max = FAIXAS[c][1], zero = gasto(celula({ [c]: 0 })).parado, meio = gasto(celula({ [c]: max / 2 })).parado, cheio = gasto(celula({ [c]: max })).parado;
    return [FAIXAS[c][2], d(ptFaz, enFaz), `+${porSegundo(meio - zero)} / +${porSegundo(cheio - zero)}`, `+${num(obra(celula({ [c]: max })) - obra(celula({ [c]: 0 })))}`, d(ptCusto, enCusto)];
  });
  const membros: [string, string, Partial<Membro>][] = [['Membro simples', 'Plain limb', {}], ['Perna (pé)', 'Leg (foot)', { pe: 1 }], ['Nadadeira', 'Fin', { nad: 1 }], ['Pinça', 'Claw', { pinca: 1 }], ['Olho na ponta', 'Eye at the tip', { visto: 1 }]];
  return [
    h('Órgãos', 'Organs'),
    p(`Não há níveis: cada um é uma escala contínua. Os custos abaixo são calculados agora, colocando o órgão na primeira célula (que gasta ${porSegundo(gasto(base).parado)}/s).`, `There are no levels: each one is a continuous scale. The costs below are computed right now by adding the organ to the first cell (which spends ${porSegundo(gasto(base).parado)}/s).`),
    tabela([d('Órgão', 'Organ'), d('O que faz (benefício)', 'What it does (benefit)'), d('Gasto/s: meio / máximo', 'Cost/s: half / max'), d('Construir (máximo)', 'Build (max)'), d('Preço a pagar', 'Trade-off')], linhas),
    h('Membros', 'Limbs'),
    p(`Até ${PARES} pares. O mesmo membro vira perna, folha, tentáculo ou pinça conforme os genes. Pode ser uma roda de 2 a 8 braços, nascer de outro membro ou ficar sem par. A ponta de cada braço também colhe comida. Rigidez: de tentáculo a osso.`, `Up to ${PARES} pairs. The same limb becomes a leg, leaf, tentacle or claw depending on its genes. Limbs can form a ring of 2 to 8 arms, grow from another limb or be unpaired. Each limb tip also harvests food. Stiffness: from tentacle to bone.`),
    tabela([d('Um par (tamanho 1,5)', 'One pair (size 1.5)'), d('Gasto/s parada', 'Cost/s at rest'), d('Gasto/s a mais em movimento', 'Extra cost/s moving')],
      membros.map(([pt, en, e]) => { const g = gasto(celula({ membros: [membro(e)] })); return [d(pt, en), `+${porSegundo(g.parado - m0.parado)}`, `+${porSegundo(g.andar - m0.andar)}`]; })),
    h('Corpo', 'Body'),
    lista(['Coluna de 1 a 12 nós. Comprida: desliza melhor, digere mais depressa, absorve comida pela pele mole. Custa mais massa.', 'Spine of 1 to 12 nodes. Long: glides better, digests faster, absorbs food through soft skin. Costs more mass.'],
      ['Sustentação: mole, cartilagem ou osso. Osso custa até 30% a mais de manutenção.', 'Support: soft, cartilage or bone. Bone costs up to 30% more upkeep.'],
      ['Onda (força, ritmo, atraso): nada serpenteando; gasta enquanto se move.', 'Wave (strength, rate, delay): swims by undulating; costs energy while moving.']),
    h('Alcance dos sentidos (máximo)', 'Reach of senses (maximum)'),
    (() => { const a = alcances(celula({ faro: 4, ouvido: 4, olho: 4, olhoTam: 0.6 })); return lista([`Faro: ${num(a.faro, 1)} unidades (carniça até ${num(a.faro * 1.6, 1)}).`, `Smell: ${num(a.faro, 1)} units (carrion up to ${num(a.faro * 1.6, 1)}).`], [`Ouvido: ${num(a.ouvido, 1)}. Vista: ${num(a.olho, 1)}; olho de lado vê perto e em volta, de frente vê longe e estreito.`, `Hearing: ${num(a.ouvido, 1)}. Sight: ${num(a.olho, 1)}; side eyes see near and all around, front eyes see far and narrow.`]); })(),
    h('Marcos que o painel conta em “O que já surgiu”', 'Milestones counted in “What has evolved”'),
    el('p', { className: 'etiquetas' }, ...ORGAOS.map(([n]) => el('span', {}, n))),
    h('Todos os genes', 'All genes'),
    el('details', {}, el('summary', {}, d(`${ESCALARES.length} genes do corpo`, `${ESCALARES.length} body genes`)), tabela([d('Gene', 'Gene'), d('De', 'From'), d('Até', 'To')], ESCALARES.map((c) => [FAIXAS[c][2], num(FAIXAS[c][0], 2), num(FAIXAS[c][1], 2)]))),
    el('details', {}, el('summary', {}, d(`${DO_MEMBRO.length} genes de cada membro`, `${DO_MEMBRO.length} genes per limb`)), tabela([d('Gene', 'Gene'), d('De', 'From'), d('Até', 'To')], DO_MEMBRO.map((c) => [FAIXAS_MEMBRO[c][2], num(FAIXAS_MEMBRO[c][0], 2), num(FAIXAS_MEMBRO[c][1], 2)]))),
  ];
}

function cerebro(): Filho[] {
  const etiquetas = (l: readonly string[]) => el('p', { className: 'etiquetas' }, ...l.map((n) => el('span', {}, n)));
  return [
    h('Como pensa', 'How it thinks'),
    p(`${NS} sentidos → neurônios internos (quantos a evolução criar) → ${ACOES.length} ações. Não há limite de tamanho, só o custo. O órgão só transmite o sinal; saber o que é comida, parente ou perigo é com o cérebro.`, `${NS} senses → inner neurons (as many as evolution creates) → ${ACOES.length} actions. There is no size limit, only cost. Organs only transmit signals; knowing what is food, kin or danger is up to the brain.`),
    formula('cada ação = tanh(soma dos sinais × pesos)\npeso de uma ligação: de −5 a +5; lê o passo anterior (permite memória)\nage se Atacar > 0,3; fecha a boca se > 0,3', 'each action = tanh(sum of signals × weights)\nlink weight: −5 to +5; reads the previous step (allows memory)\nattacks if Attack > 0.3; closes its mouth if > 0.3'),
    h('O instinto da primeira célula', 'The first cell’s instinct'),
    tabela([d('Sentido', 'Sense'), d('Ação', 'Action'), d('Peso', 'Weight')], INSTINTO.map(([a, b, w]) => [SENTIDOS[a], ACOES[b - NS], num(w, 1)])),
    h('Sentidos', 'Senses'), etiquetas(SENTIDOS),
    h('Ações', 'Actions'), etiquetas(ACOES),
    p('Na ficha da criatura, verde aciona e vermelho freia.', 'On a creature’s card, green drives and red holds back.'),
  ];
}

function repositorio(): Filho[] {
  return [
    h('Como o código roda', 'How the code runs'),
    p('TypeScript + WebGPU, sem bibliotecas no site. A placa de vídeo (GPU) faz a física e a vida de cada criatura; o processador (CPU) só cuida de nascimentos, mutação, espécies e da tela.', 'TypeScript + WebGPU, no libraries on the site. The graphics card (GPU) runs physics and each creature’s life; the processor (CPU) only handles births, mutation, species and the interface.'),
    formula('a cada passo (GPU):\n  grade de vizinhos → sentir → feromônio → pensar → atacar → comer → viver → plantas\na cada ~20 passos (CPU, eco.ciclo):\n  lê quem morreu e quem pode parir → muta os genes → manda nascer → registra a história\na cada quadro: desenha o que está na tela', 'every step (GPU):\n  neighbor grid → sense → pheromone → think → attack → eat → live → plants\nevery ~20 steps (CPU, eco.ciclo):\n  reads who died and who can breed → mutates genes → spawns → records history\nevery frame: draws what is on screen'),
    p('Sentir é o mais pesado: cada criatura sente um passo em cada quatro.', 'Sensing is the heaviest part: each creature senses one step in four.'),
    h('Arquivos', 'Files'),
    tabela([d('Arquivo', 'File'), d('O que tem', 'What it holds')], ([
      ['src/app.ts', 'A página: laço, câmera, painel, ficha, oficina, guardar', 'The page: loop, camera, panel, card, workshop, saving'],
      ['src/eco.ts', 'O mundo: comida, sentidos, digestão, ataque, nascimento e morte', 'The world: food, senses, digestion, attack, birth and death'],
      ['src/corpo.ts', 'Genes, mutação e gasto de energia', 'Genes, mutation and energy costs'],
      ['src/corpoGpu.ts', 'Física dos corpos (WGSL)', 'Body physics (WGSL)'],
      ['src/cerebro.ts', 'Sentidos, ações e mutação das ligações', 'Senses, actions and link mutation'],
      ['src/historia.ts · memoria.ts', 'Registro de indivíduos e espécies; genomas em blocos', 'Record of individuals and species; genomes in blocks'],
      ['src/peleGpu.ts · cenaGpu.ts · retrato.ts', 'Desenho dos corpos, do cenário e dos retratos', 'Drawing of bodies, scenery and portraits'],
      ['src/arvores.ts · ficha.ts · graficos.ts · replay.ts · guia.ts', 'Árvores, cérebro ao vivo, gráficos, história da linhagem, este guia', 'Trees, live brain, charts, lineage story, this guide'],
      ['src/guarda.ts · colecao.ts', 'Mundo e criaturas guardados no navegador', 'World and creatures saved in the browser'],
      ['src/idioma.ts · ui.ts · cores.ts', 'Português e inglês, peças da interface, cores', 'Portuguese and English, interface pieces, colors'],
      ['testar.mjs', 'Todos os testes e medições, sem abrir janela', 'All tests and measurements, headless'],
    ] as const).map(([a, pt, en]) => [a, d(pt, en)])),
    h('Rodar e publicar', 'Run and publish'),
    formula('npm install\nnpm run dev      # abre o jogo no seu computador\nnpm test         # corpos e mundo (alguns minutos)\nnpm run build    # gera dist/', 'npm install\nnpm run dev      # opens the game on your computer\nnpm test         # bodies and world (a few minutes)\nnpm run build    # builds dist/'),
    p('Cada envio para o ramo main publica no GitHub Pages. Detalhes em docs/TECHNICAL.pt-br.md.', 'Every push to main publishes to GitHub Pages. Details in docs/TECHNICAL.md.'),
    el('p', {}, el('a', { href: 'https://github.com/AugustoBosa/evo-sim', target: '_blank', rel: 'noopener' }, 'github.com/AugustoBosa/evo-sim')),
  ];
}

function suporte(): Filho[] {
  const caso = (pt: string, en: string, ptR: string, enR: string) => el('details', {}, el('summary', {}, d(pt, en)), p(ptR, enR));
  return [
    h('Problemas comuns', 'Common problems'),
    caso('A página diz que não abriu a placa de vídeo', 'The page says it could not open the graphics card', 'Precisa de WebGPU: use Chrome, Edge ou Firefox atualizados, com aceleração por hardware ligada. No Firefox, o mundo demora uns 10 segundos para abrir. Safari, Linux e celular não foram testados.', 'WebGPU is required: use an up-to-date Chrome, Edge or Firefox with hardware acceleration on. In Firefox, the world takes about 10 seconds to open. Safari, Linux and phones are untested.'),
    caso('Está lento ou em câmera lenta', 'It is slow or in slow motion', 'Comece um mundo menor (“Trocar de mundo”), reduza a velocidade ou afaste menos. Em placa lenta a página desenha com menos pontos. Notebook com duas placas: no Windows o navegador costuma usar a fraca. Em Configurações > Sistema > Tela > Elementos gráficos, ponha o navegador em “Alto desempenho” e reabra-o. Em câmera lenta, o canto da tela mostra a placa em uso.', 'Start a smaller world (“Change world”), lower the speed or zoom in. On slow cards the page draws fewer pixels. Laptops with two cards: on Windows the browser usually picks the weak one. In Settings > System > Display > Graphics, set the browser to “High performance” and reopen it. In slow motion, the corner of the screen shows the card in use.'),
    caso('Todas morreram', 'They all died', 'Comece outro mundo, aumente a Luz do sol ou plante comida. Mundos pequenos são mais frágeis.', 'Start another world, raise Sunlight or plant food. Small worlds are more fragile.'),
    caso('Perdi meu mundo', 'I lost my world', 'Ele se guarda sozinho neste navegador (atual e anterior): veja “Mundo anterior”. Limpar os dados do navegador apaga. Para não perder, use “Salvar mundo” e “Abrir arquivo”.', 'It saves itself in this browser (current and previous): see “Previous world”. Clearing browser data erases it. To keep it safe, use “Save world” and “Open file”.'),
    caso('A placa de vídeo parou', 'The graphics card stopped', 'Recarregue a página: o mundo volta de onde foi guardado.', 'Reload the page: the world comes back from its last save.'),
    caso('Por que nada evolui?', 'Why is nothing evolving?', 'Órgãos novos levam muitas gerações. Aumente a velocidade, deixe o Ritmo da evolução acima de 0 e use um mundo maior.', 'New organs take many generations. Raise the speed, keep Pace of evolution above 0 and use a bigger world.'),
    h('Ajuda', 'Help'),
    el('p', {}, el('a', { href: 'https://github.com/AugustoBosa/evo-sim/issues', target: '_blank', rel: 'noopener' }, d('Relatar um problema ou sugerir algo no GitHub', 'Report a problem or suggest something on GitHub'))),
  ];
}

const ABAS: [string, string, () => Filho[]][] = [['Começar', 'Start', comeco], ['Evolução', 'Evolution', evolucao], ['Energia e contas', 'Energy and math', energia], ['Órgãos e membros', 'Organs and limbs', orgaos], ['Cérebro', 'Brain', cerebro], ['Repositório', 'Repository', repositorio], ['Suporte', 'Support', suporte]];

export function criarGuia() {
  const corpo = el('div', { className: 'manual' }), dlg = el<HTMLDialogElement>('dialog', { className: 'arvores' });
  let em = 0;
  function desenhar() {
    const titulo = d('Guia e suporte', 'Guide and support');
    dlg.setAttribute('aria-label', titulo);
    const abas = el('nav', { className: 'abas' }, ...ABAS.map(([pt, en], k) => { const b = el('button', { onclick: () => { em = k; desenhar(); } }, d(pt, en)); b.setAttribute('aria-pressed', String(k === em)); return b; }));
    dlg.replaceChildren(el('header', {}, el('h1', {}, titulo), abas, el('button', { onclick: () => dlg.close() }, 'Fechar')), corpo);
    corpo.replaceChildren(el('article', {}, ...ABAS[em][2]()));
    corpo.scrollTop = 0;
  }
  return { dlg, abrir() { desenhar(); dlg.showModal(); } };
}
