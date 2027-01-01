// Dois idiomas no desenvolvimento: português, que é o texto no código, e inglês, na tabela abaixo.
export type Lingua = 'pt' | 'en';
let atual: Lingua = navigator.language.startsWith('pt') ? 'pt' : 'en';
try { atual = (localStorage.getItem('evo-sim:lingua') as Lingua) || atual; } catch { /* sem armazenamento: fica a do navegador */ }
const marcar = () => { document.documentElement.lang = atual === 'pt' ? 'pt-BR' : 'en'; };
marcar();
export const lingua = () => atual;
export const local = () => (atual === 'pt' ? 'pt-BR' : 'en');
export function trocarLingua() {
  atual = atual === 'pt' ? 'en' : 'pt';
  marcar();
  try { localStorage.setItem('evo-sim:lingua', atual); } catch { /* idem */ }
}
// {0}, {1}… são os valores. Texto sem tradução na tabela sai como veio: nomes próprios e números passam por aqui também.
export const t = (pt: string, ...v: (string | number)[]) => (atual === 'pt' ? pt : EN[pt] ?? pt).replace(/\{(\d)\}/g, (_, k) => String(v[+k]));

const EN: Record<string, string> = {
  // avisos
  'Este navegador não abriu a placa de vídeo (WebGPU). Use o Chrome, o Edge ou o Firefox atualizados.': 'This browser could not open the graphics card (WebGPU). Use an up-to-date Chrome, Edge or Firefox.',
  'A placa de vídeo parou. Recarregue a página: o mundo volta de onde foi guardado.': 'The graphics card stopped. Reload the page: the world comes back from its last save.',
  'Este mundo ainda não foi guardado.': 'This world has not been saved yet.',
  'Outra aba já guarda o mundo. O desta aba não será guardado.': 'Another tab is already saving the world. The one in this tab will not be saved.',
  'O mundo será guardado sozinho neste navegador.': 'The world saves itself in this browser.',
  'Guardado neste navegador às {0}.': 'Saved in this browser at {0}.',
  'Guardado neste navegador às {0}. Mundo grande: guarda de novo a cada {1} segundos.': 'Saved in this browser at {0}. Large world: saves again every {1} seconds.',
  'A placa de vídeo não tem memória para um mundo deste tamanho. O de agora continua.': 'The graphics card has no memory for a world this size. The current one goes on.',
  'A placa de vídeo deste computador não aguenta este tamanho.': 'The graphics card in this computer cannot handle this size.',
  'Mundo enorme pode andar em câmera lenta. A velocidade aparece no canto da tela.': 'A huge world may run in slow motion. The speed shows in the corner of the screen.',
  'velocidade {0}x': 'speed {0}x',
  'Não consegui guardar o mundo: o navegador recusou ou está sem espaço.': 'Could not save the world: the browser refused or is out of space.',
  'De volta ao mundo guardado.': 'Back in your saved world.',
  'Não consegui abrir o mundo guardado. Este é novo.': 'Could not open the saved world. This is a new one.',
  'O mundo guardado não abriu desta vez, mas continua guardado. Este é outro e não será guardado. Recarregue a página para tentar de novo.': 'The saved world did not open this time, but it is still saved. This is another one and will not be saved. Reload the page to try again.',
  'Não consegui abrir o mundo anterior. O de agora continua.': 'Could not open the previous world. The current one goes on.',
  'Todas morreram. Comece outro mundo.': 'They all died. Start another world.',
  // painel do mundo
  'Até {0}': 'Up to {0}', 'Ver tudo': 'See it all', 'Outro mundo': 'New world', 'Mundo anterior': 'Previous world', 'Toque numa criatura para acompanhar.': 'Tap a creature to follow it.',
  'A que tem mais órgãos': 'The one with most organs', 'Árvore das espécies': 'Species tree', 'Alcance dos sentidos': 'Reach of senses', 'Feromônios': 'Pheromones', 'Ritmo da evolução (mutações)': 'Pace of evolution (mutations)',
  'Regiões': 'Regions', 'Água funda': 'Deep water', 'Raso': 'Shallows', 'Folhagem': 'Foliage', 'Fundo escuro': 'Dark bottom', 'Ver por dentro': 'See inside', 'Velocidade': 'Speed',
  'Vivas': 'Alive', 'Tempo': 'Time', 'Nasceram': 'Born', 'Morreram': 'Died', 'Geração mais nova': 'Newest generation', 'Do que morreram': 'Causes of death', 'Fome': 'Hunger', 'Velhice': 'Old age', 'Caça': 'Hunted', 'Veneno': 'Poison',
  'O que já surgiu': 'What has evolved', 'Nada ainda: todas são quase iguais à primeira célula.': 'Nothing yet: they are all much like the first cell.', 'menos de 1%': 'less than 1%',
  'Comida no mapa': 'Food on the map', 'Alga': 'Algae', 'Folha': 'Leaf', 'Fruto': 'Fruit', 'Carne': 'Meat', 'Carniça': 'Carrion', '{0} vivas': '{0} alive', '{0} corpos': '{0} bodies',
  'Trocar de mundo': 'Change world', 'Escolha o máximo de criaturas do mundo novo. Este fica guardado como anterior.': 'Choose the most creatures the new world can hold. This one is kept as the previous world.',
  // arquivo
  'Salvar em arquivo': 'Save to file', 'Para ter uma cópia segura ou levar o mundo a outro computador. Ao abrir um arquivo, o mundo atual fica guardado como anterior.': 'To keep a safe copy or take the world to another computer. When you open a file, the current world is kept as the previous one.',
  'Salvar mundo': 'Save world', 'Abrir arquivo': 'Open file', 'Arquivo {0} enviado para os seus downloads.': 'File {0} sent to your downloads.', 'Não consegui salvar o arquivo.': 'Could not save the file.', 'Abrindo o arquivo…': 'Opening the file…',
  'Este arquivo não é um mundo do evo-sim ou está estragado. O seu mundo continua aqui.': 'This file is not an evo-sim world, or it is damaged. Your world is still here.', 'Este mundo não pôde ser guardado. Salve em arquivo, ou repita para trocar e perdê-lo.': 'This world could not be saved. Save it to a file, or do it again to switch and lose it.', 'Mundo aberto do arquivo.': 'World opened from the file.',
  // gráficos, história, link, pausa e guia
  'Gráficos': 'Charts', 'Gráficos do mundo': 'World charts', 'Criaturas vivas': 'Living creatures', 'Mortes por minuto': 'Deaths per minute', 'Parte das vivas com cada órgão': 'Share of living creatures with each organ', 'Ver em tabela': 'See as table', '{0}: de {1} a {2}': '{0}: from {1} to {2}',
  'Ainda não há o que mostrar. O mundo anota os números a cada 10 segundos: volte daqui a pouco.': 'Nothing to show yet. The world notes its numbers every 10 seconds: come back in a moment.',
  'Ver a história': 'See its story', 'História da linhagem': 'Story of the lineage', 'Lugar na história': 'Place in the story', 'A história da criatura {0}': 'The story of creature {0}', 'Tocar': 'Play', 'Geração {0}, {1}. Nasceu aos {2}.': 'Generation {0}, {1}. Born at {2}.', 'Geração {0}: {1}': 'Generation {0}: {1}', 'nova espécie: {0}': 'new species: {0}',
  'Ainda igual à primeira.': 'Still like the first one.', 'É uma das primeiras: não tem ancestral.': 'It is one of the first: it has no ancestor.',
  'Copiar link deste tipo de mundo': 'Copy link to this kind of world', 'Link copiado. Ele leva a configuração, não esta história.': 'Link copied. It carries the settings, not this story.', 'Este link traz um mundo novo, de até {0} criaturas. O seu continua aqui até você trocar.': 'This link brings a new world, of up to {0} creatures. Yours stays here until you switch.', 'Começar o do link': 'Start the one from the link',
  'Pausar': 'Pause', 'Continuar': 'Resume', 'pausado': 'paused', 'Como funciona': 'How it works', 'Guia e suporte': 'Guide and support', 'Entendi': 'Got it',
  'Ninguém controla as criaturas: elas comem, têm filhas um pouco diferentes e morrem. O que ajuda a viver se espalha.': 'Nobody controls the creatures: they eat, have slightly different daughters and die. Whatever helps them live spreads.',
  'Toque numa criatura para ver a vida, o cérebro e a família dela. Arraste para andar; use a roda do mouse ou dois dedos para aproximar.': 'Tap a creature to see its life, brain and family. Drag to move; use the mouse wheel or two fingers to zoom.',
  'No painel, acelere o tempo, plante, ponha pedras ou solte criaturas suas. A barra de espaço pausa.': 'In the panel, speed up time, plant, add rocks or release creatures of your own. The space bar pauses.',
  'Por idade': 'By age', 'Por energia': 'By energy', 'recém-nascida': 'newborn', 'velha': 'old', 'faminta': 'starving', 'cheia': 'full',
  // cores
  'Cor das criaturas': 'Creature color', 'Natural, dos genes': 'Natural, from genes', 'Por espécie': 'By species', 'Por dieta': 'By diet', 'De tudo um pouco': 'A bit of everything', 'Outras espécies': 'Other species', 'O alimento que cada uma aproveita melhor.': 'The food each one makes best use of.',
  // mexer no mundo e coleção
  'Este mundo só existe neste navegador. Salve uma cópia em arquivo para não perder.': 'This world exists only in this browser. Save a copy to a file so you do not lose it.', 'Agora não': 'Not now',
  'Mexer no mundo': 'Change the world', 'Só observar': 'Just watch', 'Plantar': 'Plant', 'Pôr pedra': 'Add rock', 'Tirar pedra': 'Remove rock', 'O que plantar': 'What to plant', 'Tamanho do pincel': 'Brush size', 'Luz do sol': 'Sunlight', 'Parar': 'Stop',
  'Com pouca luz as plantas crescem devagar. Pedra barra o corpo e a vista, mas não o som nem o cheiro.': 'In dim light plants grow slowly. Rock blocks bodies and sight, but not sound or smell.',
  'Extinção em massa': 'Mass extinction', 'Confirmar: 9 em cada 10 morrem': 'Confirm: 9 in 10 will die', 'Desastre': 'Disaster', 'num desastre': 'in a disaster',
  'Toque ou arraste no mapa para plantar.': 'Tap or drag on the map to plant.', 'Arraste no mapa para pôr pedra.': 'Drag on the map to add rock.', 'Arraste no mapa para tirar pedra.': 'Drag on the map to remove rock.', 'Toque no mapa para soltar {0} {1}.': 'Tap the map to release {0} {1}.', 'O mundo está cheio. Espere alguma morrer.': 'The world is full. Wait for one to die.',
  'Suas criaturas': 'Your creatures', 'Guardar criatura': 'Keep this creature', 'Guardada': 'Kept', 'Coleção cheia: esqueça alguma antes': 'Collection full: forget one first', 'O navegador não deixou guardar': 'The browser refused to save it', 'Soltar': 'Release', 'Esquecer': 'Forget', 'Esquecer {0}': 'Forget {0}', 'Geração {0}': 'Generation {0}',
  'Escolha uma e toque no mapa para soltar. Elas valem em qualquer mundo.': 'Pick one and tap the map to release it. They work in any world.', 'Nenhuma ainda. Toque numa criatura do mundo e depois em “Guardar criatura”.': 'None yet. Tap a creature in the world, then “Keep this creature”.',
  // ficha
  'Fechar': 'Close', 'Família': 'Family', 'Espécies': 'Species', 'Cérebro agora': 'Brain right now', 'Verde aciona, vermelho freia. Quanto mais aceso, mais ativo.': 'Green drives, red holds back. The brighter, the more active.',
  'Comendo.': 'Eating.', 'Procurando comida.': 'Looking for food.', 'Geração {0}, {1} de vida, {2}.': 'Generation {0}, {1} old, {2}.', '1 filha': '1 daughter', '{0} filhas': '{0} daughters',
  'Tamanho': 'Size', '{0}% do adulto': '{0}% of adult', 'Reserva': 'Reserve', 'Estômago': 'Stomach', 'Gasto por segundo, quando adulta': 'Energy use per second, as an adult', 'Mover-se': 'Moving',
  'Morreu {0}. O corpo virou carne.': 'Died {0}. The body became meat.', 'de fome': 'of hunger', 'de velhice': 'of old age', 'caçada': 'hunted', 'envenenada': 'poisoned',
  'Corpo': 'Body', 'Pele': 'Skin', 'Olhos': 'Eyes', 'Boca': 'Mouth', 'Digestão': 'Digestion', 'Membros': 'Limbs', 'Faro': 'Smell', 'Ouvido': 'Hearing', 'Visão': 'Sight', 'Voz e feromônio': 'Voice and pheromone', 'Veneno e resistência': 'Poison and resistance', 'Cérebro': 'Brain', 'Cílios e flagelo': 'Cilia and flagellum',
  // cérebro
  'Cérebro com {0} ligações: {1}': 'Brain with {0} links: {1}', 'Neurônio {0}': 'Neuron {0}', 'Sempre': 'Always', 'Estômago cheio': 'Full stomach', 'Dor': 'Pain', 'Ritmo': 'Rhythm', 'Claridade': 'Brightness', 'Lado da luz': 'Light side',
  'Lado do cheiro de alga': 'Algae smell side', 'Cheiro de alga': 'Algae smell', 'Lado do cheiro de folha': 'Leaf smell side', 'Cheiro de folha': 'Leaf smell', 'Lado do cheiro de fruto': 'Fruit smell side', 'Cheiro de fruto': 'Fruit smell', 'Lado do cheiro de carne': 'Meat smell side', 'Cheiro de carne': 'Meat smell', 'Lado do cheiro de carniça': 'Carrion smell side', 'Cheiro de carniça': 'Carrion smell',
  'Lado do vermelho': 'Red side', 'Vermelho': 'Red', 'Lado do verde': 'Green side', 'Verde': 'Green', 'Lado do azul': 'Blue side', 'Azul': 'Blue', 'Lado do movimento': 'Motion side', 'Movimento': 'Motion', 'Fechar a boca': 'Close mouth', 'Lado do amarelo': 'Yellow side', 'Amarelo': 'Yellow', 'Lado do ciano': 'Cyan side', 'Ciano': 'Cyan', 'Lado do magenta': 'Magenta side', 'Magenta': 'Magenta',
  '{0} ligações e {1} neurônios internos. Sem limite: cresce enquanto compensar o custo.': '{0} links and {1} inner neurons. No limit: it grows as long as it is worth the cost.',
  'Desenvolvimento': 'Development', 'De 0 a 100% do máximo possível. Quanto maior, mais caro fica cada passo.': 'From 0 to 100% of the maximum possible. The higher, the more each step costs.',
  'Lado do ruído': 'Noise side', 'Ruído': 'Noise', 'Lado da voz': 'Voice side', 'Voz ouvida': 'Heard voice', 'Lado do feromônio 1': 'Pheromone 1 side', 'Lado do feromônio 2': 'Pheromone 2 side', 'Lado do feromônio 3': 'Pheromone 3 side',
  'Feromônio 1': 'Pheromone 1', 'Feromônio 2': 'Pheromone 2', 'Feromônio 3': 'Pheromone 3', 'Avançar': 'Go forward', 'Virar': 'Turn', 'Atacar': 'Attack', 'Chamar': 'Call', 'Soltar feromônio': 'Release pheromone', 'Feromônio': 'Pheromone',
  // órgãos
  'Corpo em segmentos': 'Segmented body', 'Corpo em aro': 'Hoop body', 'Membros em galho': 'Branching limbs', 'Pernas': 'Legs', 'Nadadeiras': 'Fins', 'Pinças': 'Claws', 'Flagelo': 'Flagellum', 'Olhos que veem formas': 'Eyes that see shapes', 'Faro forte': 'Strong smell', 'Voz': 'Voice', 'Filtro': 'Filter', 'Mandíbula': 'Jaw', 'Bico': 'Beak', 'Tromba': 'Proboscis', 'Pele dura': 'Hard skin', 'Espinhos': 'Spines', 'Neurônios internos': 'Inner neurons',
  // árvores
  'Árvores genealógicas': 'Family trees', 'Esticar o tempo': 'Stretch time', 'Mostrar': 'Show', 'As {0} maiores': 'Largest {0}', 'Árvore das espécies: {0} vivas, {1} ao todo': 'Species tree: {0} alive, {1} in all', 'extinta': 'extinct', 'e mais {0}': 'and {0} more',
  'Surgiu aos {0}, de {1}.': 'Appeared at {0}, from {1}.', 'Surgiu aos {0}.': 'Appeared at {0}.', '{0} vivas agora; no auge, {1}.': '{0} alive now; {1} at its peak.', 'Extinta aos {0}; no auge, {1}.': 'Extinct at {0}; {1} at its peak.', 'Ao todo, {0} nasceram.': '{0} born in all.',
  'Tem: {0}.': 'Has: {0}.', 'Uma célula simples.': 'A simple cell.', 'Acompanhar uma viva': 'Follow a living one', 'Acompanhar no mundo': 'Follow in the world', 'Família da criatura {0}': 'Family of creature {0}', 'Escolha uma criatura no mundo para ver a família dela.': 'Pick a creature in the world to see its family.',
  'Sem descendente vivo: o corpo dela não foi guardado': 'No living descendant: its body was not kept', 'viva há {0}': 'alive for {0}', 'morreu {0}, {1}': 'died {0}, {1}', 'Ir à primeira ancestral, {0} gerações antes': 'Go to the first ancestor, {0} generations back',
  'Mãe': 'Mother', 'Avó': 'Grandmother', 'Bisavó': 'Great-grandmother', 'Trisavó': 'Great-great-grandmother', 'Ela e as irmãs': 'It and its sisters', 'Ela': 'It', 'Filhas': 'Daughters', 'Netas': 'Granddaughters',
  '“?” é quem morreu sem deixar descendente vivo: a história fica, o corpo não.': '“?” died without living descendants: the story stays, the body does not.',
  // oficina
  'Oficina de corpos': 'Body workshop', 'Veja o que os genes conseguem formar. O mundo fica parado e continua quando você voltar.': 'See what the genes can form. The world pauses and goes on when you come back.', 'Voltar ao mundo': 'Back to the world',
  'Inéditas': 'Never seen', 'Linhagem': 'Lineage', 'Oficina': 'Workshop', 'Multidão': 'Crowd', 'Corpos sorteados, sem molde de nenhum animal. Toque num nome para mexer nele.': 'Random bodies, not modeled on any animal. Tap a name to edit it.', 'Sortear outros dez': 'Draw ten more',
  'Uma célula e suas descendentes, com mutações somadas ao acaso. Ainda não há seleção: é só o que os genes conseguem formar.': 'A cell and its descendants, with random mutations piling up. There is no selection here: only what the genes can form.', 'Outra linhagem': 'Another lineage', '{0} mutações': '{0} mutations',
  'Sortear': 'Draw', 'Mutar': 'Mutate', 'Transformar um corpo em outro': 'Turn one body into another', 'De': 'From', 'Para': 'To', 'Transformar': 'Transform', 'Corpos sorteados ao acaso. Arraste para andar e use a roda do mouse para aproximar.': 'Bodies drawn at random. Drag to move and use the mouse wheel to zoom.',
  'Olhos e boca': 'Eyes and mouth', 'Sentidos, voz e veneno': 'Senses, voice and poison', 'Digestão e crescimento': 'Digestion and growth', 'Membros, par {0}': 'Limbs, pair {0}', 'Criar este par': 'Create this pair',
  'Largura da cabeça': 'Head width', 'Largura 2': 'Width 2', 'Largura 3': 'Width 3', 'Largura 4': 'Width 4', 'Largura 5': 'Width 5', 'Largura da cauda': 'Tail width',
  'Comprimento': 'Length', 'Sustentação (mole → osso)': 'Support (soft → bone)', 'Força da onda': 'Wave strength', 'Atraso da onda': 'Wave delay', 'Cílios': 'Cilia', 'Olho': 'Eye', 'Olhos (frente → lados)': 'Eyes (front → sides)', 'Tamanho do olho': 'Eye size', 'Pares de olhos': 'Pairs of eyes',
  'Couro': 'Leather', 'Escamas': 'Scales', 'Carapaça': 'Shell', 'Cor': 'Color', 'Segunda cor': 'Second color', 'Saturação': 'Saturation', 'Manchas': 'Spots', 'Listras': 'Stripes', 'Corpo enrolado': 'Curled body', 'Olhos (cabeça → cauda)': 'Eyes (head → tail)', 'Lobos no contorno': 'Lobes on the outline', 'Quantos lobos': 'Number of lobes',
  'Digere alga': 'Digests algae', 'Digere folha': 'Digests leaf', 'Digere fruto': 'Digests fruit', 'Digere carne': 'Digests meat', 'Digere carniça': 'Digests carrion', 'Intestino (curto → longo)': 'Gut (short → long)', 'Gordura': 'Fat', 'Tamanho da filha': 'Daughter size',
  'Glândula de feromônio': 'Pheromone gland', 'Qual feromônio': 'Which pheromone', 'Resistência a veneno': 'Poison resistance',
  'Lugar (cabeça → cauda)': 'Place (head → tail)', 'Direção (frente → trás)': 'Direction (front → back)', 'Largura': 'Width', 'Rigidez (tentáculo → osso)': 'Stiffness (tentacle → bone)', 'Pé': 'Foot', 'Nadadeira': 'Fin', 'Pinça': 'Claw', 'Dobra': 'Bend', 'Fase': 'Phase', 'Torto': 'Lopsided', 'Tamanho do segundo': 'Size of the second', 'Bulbo na ponta': 'Bulb at the tip', 'Olho na ponta': 'Eye at the tip',
  'Célula': 'Cell', 'Célula com flagelo': 'Cell with flagellum', 'Catavento': 'Pinwheel', 'Galhada': 'Branches', 'Aro': 'Hoop', 'Contas': 'Beads', 'Candelabro': 'Candelabra', 'Desigual': 'Lopsided', 'Trevo': 'Clover', 'Véu': 'Veil',
  'Pele verde (vive de luz)': 'Green skin (lives on light)', 'Pele verde': 'Green skin', 'Braços em roda': 'Arms in a ring', 'Quantos braços na roda': 'Arms in the ring', 'Corpo em contas': 'Beaded body', 'Tipo de olho': 'Eye type', 'Nasce de outro membro': 'Grows from another limb', 'Engorda para a ponta': 'Widens to the tip', 'Gomos': 'Bulges',
};
