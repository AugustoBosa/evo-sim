// A página: o mundo (comida, regiões, vida e morte) e a oficina de corpos, onde nada come nem morre.
import './estilo.css';
import { alcances, F, FAIXAS, FAIXAS_MEMBRO, gasto, type Genes, graus, gravarCorpo, L, type Membro, misturar, MODELOS, mutar, ORGAOS, PARES, sortear } from './corpo';
import { abrirPlaca, type Bichos, criarBichos, LADO, tamanhoMundo } from './corpoGpu';
import { criarArvores } from './arvores';
import { criarCena } from './cenaGpu';
import { criarCores, criarPintor, css, ESCALA, type Medida, type Modo } from './cores';
import { esquecerCriatura, guardarCriatura, type Guardada, lerColecao } from './colecao';
import { cabem, COMIDAS, criarEco, type Eco, lerRetrato, REGIOES, type Ser, type Volta } from './eco';
import { diagrama } from './ficha';
import { criarGraficos } from './graficos';
import { criarGuia } from './guia';
import { abrirArquivo, comprimir, fixar, gravarVaga, type Guardado, lerVaga, pedirVez, type Vaga } from './guarda';
import { lingua, local, t, trocarLingua } from './idioma';
import { type Camera, criarPele, type Tintas } from './peleGpu';
import { criarReplay } from './replay';
import { criarRetratista } from './retrato';
import { internos } from './cerebro';
import { barra, el, type Filho, minutos, nome, num } from './ui';

const raiz = document.getElementById('raiz')!;

const modos = ['Mundo', 'Inéditas', 'Linhagem', 'Oficina', 'Multidão'] as const;
let modo: (typeof modos)[number] = 'Mundo', bichos: Bichos, cam: Camera = { x: 0, y: 0, esc: 30 }, raioX = 0, ritmo = 1;
let de = 0, para = 3, meio = 0, genes: Genes = structuredClone(MODELOS[0][1]), quantos = 1000;
let grade: [string, Genes][] = [], nitidez = 1; // nitidez: pontos desenhados por ponto da tela; cai sozinha em placa lenta
let area = { x: 0, y: 0, l: 1, a: 1 }; // parte da tela livre do painel, em pixels do canvas

const tela = el<HTMLCanvasElement>('canvas'), rotulos = el('div', { className: 'rotulos' }), painel = el('aside'), fps = el('span', { className: 'fps' });
const placa = await abrirPlaca().catch((e: Error) => { raiz.append(el('p', { className: 'aviso' }, 'Este navegador não abriu a placa de vídeo (WebGPU). Use o Chrome, o Edge ou o Firefox atualizados.')); throw e; });
const mira = el<HTMLCanvasElement>('canvas', { className: 'mira' }), ficha = el('aside', { className: 'ficha', hidden: true });
const pele = criarPele(placa.device, tela), cena = criarCena(placa.device, pele);
const retratar = criarRetratista(placa), novasArvores = () => criarArvores(retratar, (id) => { const s = eco?.lugares.find((x) => x?.id === id); if (s) { selecionar(s); aproximarDela(); } });
let arvores = novasArvores(), graficos = criarGraficos(), replay = criarReplay(placa);
const manual = criarGuia();
void placa.device.lost.then(() => raiz.append(el('p', { className: 'aviso parou', role: 'alert' }, 'A placa de vídeo parou. Recarregue a página: o mundo volta de onde foi guardado.')));
const faixa = el('div', { className: 'faixa', hidden: true, role: 'status' }); // o que o toque no mapa faz agora
const guia = el('section', { className: 'guia', hidden: true });
raiz.append(tela, mira, rotulos, faixa, guia, ficha, painel, fps, arvores.dlg, graficos.dlg, replay.dlg, manual.dlg);

// ---- ficha da criatura escolhida ----
const retratoVivo = el<HTMLCanvasElement>('canvas', { className: 'vivo-retrato', width: 600, height: 420 }), pele2 = criarPele(placa.device, retratoVivo), cena2 = criarCena(placa.device, pele2);
let camadas = { sentidos: true, feromonio: false }, cerebro: ReturnType<typeof diagrama> | null = null, olhada: Awaited<ReturnType<Eco['olhar']>> | null = null, dados = el('div', { className: 'vivo' }), raioRetrato = 0;
const caixa = (nome: string, valor: boolean, muda: (v: boolean) => void) => { const e = el<HTMLInputElement>('input', { type: 'checkbox', checked: valor }); e.onchange = () => muda(e.checked); return el('label', { className: 'caixa' }, e, nome); };
function selecionar(s: Ser | null) {
  if (escolhida && eco) eco.historia.soltar(escolhida.id);
  solta = false; escolhida = s && eco?.historia.segurar(s.id) ? s : null; olhada = null; dados = el('div', { className: 'vivo' });
  const mudou = ficha.hidden !== !escolhida;
  ficha.hidden = !escolhida;
  if (escolhida && eco) {
    const e = eco, q = escolhida, esp = e.historia.especies[e.historia.especie[q.id]];
    cerebro = diagrama(q.g.cerebro);
    ficha.replaceChildren(el('header', {}, el('h1', {}, `${esp.nome} ${q.id}`), el('button', { onclick: () => selecionar(null) }, 'Fechar')), retratoVivo,
      el('div', { className: 'par' }, el('button', { onclick: () => arvores.abrir(e, q.id, 1) }, 'Família'), el('button', { onclick: () => arvores.abrir(e, q.id, 0) }, 'Espécies')), el('div', { className: 'par' }, el('button', { onclick: () => replay.abrir(e, q.id) }, 'Ver a história'), el('button', { onclick: (ev: Event) => guardarEscolhida(esp.nome, q, ev.currentTarget as HTMLElement) }, 'Guardar criatura')),
      deslizante('Ver por dentro', [0, 1], raioRetrato, (v) => { raioRetrato = v; }), dados, el('h2', {}, 'Cérebro agora'), cerebro.desenho, el('p', { className: 'legenda' }, t('{0} ligações e {1} neurônios internos. Sem limite: cresce enquanto compensar o custo.', q.g.cerebro.length, internos(q.g.cerebro).length)), el('p', { className: 'legenda' }, 'Verde aciona, vermelho freia. Quanto mais aceso, mais ativo.'));
    ficha.scrollTop = 0;
  }
  if (mudou) medirTela();
  void girar();
}
const aproximarDela = () => { cam.esc = Math.max(cam.esc, 45 * devicePixelRatio * nitidez); };
// alcance dos sentidos da escolhida, desenhado por cima do mundo
function desenharMira(c: Camera) {
  const x = mira.getContext('2d')!;
  if (mira.width !== tela.width || mira.height !== tela.height) { mira.width = tela.width; mira.height = tela.height; } else x.clearRect(0, 0, mira.width, mira.height);
  if (eco && ponteiro && ferramenta !== 'ver') {
    const d = devicePixelRatio * nitidez;
    x.setLineDash([]); x.globalAlpha = 0.9; x.lineWidth = 1.5 * d; x.strokeStyle = '#f0bd58';
    x.beginPath(); x.arc(ponteiro[0] * d, ponteiro[1] * d, (ferramenta === 'soltar' ? 2.5 : raioPincel) * c.esc, 0, 7); x.stroke(); x.globalAlpha = 1;
  }
  if (!eco || !escolhida || !olhada || !camadas.sentidos) return;
  const W = eco.W, dif = (v: number) => v - W * Math.round(v / W), [hx, hy] = olhada.cabeca, ang = olhada.est[0], r0 = olhada.corpo[L.raio], px = tela.width / 2 + dif(hx + Math.cos(ang) * r0 - c.x) * c.esc, py = tela.height / 2 + dif(hy + Math.sin(ang) * r0 - c.y) * c.esc;
  const a = alcances(escolhida.g, eco.em(((hx % W) + W) % W, ((hy % W) + W) % W)[3]), k = devicePixelRatio * nitidez;
  x.lineWidth = 1.5 * k; x.font = `${12 * k}px "Segoe UI", sans-serif`; x.textAlign = 'center';
  for (const [nome, r, cor, campo, lado] of [['Faro', a.faro, '#f5b765', Math.PI, 1], ['Ouvido', a.ouvido, '#7cc4ff', Math.PI, -1], ['Visão', a.olho, '#fff3a0', a.campo, 0]] as const) {
    if (r <= 0) continue;
    x.beginPath();
    if (campo < Math.PI) x.moveTo(px, py);
    x.arc(px, py, r * c.esc, ang - campo, ang + campo); x.closePath();
    x.globalAlpha = 0.07; x.fillStyle = cor; x.fill(); x.globalAlpha = 0.75; x.strokeStyle = cor; x.setLineDash(campo < Math.PI ? [] : [6 * k, 5 * k]); x.stroke();
    x.globalAlpha = 1; x.fillStyle = cor;
    if (lado) x.fillText(t(nome), px, py + lado * r * c.esc + (lado > 0 ? 15 : -6) * k); else x.fillText(t(nome), px + Math.cos(ang) * (r * c.esc + 14 * k), py + Math.sin(ang) * (r * c.esc + 14 * k));
  }
}

// ---- mexer no mundo ----
type Ferramenta = 'ver' | 'plantar' | 'pedra' | 'tirar' | 'soltar';
let ferramenta: Ferramenta = 'ver', comidaPosta = 1, raioPincel = 3, solta1: Guardada | null = null, ponteiro: [number, number] | null = null, ultimaPlanta = 0;
const SOLTAS = 5; // criaturas soltas por toque: uma sozinha quase sempre morre
function usar(f: Ferramenta, g: Guardada | null = null) {
  ferramenta = f; solta1 = g;
  const diz = { ver: '', plantar: t('Toque ou arraste no mapa para plantar.'), pedra: t('Arraste no mapa para pôr pedra.'), tirar: t('Arraste no mapa para tirar pedra.'), soltar: t('Toque no mapa para soltar {0} {1}.', SOLTAS, g?.nome ?? '') }[f];
  faixa.hidden = f === 'ver';
  faixa.replaceChildren(el('span', {}, diz), el('button', { className: 'forte', onclick: () => usar('ver') }, 'Parar'));
  tela.classList.toggle('pinta', f !== 'ver');
  if (modo === 'Mundo') desenharPainel();
}
const noMundo = (cx: number, cy: number): [number, number] => { const c = camera(), d = devicePixelRatio * nitidez, v = (q: number) => ((q % bichos.W) + bichos.W) % bichos.W; return [v(c.x + (cx * d - tela.width / 2) / c.esc), v(c.y + (cy * d - tela.height / 2) / c.esc)]; };
// um toque do pincel, do ponto anterior até este: arrastar rápido não deixa buraco na pedra
function pintar(cx: number, cy: number, ax = cx, ay = cy) {
  if (!eco) return;
  if (ferramenta === 'plantar') {
    const agora = performance.now();
    if (agora - ultimaPlanta < 90) return;
    ultimaPlanta = agora;
    eco.plantar(...noMundo(cx, cy), raioPincel, comidaPosta, Math.max(1, Math.round((raioPincel * raioPincel) / (comidaPosta === 2 ? 8 : 3))));
  } else if (ferramenta === 'pedra' || ferramenta === 'tirar') {
    const passo = (raioPincel * 0.5 * cam.esc) / (devicePixelRatio * nitidez), q = Math.min(60, Math.max(1, Math.ceil(Math.hypot(cx - ax, cy - ay) / passo)));
    for (let k = 1; k <= q; k++) eco.pintar(...noMundo(ax + ((cx - ax) * k) / q, ay + ((cy - ay) * k) / q), raioPincel, ferramenta === 'tirar');
  }
}
function soltarAqui(cx: number, cy: number) {
  if (!eco || !solta1) return;
  const [x, y] = noMundo(cx, cy), g = solta1, W = eco.W, v = (q: number) => ((q % W) + W) % W;
  const feitas = eco.parir(Array.from({ length: SOLTAS }, (_, k) => ({ g: structuredClone(g.g), especie: g.nome, x: v(x + 2 * Math.cos(k * 1.257)), y: v(y + 2 * Math.sin(k * 1.257)) })));
  faixa.firstElementChild!.textContent = feitas.length ? t('Toque no mapa para soltar {0} {1}.', SOLTAS, g.nome) : t('O mundo está cheio. Espere alguma morrer.');
  void girar();
}
let armada = 0; // extinção em massa pede um segundo toque, em até 4 segundos
function extincao(b: HTMLElement) {
  if (performance.now() > armada) { armada = performance.now() + 4000; b.textContent = t('Confirmar: 9 em cada 10 morrem'); setTimeout(() => { b.textContent = t('Extinção em massa'); }, 4000); return; }
  armada = 0; b.textContent = t('Extinção em massa');
  eco?.extinguir(0.9);
}
function guardarEscolhida(nome: string, s: Ser, b: HTMLElement) {
  try { guardarCriatura(nome, s.geracao, s.g); b.textContent = t('Guardada'); }
  catch (e) { b.textContent = t((e as Error).message === 'cheia' ? 'Coleção cheia: esqueça alguma antes' : 'O navegador não deixou guardar'); }
  desenharPainel();
}
const fotos = new Map<number, HTMLCanvasElement>(); // o painel se refaz a toda hora; o retrato, não
const foto = (c: Guardada) => { let f = fotos.get(c.id); if (!f || !(f.dataset.pronto || f.isConnected)) fotos.set(c.id, f = retratar(c.g)); return f; };
function colecao(): Filho[] {
  const l = lerColecao();
  return [el('p', {}, l.length ? 'Escolha uma e toque no mapa para soltar. Elas valem em qualquer mundo.' : 'Nenhuma ainda. Toque numa criatura do mundo e depois em “Guardar criatura”.'),
    el('ul', { className: 'colecao' }, ...l.map((c) => {
      const solta = el('button', { className: 'criatura', title: t('Soltar'), onclick: () => (solta1?.id === c.id ? usar('ver') : usar('soltar', c)) }, foto(c), el('span', {}, el('b', {}, c.nome), el('small', {}, t('Geração {0}', c.geracao))));
      solta.setAttribute('aria-pressed', String(solta1?.id === c.id));
      const esquece = el('button', { onclick: () => { try { esquecerCriatura(c.id); } catch { /* o navegador recusou: ela continua na lista */ } if (solta1?.id === c.id) usar('ver'); else desenharPainel(); } }, 'Esquecer');
      esquece.setAttribute('aria-label', t('Esquecer {0}', c.nome));
      return el('li', {}, solta, esquece);
    }))];
}

// ---- mundo ----
const NOME_COMIDA = { alga: 'Alga', folha: 'Folha', fruto: 'Fruto', carne: 'Carne', carnica: 'Carniça' };
const colorir = criarCores(COMIDAS.map((q) => NOME_COMIDA[q]), 'De tudo um pouco', 'Outras espécies'), legenda = el('div', { className: 'vivo' });
let modoCor: Modo | Medida = 'natural', tintas: Tintas | undefined;
const pintar1 = criarPintor(placa.device), PONTAS = { idade: ['recém-nascida', 'velha'], energia: ['faminta', 'cheia'] };
// refaz as cores e a legenda; chamada a cada leitura do mundo, que é quando alguém nasce ou morre
function pintarBichos() {
  if (!eco) return;
  if (modoCor === 'idade' || modoCor === 'energia') {
    const [a, z] = ESCALA[modoCor].map(css), [de, ate] = PONTAS[modoCor];
    tintas = pintar1(eco, modoCor); legenda.hidden = false;
    legenda.replaceChildren(el('div', { className: 'escala' }, el('i', { style: `background:linear-gradient(90deg in oklab, ${a}, ${z})` }), el('span', {}, de), el('span', {}, ate)));
    return;
  }
  const r = colorir(eco, modoCor);
  tintas = r.tintas;
  legenda.hidden = !r.legenda.length;
  legenda.replaceChildren(...(modoCor === 'dieta' ? [el('p', {}, 'O alimento que cada uma aproveita melhor.')] : []), el('ul', {}, ...r.legenda.map((i) => el('li', { style: `--c:${css(i.cor)}` }, i.nome, el('span', {}, num(i.vivas))))));
}
let eco: Eco | null = null, escolhida: Ser | null = null, lugares = 1000, mutacao = 2, vivo = el('div', { className: 'vivo' });
let abrindo = 0, pausado: Eco | null = null; // pausado: o mundo espera enquanto a oficina está aberta
// ---- guardar no navegador ----
let minhaVez = false, naVaga: Eco | null = null, disco: Promise<unknown> = Promise.resolve(), temAnterior = false;
const recado = el('p', { className: 'recado' }, 'Este mundo ainda não foi guardado.');
const outraAba = 'Outra aba já guarda o mundo. O desta aba não será guardado.';
// Lembrete de copiar para um arquivo: o navegador pode perder o que guarda. Conta as vezes em que o mundo andou e foi guardado, uma a cada 30 s
const LEMBRAR = 40, semCopia = new WeakMap<Eco, number>(), lembrete = el('div', { className: 'lembrete', hidden: true }, el('p', {}, 'Este mundo só existe neste navegador. Salve uma cópia em arquivo para não perder.'), el('div', { className: 'par' }, el('button', { className: 'forte', onclick: () => void salvarEmArquivo() }, 'Salvar mundo'), el('button', { onclick: () => copiado() }, 'Agora não')));
let estragada = -1; // tamanho do arquivo atual que não deu para ler: o próximo mundo guardado toma o lugar dele, em vez de empurrá-lo para cima do anterior
const naoAbriu = 'O mundo guardado não abriu desta vez, mas continua guardado. Este é outro e não será guardado. Recarregue a página para tentar de novo.';
let substituto: Eco | null = null; // mundo que está no lugar de um guardado que só não abriu agora: não pode gravar por cima
const copiado = (e = eco) => { if (e) semCopia.set(e, 0); lembrete.hidden = true; void guardar(); };
let fixo: Promise<boolean> | null = null, guardouEm = -1;
const CADA = 30; // segundos entre uma gravação e outra; se gravar demora, espera 20 vezes o que ela levou
let cada = CADA, ultimaVez = performance.now();
// Tira o retrato já; comprime e grava depois, um de cada vez, sem segurar o jogo. Devolve se guardou.
function guardar(e = eco ?? pausado): Promise<boolean> {
  if (!e || !minhaVez || e === substituto) return Promise.resolve(false);
  const n = e.n, passo = e.b.passo, pop = e.pop, t0 = ultimaVez = performance.now(), bruto = e.retrato();
  bruto.catch(() => {}); // quem trata a falha é a fila abaixo
  const feito = disco.then(async () => {
    const arq = await comprimir(await bruto);
    if (naVaga !== e) {
      const velho = await lerVaga('atual');
      if (velho && velho.arq.size !== estragada) { await gravarVaga('anterior', velho); if (!temAnterior) { temAnterior = true; if (modo === 'Mundo') desenharPainel(); } }
      naVaga = e;
    }
    const vezes = (semCopia.get(e) ?? 0) + +(passo !== guardouEm);
    semCopia.set(e, vezes); guardouEm = passo;
    await gravarVaga('atual', { arq, n, passo, pop, semCopia: vezes }); estragada = -1;
    if (e === eco) lembrete.hidden = vezes < LEMBRAR;
    fixo ??= fixar(); // sem esperar: o Firefox pergunta a quem usa, e sem resposta nada mais seria guardado
    cada = Math.max(CADA, Math.ceil((performance.now() - t0) / 500) * 10);
    const hora = new Date().toLocaleTimeString(local(), { hour: '2-digit', minute: '2-digit' });
    recado.textContent = cada > CADA ? t('Guardado neste navegador às {0}. Mundo grande: guarda de novo a cada {1} segundos.', hora, cada) : t('Guardado neste navegador às {0}.', hora);
    return true;
  }).catch((erro) => { console.error(erro); recado.textContent = t('Não consegui guardar o mundo: o navegador recusou ou está sem espaço.'); return false; });
  disco = feito;
  return feito;
}
setInterval(() => { if (!document.hidden && eco && performance.now() - ultimaVez >= cada * 1000) void guardar(); }, 1000);
document.addEventListener('visibilitychange', () => { if (document.hidden) void guardar(); }); // a aba pode ser fechada a seguir

let solNovo = 1; // luz do próximo mundo novo; só um link pede outra
async function criarOuVoltar(de: Vaga | null) {
  const criar = async () => { const e = await criarEco(placa, lugares, { mutacao }); e.b.sol = solNovo; solNovo = 1; return e; };
  let g: Guardado | null = null, volta: Volta | null = null;
  try {
    g = de && (await lerVaga(de));
    if (!g) return await criar();
    volta = lerRetrato(await abrirArquivo(g.arq));
    const e = await criarEco(placa, volta.cab.n, { mutacao: volta.cab.mutacao, volta });
    lugares = e.n; mutacao = e.mutacao;
    semCopia.set(e, g.semCopia ?? 0);
    if (minhaVez) { if (de === 'atual') naVaga = e; recado.textContent = t('De volta ao mundo guardado.'); } // sem a vez, esta é uma cópia: não pode gravar por cima da outra aba
    return e;
  } catch (erro) {
    if (!de || eco) throw erro; // o mundo que está na tela continua
    console.warn(erro);
    const e = await criar();
    if (g && !volta) { estragada = g.arq.size; recado.textContent = t('Não consegui abrir o mundo guardado. Este é novo.'); }
    else { substituto = e; recado.textContent = t(naoAbriu); }
    return e;
  }
}
// O mundo de antes só sai da tela depois de guardado. Um mundo que mal começou não vale a vaga de outro.
const valeGuardar = () => naVaga === eco || (eco?.b.passo ?? 0) > 7200;
let insiste = 0; // até quando repetir a troca vale mesmo sem guardar: quem usa um navegador que recusa gravar não pode ficar preso
async function podeSair() {
  if ((await guardar()) || !valeGuardar() || performance.now() < insiste) { insiste = 0; avisoArquivo.textContent = ''; return true; }
  insiste = performance.now() + 30000;
  avisoArquivo.textContent = t('Este mundo não pôde ser guardado. Salve em arquivo, ou repita para trocar e perdê-lo.');
  return false;
}
async function trocarMundo(de: Vaga | null) {
  if ((de || valeGuardar()) && !(await podeSair())) return;
  selecionar(null);
  try { await abrirMundo(de); }
  catch (erro) { console.warn(erro); if (eco) lugares = eco.n; recado.textContent = t(de && (erro as Error).message !== 'sem memória' ? 'Não consegui abrir o mundo anterior. O de agora continua.' : 'A placa de vídeo não tem memória para um mundo deste tamanho. O de agora continua.'); desenharPainel(); }
}
async function abrirMundo(de: Vaga | null, pronto?: Eco) {
  const vez = ++abrindo, novo = pronto ?? (await criarOuVoltar(de));
  const s = novo.lugares.find((x) => x), [x, y] = s ? await novo.onde(s.slot) : [novo.W / 2, novo.W / 2];
  if (vez !== abrindo || modo !== 'Mundo') { novo.fechar(); return; }
  if (eco) eco.fechar(); else bichos?.fechar();
  eco = novo; bichos = novo.b; ultimoGiro = 0; pausar(false); lembrete.hidden = (semCopia.get(novo) ?? 0) < LEMBRAR; pintarBichos(); escolhida = null; selecionar(null); desenharPainel();
  cam = { x, y, esc: 26 * devicePixelRatio * nitidez };
  void girar();
}
// ---- link: leva a configuração do mundo, não a história dele ----
interface Pedido { n: number; m: number; sol: number }
let pedido: Pedido | null = null;
// o endereço pode ter qualquer coisa: só vale número, dentro do que existe no painel e do que a placa aguenta
function lerLink(): Pedido | null {
  const p = new URLSearchParams(location.hash.slice(1)), v = (c: string, a: number, z: number, falta: number) => { const q = parseFloat(p.get(c) ?? ''); return Number.isFinite(q) ? Math.min(z, Math.max(a, q)) : falta; };
  if (!p.has('n')) return null;
  history.replaceState(null, '', location.pathname + location.search); // recarregar volta ao mundo guardado, não ao link
  const n = Math.round(v('n', 300, Math.min(300000, cabem(placa.device)), 0));
  return n ? { n, m: v('m', 0, 3, 2), sol: v('sol', 0, 2, 1) } : null;
}
async function copiarLink() {
  const url = `${location.origin}${location.pathname}#n=${eco?.n ?? lugares}&m=${mutacao}&sol=${eco?.b.sol ?? 1}`;
  try { await navigator.clipboard.writeText(url); avisoArquivo.textContent = t('Link copiado. Ele leva a configuração, não esta história.'); }
  catch { avisoArquivo.textContent = url; }
}
async function abrirPedido() {
  if (!pedido) return;
  const p = pedido, era = eco, antes = [lugares, mutacao];
  lugares = p.n; mutacao = p.m; solNovo = p.sol;
  await trocarMundo(null);
  if (eco === era) { [lugares, mutacao] = antes; solNovo = 1; } else pedido = null; // não trocou: o recado explica, e o pedido continua de pé
  desenharPainel();
}
const convite = () => (pedido ? [el('div', { className: 'lembrete convite' }, el('p', {}, t('Este link traz um mundo novo, de até {0} criaturas. O seu continua aqui até você trocar.', num(pedido.n))), el('div', { className: 'par' }, el('button', { className: 'forte', onclick: () => void abrirPedido() }, 'Começar o do link'), el('button', { onclick: () => { pedido = null; desenharPainel(); } }, 'Agora não')))] : []);
addEventListener('hashchange', () => { const p = lerLink(); if (p) { pedido = p; if (modo === 'Mundo') desenharPainel(); } });
// ---- arquivo ----
const avisoArquivo = el('p', { role: 'status', className: 'recado' }), escolheArquivo = el<HTMLInputElement>('input', { type: 'file', hidden: true }); // sem filtro de extensão: o iPhone não deixaria escolher um .evo
escolheArquivo.onchange = () => { const f = escolheArquivo.files?.[0]; escolheArquivo.value = ''; if (f) void abrirDeArquivo(f); };
async function salvarEmArquivo() {
  const e = eco;
  if (!e) return;
  const minutos = Math.floor(e.b.passo / 3600);
  try {
    const a = el<HTMLAnchorElement>('a', { href: URL.createObjectURL(await comprimir(await e.retrato())), download: `evo-sim-${new Date().toLocaleDateString('sv')}-${minutos}min.evo` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    avisoArquivo.textContent = t('Arquivo {0} enviado para os seus downloads.', a.download);
    copiado(e);
  } catch (erro) { console.error(erro); avisoArquivo.textContent = t('Não consegui salvar o arquivo.'); }
}
// O mundo do arquivo é montado inteiro antes de mexer no atual: se estiver estragado, nada se perde.
async function abrirDeArquivo(f: Blob) {
  avisoArquivo.textContent = t('Abrindo o arquivo…');
  let novo: Eco;
  try { const volta = lerRetrato(await abrirArquivo(f)); novo = await criarEco(placa, volta.cab.n, { mutacao: volta.cab.mutacao, volta }); }
  catch (erro) { console.warn(erro); avisoArquivo.textContent = t('Este arquivo não é um mundo do evo-sim ou está estragado. O seu mundo continua aqui.'); return; }
  if (!(await podeSair())) { novo.fechar(); return; }
  lugares = novo.n; mutacao = novo.mutacao;
  selecionar(null);
  await abrirMundo(null, novo);
  if (eco === novo) await guardar(); // já: é ao guardar o novo que o de antes vira o anterior
  avisoArquivo.textContent = eco === novo ? t('Mundo aberto do arquivo.') : '';
}
// lê o mundo, faz nascer e morrer e atualiza o painel, sem parar o desenho
let girando = false, ultimoGiro = 0;
async function girar() {
  if (girando || !eco) return;
  girando = true;
  const e = eco;
  try {
    const l = await e.ciclo(), s = escolhida, o = s && e.lugares[s.slot] === s ? await e.olhar(s.slot) : null;
    if (e !== eco) return;
    ultimoGiro = e.b.passo;
    pintarBichos(); graficos.atualizar();
    const partes: Filho[] = [
      ...(e.pop ? [] : [el('p', { className: 'recado' }, 'Todas morreram. Comece outro mundo.')]),
      el('dl', {}, ...[['Vivas', num(e.pop)], ['Tempo', minutos(l.passo / 60)], ['Nasceram', num(e.nascimentos)], ['Morreram', `${num(e.nascimentos - e.pop)}`], ['Geração mais nova', num(e.lugares.reduce((m, x) => (x && x.geracao > m ? x.geracao : m), 0))]].flatMap(([a, b]) => [el('dt', {}, a), el('dd', {}, b)])),
      el('h2', {}, 'Do que morreram'), ...([['Fome', 'fome'], ['Velhice', 'velhice'], ['Caça', 'caca'], ['Veneno', 'veneno'], ['Desastre', 'desastre']] as const).filter(([, k]) => k !== 'desastre' || e.mortes[k]).map(([a, k]) => barra(a, num(e.mortes[k]), [['neutra', e.mortes[k] / Math.max(1, e.nascimentos - e.pop)]])),
      el('h2', {}, 'O que já surgiu'), ...surgiu(e),
      el('h2', {}, 'Comida no mapa'), el('ul', {}, ...COMIDAS.map((q, k) => el('li', { className: q }, NOME_COMIDA[q], el('span', {}, num(l.comida.pedacos[k]))))),
    ];
    if (s && s === escolhida) {
      if (!o || e.lugares[s.slot] !== s) dados.replaceChildren(el('p', {}, t('Morreu {0}. O corpo virou carne.', t(['', 'de fome', 'de velhice', 'caçada', 'envenenada', 'num desastre'][e.historia.motivo[s.id]]))));
      else {
        const { vida, est } = o, G = s.g, g = gasto(G), corpo = vida[1], adulto = o.corpo[L.adulto], cabe = o.corpo[L.estomago] * corpo / adulto, cheio = COMIDAS.map((_, k) => vida[2 + k]), maior = Math.max(g.andar, ...Object.values(g.partes)), filhas = e.historia.filhas(s.id).length;
        dados.replaceChildren(
          el('p', {}, `${t(est[3] > 0.5 ? 'Comendo.' : 'Procurando comida.')} ${t('Geração {0}, {1} de vida, {2}.', s.geracao, minutos(vida[7] / 60), filhas === 1 ? t('1 filha') : t('{0} filhas', filhas))}`),
          barra('Tamanho', t('{0}% do adulto', num((100 * corpo) / adulto)), [['neutra', corpo / adulto]]),
          barra('Reserva', num(vida[0]), [['reserva', vida[0] / (corpo * (0.9 + 0.8 * G.gordura))]]),
          barra('Estômago', `${num((100 * cheio.reduce((a, b) => a + b, 0)) / cabe)}%`, COMIDAS.map((q, k) => [q, cheio[k] / cabe])),
          el('h2', {}, 'Gasto por segundo, quando adulta'),
          ...[...Object.entries(g.partes), ['Mover-se', g.andar] as const].filter(([, q]) => q > 0.005).sort((a, b) => b[1] - a[1]).map(([nome, q]) => barra(nome, num(q * 60), [['neutra', q / maior]])),
          el('h2', {}, 'Desenvolvimento'), el('p', { className: 'legenda' }, 'De 0 a 100% do máximo possível. Quanto maior, mais caro fica cada passo.'),
          ...graus(G).filter(([, q]) => q > 0.02).sort((a, b) => b[1] - a[1]).map(([nome, q]) => barra(nome, `${num(q * 100)}%`, [['reserva', q]])));
      }
    }
    vivo.replaceChildren(...partes);
  } catch (erro) { if (e === eco) throw erro; /* o mundo trocou no meio da leitura */ } finally { girando = false; }
}
// parte das criaturas vivas que tem cada órgão, do mais comum ao mais raro
function surgiu(e: Eco) {
  const l = ORGAOS.map(([q], k) => [q, e.tem[k] / Math.max(1, e.pop)] as const).filter(([, p]) => p > 0).sort((a, b) => b[1] - a[1]);
  return l.length ? l.map(([q, p]) => barra(q, p < 0.01 ? 'menos de 1%' : `${num(p * 100)}%`, [['reserva', p]])) : [el('p', {}, 'Nada ainda: todas são quase iguais à primeira célula.')];
}
function maisComplexa() {
  let melhor: Ser | null = null, mais = -1;
  for (const s of eco?.lugares ?? []) if (s) { let q = 0; for (let v = s.orgaos; v; v &= v - 1) q++; if (q > mais) { mais = q; melhor = s; } }
  if (melhor) { selecionar(melhor); aproximarDela(); }
}
async function escolher(cx: number, cy: number) {
  if (!eco) return;
  const e = eco, c = camera(), d = devicePixelRatio * nitidez, x = c.x + (cx * d - tela.width / 2) / c.esc, y = c.y + (cy * d - tela.height / 2) / c.esc;
  const s = await e.achar(x, y, Math.max(1.2, 24 * devicePixelRatio / c.esc));
  if (e === eco) selecionar(s);
}

function trocar(lista: Genes[], W: number, casas?: [number, number][]) {
  abrindo++;
  if (eco) { void guardar(eco); pausado = eco; eco = null; } else bichos?.fechar();
  const d = new Float32Array(lista.length * F);
  lista.forEach((g, k) => gravarCorpo(d, k, g));
  bichos = criarBichos(placa, d, W, casas);
  bichos.passar(40);
}
const COL = () => (area.l > area.a * 1.25 ? 5 : area.l > area.a * 0.75 ? 3 : 2), PASSO = 11.5;
const PASSOS = [0, 15, 40, 80, 130, 200, 300, 420, 560, 720];
function sortearGrade() {
  if (modo === 'Inéditas') { grade = Array.from({ length: 10 }, () => [nome(), sortear()]); return; }
  let g = MODELOS[0][1], feitos = 0;
  grade = PASSOS.map((n) => { for (; feitos < n; feitos++) g = mutar(g); return [n ? t('{0} mutações', n) : 'Célula', g]; });
}
const emGrade = () => modo === 'Inéditas' || modo === 'Linhagem';
function montar() {
  medirTela();
  rotulos.replaceChildren();
  if (modo === 'Mundo') { if (pausado) { bichos.fechar(); eco = pausado; pausado = null; bichos = eco.b; cam = camMundo; ultimoGiro = 0; void girar(); } else if (!eco) void abrirMundo('atual'); return; }
  if (emGrade()) {
    const col = COL(), lin = Math.ceil(grade.length / col), W = Math.ceil((Math.max(col, lin) * PASSO + 20) / LADO) * LADO;
    trocar(grade.map(([, g]) => g), W, grade.map((_, k) => [((k % col) + 0.5) * PASSO, (Math.floor(k / col) + 0.5) * PASSO]));
    bichos.raioCasa = 1.8;
    rotulos.append(...grade.map(([nome, g]) => el('button', { onclick: () => { genes = structuredClone(g); ir('Oficina'); } }, nome)));
  } else if (modo === 'Oficina') trocar([genes], 32 * LADO, [[50, 50]]);
  else trocar(Array.from({ length: quantos }, () => sortear()), tamanhoMundo(quantos));
  enquadrar();
}
function enquadrar() {
  const W = emGrade() ? COL() * PASSO : modo === 'Oficina' ? 15 : bichos.W, A = emGrade() ? Math.ceil(grade.length / COL()) * PASSO : W;
  cam = { x: modo === 'Oficina' ? 50 : W / 2, y: modo === 'Oficina' ? 50 : A / 2, esc: Math.min(area.l / W, area.a / A) };
}
// câmera deslocada: o centro do que se vê fica no meio da parte livre
const camera = (): Camera => ({ esc: cam.esc, x: cam.x + (tela.width / 2 - area.x - area.l / 2) / cam.esc, y: cam.y + (tela.height / 2 - area.y - area.a / 2) / cam.esc });
function medirTela() {
  const d = devicePixelRatio * nitidez, estreito = innerWidth < 760, p = (estreito && !ficha.hidden ? ficha : painel).getBoundingClientRect(), f = ficha.hidden || estreito ? 0 : ficha.getBoundingClientRect().width;
  tela.width = Math.max(1, Math.round(innerWidth * d)); tela.height = Math.max(1, Math.round(innerHeight * d));
  area = estreito ? { x: 0, y: 0, l: tela.width, a: tela.height - p.height * d } : { x: f * d, y: 0, l: Math.max(1, tela.width - (p.width + f) * d), a: tela.height };
}
let camMundo = cam;
const ir = (m: typeof modo) => { selecionar(null); if (m !== 'Mundo') usar('ver'); if (eco && m !== 'Mundo') camMundo = cam; modo = m; ritmo = Math.min(ritmo, m === 'Mundo' ? 20 : 3); if (emGrade()) sortearGrade(); desenharPainel(); montar(); };
const mudou = () => { gravarCorpo(bichos.corpos, 0, genes); bichos.mudou(0); };

function deslizante(nome: string, [a, b]: readonly [number, number, ...unknown[]], valor: number, muda: (v: number) => void, passo = (b - a) / 200) {
  const e = el<HTMLInputElement>('input', { type: 'range', min: String(a), max: String(b), step: String(passo) });
  e.value = String(valor);
  e.oninput = () => muda(+e.value);
  return el('label', {}, nome, e);
}
const escolha = (nome: string, valor: number, muda: (k: number) => void) => { const s = el<HTMLSelectElement>('select', {}, ...MODELOS.map(([n], k) => el('option', { value: String(k) }, n))); s.value = String(valor); s.onchange = () => muda(+s.value); return el('label', {}, nome, s); };
const grupo = (nome: string, ...f: Filho[]) => el('details', {}, el('summary', {}, nome), ...f);

function desenharPainel() {
  const abertos = [...painel.querySelectorAll('details[open] > summary')].map((s) => s.textContent);
  const abas = el('nav', {}, ...modos.slice(1).map((m) => { const b = el('button', { onclick: () => ir(m) }, m); b.setAttribute('aria-pressed', String(m === modo)); return b; }));
  const vista = [deslizante('Velocidade', [0, modo === 'Mundo' ? 20 : 3], ritmo, (v) => { ritmo = v; pausar(false); }, 0.25), deslizante('Ver por dentro', [0, 1], raioX, (v) => { raioX = v; })];
  let meu: Filho[] = [];
  const qual = el<HTMLSelectElement>('select', {}, ...COMIDAS.map((q, k) => el('option', { value: String(k + 1) }, NOME_COMIDA[q]))), comidas = el('label', {}, 'O que plantar', qual);
  qual.value = String(comidaPosta); qual.onchange = () => { comidaPosta = +qual.value; usar('plantar'); };
  const cores = el<HTMLSelectElement>('select', {}, ...([['natural', 'Natural, dos genes'], ['especie', 'Por espécie'], ['dieta', 'Por dieta'], ['idade', 'Por idade'], ['energia', 'Por energia']] as const).map(([value, n]) => el('option', { value }, n)));
  cores.value = modoCor; cores.onchange = () => { modoCor = cores.value as typeof modoCor; pintarBichos(); };
  if (modo === 'Mundo') meu = [
    ...convite(), el('div', { className: 'par' }, botaoPausa, el('button', { onclick: () => mostrarGuia(true) }, 'Como funciona')), recado, lembrete, ...vista, el('label', {}, 'Cor das criaturas', cores), legenda, deslizante('Ritmo da evolução (mutações)', [0, 3], mutacao, (v) => { mutacao = v; if (eco) eco.mutacao = v; }, 0.25),
    el('p', {}, 'Toque numa criatura para acompanhar.'),
    el('div', { className: 'par' }, el('button', { onclick: maisComplexa }, 'A que tem mais órgãos'), el('button', { className: 'forte', onclick: () => { if (eco) arvores.abrir(eco, escolhida?.id); } }, 'Árvore das espécies')),
    el('div', { className: 'par' }, caixa('Alcance dos sentidos', camadas.sentidos, (v) => { camadas.sentidos = v; }), caixa('Feromônios', camadas.feromonio, (v) => { camadas.feromonio = v; })),
    el('div', { className: 'par' }, el('button', { onclick: () => { if (eco) graficos.abrir(eco); } }, 'Gráficos'), el('button', { onclick: () => { selecionar(null); if (eco) cam = { x: eco.W / 2, y: eco.W / 2, esc: Math.min(area.l, area.a) / eco.W }; } }, 'Ver tudo')),
    grupo('Mexer no mundo',
      el('div', { className: 'par quebra' }, ...([['ver', 'Só observar'], ['plantar', 'Plantar'], ['pedra', 'Pôr pedra'], ['tirar', 'Tirar pedra']] as const).map(([f, n]) => { const b = el('button', { onclick: () => usar(f) }, n); b.setAttribute('aria-pressed', String(f === ferramenta)); return b; })),
      comidas, deslizante('Tamanho do pincel', [1, 12], raioPincel, (v) => { raioPincel = v; }), deslizante('Luz do sol', [0, 2], eco?.b.sol ?? 1, (v) => { if (eco) eco.b.sol = v; }, 0.05),
      el('p', {}, 'Com pouca luz as plantas crescem devagar. Pedra barra o corpo e a vista, mas não o som nem o cheiro.'),
      el('button', { className: 'perigo', onclick: (e: Event) => extincao(e.currentTarget as HTMLElement) }, 'Extinção em massa')),
    grupo('Suas criaturas', ...colecao()),
    vivo, el('h2', {}, 'Regiões'), el('ul', {}, ...REGIOES.map((r, k) => el('li', { className: `r${k}` }, r))),
    el('h2', {}, 'Salvar em arquivo'), el('p', {}, 'Para ter uma cópia segura ou levar o mundo a outro computador. Ao abrir um arquivo, o mundo atual fica guardado como anterior.'),
    el('div', { className: 'par' }, el('button', { onclick: () => void salvarEmArquivo() }, 'Salvar mundo'), el('button', { onclick: () => escolheArquivo.click() }, 'Abrir arquivo')), escolheArquivo, avisoArquivo,
    el('h2', {}, 'Trocar de mundo'), el('p', {}, 'Escolha o máximo de criaturas do mundo novo. Este fica guardado como anterior.'), ...(lugares >= 30000 ? [el('p', { className: 'legenda' }, 'Mundo enorme pode andar em câmera lenta. A velocidade aparece no canto da tela.')] : []),
    el('div', { className: 'par quebra' }, ...[300, 1000, 3000, 10000, 30000, 100000, 300000].map((n) => { const b = el<HTMLButtonElement>('button', { onclick: () => { lugares = n; desenharPainel(); } }, t('Até {0}', num(n))); if (n > cabem(placa.device)) { b.disabled = true; b.title = t('A placa de vídeo deste computador não aguenta este tamanho.'); } b.setAttribute('aria-pressed', String(n === lugares)); return b; })),
    el('div', { className: 'par' }, el('button', { onclick: () => void trocarMundo(null) }, 'Outro mundo'), ...(temAnterior ? [el('button', { onclick: () => void trocarMundo('anterior') }, 'Mundo anterior')] : [])),
    el('button', { onclick: () => void copiarLink() }, 'Copiar link deste tipo de mundo')];
  if (modo === 'Inéditas') meu = [el('p', {}, 'Corpos sorteados, sem molde de nenhum animal. Toque num nome para mexer nele.'), el('button', { className: 'forte', onclick: () => ir('Inéditas') }, 'Sortear outros dez')];
  if (modo === 'Linhagem') meu = [el('p', {}, 'Uma célula e suas descendentes, com mutações somadas ao acaso. Ainda não há seleção: é só o que os genes conseguem formar.'), el('button', { className: 'forte', onclick: () => ir('Linhagem') }, 'Outra linhagem')];
  if (modo === 'Oficina') {
    const mistura = () => { genes = misturar(MODELOS[de][1], MODELOS[para][1], meio); mudou(); };
    const g1 = (c: keyof typeof FAIXAS) => deslizante(FAIXAS[c][2], FAIXAS[c], genes[c], (v) => { genes[c] = v; mudou(); });
    const lista = (...c: (keyof typeof FAIXAS)[]) => c.map(g1);
    meu = [
      el('div', { className: 'par' }, el('button', { onclick: () => { genes = sortear(); mudou(); desenharPainel(); } }, 'Sortear'), el('button', { onclick: () => { for (let k = 0; k < 10; k++) genes = mutar(genes); mudou(); desenharPainel(); } }, 'Mutar')),
      grupo('Transformar um corpo em outro', el('div', { className: 'par' }, escolha('De', de, (k) => { de = k; mistura(); desenharPainel(); }), escolha('Para', para, (k) => { para = k; mistura(); desenharPainel(); })),
      deslizante('Transformar', [0, 1], meio, (v) => { meio = v; mistura(); }, 0.002)),
      grupo('Corpo', ...lista('comp', 'enrola', 'gomo', 'roda', 'bracos', 'lobos', 'nLobos', 'sust', 'amp', 'freq', 'atraso'), ...genes.perfil.map((v, i) => deslizante(['Largura da cabeça', 'Largura 2', 'Largura 3', 'Largura 4', 'Largura 5', 'Largura da cauda'][i], [0.12, 1.6], v, (x) => { genes.perfil[i] = x; mudou(); }))),
      grupo('Pele', ...lista('matiz', 'matiz2', 'cor', 'claro', 'mancha', 'listra', 'couro', 'escama', 'carapaca', 'espinho')),
      grupo('Olhos e boca', ...lista('olho', 'olhar', 'olhoPos', 'olhoLado', 'olhoTam', 'olhoPares', 'boca', 'filtro', 'tromba', 'mand', 'bico')),
      grupo('Sentidos, voz e veneno', ...lista('faro', 'ouvido', 'voz', 'fero', 'feroTom', 'veneno', 'resist')),
      grupo('Digestão e crescimento', ...lista('digAlga', 'digFolha', 'digFruto', 'digCarne', 'digCarnica', 'intestino', 'gordura', 'cria', 'verde')),
      grupo('Cílios e flagelo', ...lista('cilios', 'flagelo')),
      ...Array.from({ length: PARES }, (_, m) => grupo(t('Membros, par {0}', m + 1), ...(genes.membros[m]
        ? (Object.keys(FAIXAS_MEMBRO) as (keyof Membro)[]).map((c) => deslizante(FAIXAS_MEMBRO[c][2], FAIXAS_MEMBRO[c], genes.membros[m][c], (v) => { genes.membros[m][c] = v; mudou(); }))
        : [el('button', { onclick: () => { genes.membros.push({ tam: 1.8, pos: 0.3 + 0.15 * m, ang: 1.5, larg: 0.2, rig: 0.9, pe: 1, nad: 0, pinca: 0, curva: 0.4, fase: (m % 2) / 2, torto: 0, outro: 1, bulbo: 0, visto: 0, galho: 0, cone: 0, conta: 0 }); mudou(); desenharPainel(); } }, 'Criar este par')]))),
    ];
  }
  if (modo === 'Multidão') meu = [el('p', {}, 'Corpos sorteados ao acaso. Arraste para andar e use a roda do mouse para aproximar.'), el('div', { className: 'par' }, ...[300, 1000, 3000].map((n) => { const b = el('button', { onclick: () => { quantos = n; ir('Multidão'); } }, num(n)); b.setAttribute('aria-pressed', String(n === quantos)); return b; }))];
  const idioma = el('button', { lang: lingua() === 'pt' ? 'en' : 'pt-BR', onclick: () => { trocarLingua(); arvores.dlg.replaceWith((arvores = novasArvores()).dlg); graficos.dlg.replaceWith((graficos = criarGraficos()).dlg); replay.dlg.replaceWith((replay = criarReplay(placa)).dlg); pausar(pausa); mostrarGuia(!guia.hidden); pintarBichos(); recado.textContent = !minhaVez ? t(outraAba) : eco && eco === substituto ? t(naoAbriu) : ''; void guardar(); selecionar(escolhida); desenharPainel(); if (emGrade()) montar(); } }, lingua() === 'pt' ? 'English' : 'Português');
  const topo = el('header', {}, el('h1', {}, modo === 'Mundo' ? 'evo-sim' : 'Oficina de corpos'), el('button', { onclick: () => manual.abrir() }, 'Guia e suporte'), idioma);
  if (modo === 'Mundo') painel.replaceChildren(topo, ...meu, grupo('Oficina de corpos', el('p', {}, 'Veja o que os genes conseguem formar. O mundo fica parado e continua quando você voltar.'), abas));
  else painel.replaceChildren(topo, el('button', { className: 'forte', onclick: () => ir('Mundo') }, 'Voltar ao mundo'), abas, ...meu, ...vista);
  painel.querySelectorAll<HTMLDetailsElement>('details').forEach((d) => { d.open = abertos.includes(d.querySelector('summary')!.textContent); });
}

// ---- pausa e guia ----
let pausa = false;
const botaoPausa = el('button', { onclick: () => pausar(!pausa) }, 'Pausar'), anda = () => (pausa && modo === 'Mundo' ? 0 : ritmo);
function pausar(v: boolean) { pausa = v; botaoPausa.textContent = t(v ? 'Continuar' : 'Pausar'); botaoPausa.className = v ? 'forte' : ''; }
// espaço pausa, a não ser que o foco esteja num botão ou campo, onde a tecla já faz outra coisa
addEventListener('keydown', (e) => { if (e.key === ' ' && e.target === document.body && modo === 'Mundo') { e.preventDefault(); if (!e.repeat) pausar(!pausa); } });
const VIU = 'evo-sim:guia';
function mostrarGuia(v: boolean) {
  guia.hidden = !v;
  guia.replaceChildren(el('h2', {}, 'Como funciona'), el('ul', {}, ...['Ninguém controla as criaturas: elas comem, têm filhas um pouco diferentes e morrem. O que ajuda a viver se espalha.', 'Toque numa criatura para ver a vida, o cérebro e a família dela. Arraste para andar; use a roda do mouse ou dois dedos para aproximar.', 'No painel, acelere o tempo, plante, ponha pedras ou solte criaturas suas. A barra de espaço pausa.'].map((x) => el('li', {}, x))),
    el('button', { className: 'forte', onclick: () => { mostrarGuia(false); try { localStorage.setItem(VIU, '1'); } catch { /* o navegador recusou: o guia aparece de novo na próxima vez */ } } }, 'Entendi'));
}

// ---- mouse e toque: arrastar, roda e pinça ----
const dedos = new Map<number, [number, number]>();
let solta = false; // arrastar solta a câmera, mas a ficha continua aberta
let andou = 0; // quanto o dedo andou desde que tocou: pouco = clique
tela.onpointerdown = (e) => { tela.setPointerCapture(e.pointerId); if (!dedos.size) { andou = 0; pincel = ferramenta !== 'ver' && ferramenta !== 'soltar' && !!eco && e.button === 0; if (pincel && e.pointerType === 'mouse') pintar(e.clientX, e.clientY); } else pincel = false; dedos.set(e.pointerId, [e.clientX, e.clientY]); };
let pincel = false; // este arrasto pinta; com o segundo dedo, ou outro botão do mouse, move o mapa
tela.oncontextmenu = (e) => { if (ferramenta !== 'ver') e.preventDefault(); };
tela.onpointerleave = () => { ponteiro = null; };
addEventListener('keydown', (e) => { if (e.key === 'Escape' && ferramenta !== 'ver' && !arvores.dlg.open) usar('ver'); });
tela.onpointerup = tela.onpointercancel = (e) => { dedos.delete(e.pointerId); if (dedos.size) return; if (e.pointerType !== 'mouse') ponteiro = null; const toque = e.type === 'pointerup' && andou < 6 && e.button === 0; if (pincel) { if (toque && e.pointerType !== 'mouse') pintar(e.clientX, e.clientY); void girar(); } else if (toque) { if (ferramenta === 'soltar') soltarAqui(e.clientX, e.clientY); else if (ferramenta === 'ver') void escolher(e.clientX, e.clientY); } pincel = false; };
const aproximar = (k: number, x: number, y: number) => {
  const c = camera(), d = devicePixelRatio * nitidez, wx = c.x + (x * d - tela.width / 2) / c.esc, wy = c.y + (y * d - tela.height / 2) / c.esc, esc = Math.min(600, Math.max(Math.min(1, Math.min(area.l, area.a) / bichos.W), cam.esc * k)), r = cam.esc / esc;
  cam = { esc, x: wx + (cam.x - wx) * r, y: wy + (cam.y - wy) * r };
};
tela.onpointermove = (e) => {
  const a = dedos.get(e.pointerId);
  if (e.pointerType === 'mouse' || a) ponteiro = [e.clientX, e.clientY];
  if (!a) return;
  if (pincel && dedos.size === 1) { andou += Math.hypot(e.clientX - a[0], e.clientY - a[1]); if (andou >= 6 || e.pointerType === 'mouse') { pintar(e.clientX, e.clientY, ...a); dedos.set(e.pointerId, [e.clientX, e.clientY]); } return; }
  const outro = [...dedos].find(([k]) => k !== e.pointerId)?.[1], k = devicePixelRatio * nitidez / cam.esc / dedos.size;
  andou += Math.hypot(e.clientX - a[0], e.clientY - a[1]);
  if (andou >= 6 && dedos.size === 1 && escolhida) solta = true;
  cam.x -= (e.clientX - a[0]) * k; cam.y -= (e.clientY - a[1]) * k;
  if (outro) aproximar(Math.hypot(e.clientX - outro[0], e.clientY - outro[1]) / Math.max(1, Math.hypot(a[0] - outro[0], a[1] - outro[1])), (e.clientX + outro[0]) / 2, (e.clientY + outro[1]) / 2);
  dedos.set(e.pointerId, [e.clientX, e.clientY]);
};
tela.addEventListener('wheel', (e) => { e.preventDefault(); aproximar(Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY); }, { passive: false });
let espera = 0;
addEventListener('resize', () => { clearTimeout(espera); espera = setTimeout(() => (modo === 'Mundo' ? medirTela() : montar()), 150); });

// Placa lenta: desenha com menos pontos até passar de 30 quadros por segundo. Volta quando sobra tempo. Acima de 250 ms é aba escondida.
function ajustar(ms: number) {
  const nova = ms > 250 ? nitidez : ms > 30 && msDesenho > 12 ? Math.max(0.5, nitidez * 0.8) : ms < 18 || (msPasso > 5 && msDesenho < 7) ? Math.min(1, nitidez * 1.12) : nitidez;
  if (Math.abs(nova - nitidez) < 0.01) return;
  cam.esc *= nova / nitidez; nitidez = nova; medirTela();
}
let antes = 0, sobra = 0, quadros = 0, marca = 0;
// Quanto a placa leva por passo e por desenho. Mundo grande demais para a velocidade pedida anda mais devagar, em vez de travar a tela.
const QUADRO = 28; // milissegundos de placa por quadro: um pouco mais de 30 quadros por segundo
let msPasso = 0, msDesenho = 0, naFila = 0, livreEm = 0, andouDesde = 0, desenhados = 0;
const media = (v: number, novo: number) => v + (novo - v) * 0.15;
function medirPlaca(passos: number, comecou: number, simulou: Promise<unknown> | null) {
  let meio = 0; naFila++;
  void simulou?.then(() => { meio = performance.now(); });
  void placa.device.queue.onSubmittedWorkDone().then(() => {
    const fim = performance.now(), inicio = Math.max(comecou, livreEm);
    if (passos && meio) msPasso = media(msPasso, Math.max(0, meio - inicio) / passos);
    msDesenho = media(msDesenho, Math.max(0, fim - Math.max(meio, inicio)));
    livreEm = fim; naFila--;
  });
}
function quadro(agora: number) {
  if (!bichos || (modo === 'Mundo' && !eco)) { antes = agora; requestAnimationFrame(quadro); return; }
  if (naFila > 2) { requestAnimationFrame(quadro); return; } // a placa ainda não terminou os quadros de antes
  const cabe = Math.max(0.2, (QUADRO - Math.min(msDesenho, 20)) / Math.max(msPasso, 0.01));
  sobra = Math.min(sobra + Math.min(((agora - antes) / 1000) * 60 * anda(), cabe), Math.max(6, ritmo * 2)); if (!anda()) sobra = 0; antes = agora;
  const n = Math.min(Math.floor(sobra), Math.max(1, Math.floor(cabe))), comecou = performance.now(); sobra -= n;
  if (n) bichos.passar(n);
  andouDesde += n;
  const simulou = n ? placa.device.queue.onSubmittedWorkDone() : null;
  const c = camera(), d = devicePixelRatio * nitidez;
  if (modo === 'Oficina' || escolhida) void seguir();
  if (eco && bichos.passo - ultimoGiro >= 20) void girar();
  pele.desenhar(bichos, c, { raioX, tintas: eco ? tintas : undefined, cenario: eco ? cena(eco, camadas.feromonio) : undefined });
  medirPlaca(n, comecou, simulou); desenhados++;
  desenharMira(c);
  if (eco && escolhida && olhada && !ficha.hidden) { const a = olhada.corpo[L.alcance]; pele2.desenhar(eco.b, { x: olhada.meio[0], y: olhada.meio[1], esc: 420 / (2.3 * Math.max(0.8, a)) }, { raioX: raioRetrato, cenario: cena2(eco) }); }
  [...rotulos.children].forEach((r, k) => {
    const col = COL(), x = ((k % col) + 0.5) * PASSO, y = (Math.floor(k / col) + 0.93) * PASSO;
    (r as HTMLElement).style.transform = `translate(${((x - c.x) * c.esc + tela.width / 2) / d}px, ${((y - c.y) * c.esc + tela.height / 2) / d}px) translate(-50%, -50%)`;
  });
  if (++quadros && agora - marca > 1000) { fps.textContent = `${Math.round((quadros * 1000) / (agora - marca))} FPS, ${eco ? t('{0} vivas', num(eco.pop)) : t('{0} corpos', num(bichos.n))}${pausa && eco ? `, ${t('pausado')}` : andouDesde / 60 / ((agora - marca) / 1000) < ritmo * 0.9 ? `, ${t('velocidade {0}x', num(andouDesde / 60 / ((agora - marca) / 1000), 1))}${placa.placa && ` (${placa.placa})`}` : ''}`; andouDesde = 0; ajustar((agora - marca) / quadros); quadros = 0; marca = agora; }
  if (bichos.erros.length) fps.textContent = bichos.erros[0];
  requestAnimationFrame(quadro);
}
// na oficina a câmera acompanha a criatura
let lendo = false;
async function seguir() {
  if (lendo || (dedos.size && !escolhida)) return;
  lendo = true;
  const b = bichos, s = escolhida;
  if (eco && s) {
    const e = eco, o = await e.olhar(s.slot).catch(() => null), dif = (v: number) => v - e.W * Math.round(v / e.W);
    if (o && s === escolhida && e.lugares[s.slot] === s) { olhada = o; cerebro?.acender(o.neur); if (!dedos.size && !solta) { cam.x += dif(o.meio[0] - cam.x) * 0.15; cam.y += dif(o.meio[1] - cam.y) * 0.15; } } else if (s === escolhida) olhada = null;
    lendo = false; return;
  }
  try { const { nos } = await b.ler(), n = Math.floor(b.corpos[0] / 2) * 4; if (b === bichos && modo === 'Oficina') { cam.x += (nos[n] - cam.x) * 0.12; cam.y += (nos[n + 1] - cam.y) * 0.12; } } catch { /* o mundo trocou no meio da leitura */ }
  lendo = false;
}
recado.textContent = t(outraAba); // até ganhar a vez, logo abaixo
pedirVez(() => { minhaVez = true; if (recado.textContent === t(outraAba)) recado.textContent = t('O mundo será guardado sozinho neste navegador.'); });
void lerVaga('anterior').then((g) => { if (g) { temAnterior = true; if (modo === 'Mundo') desenharPainel(); } }).catch(() => {});
try { mostrarGuia(!localStorage.getItem(VIU)); } catch { mostrarGuia(true); }
// Link aberto por quem já tem um mundo só oferece a troca. Sem nada guardado, começa por ele.
pedido = lerLink();
if (pedido && !(await lerVaga('atual').catch(() => true))) { lugares = pedido.n; mutacao = pedido.m; solNovo = pedido.sol; pedido = null; }
ir(modo);
requestAnimationFrame((agora) => { antes = marca = agora; quadro(agora); });
Object.assign(window, { app: { ir, usar, get pausa() { return pausa; }, get replay() { return replay; }, get tintas() { return tintas; }, noMundo, colecao: lerColecao, get ferramenta() { return ferramenta; }, guardar, trocarMundo, get anterior() { return temAnterior; }, por: (g: Genes) => { genes = g; mudou(); }, ver: (l: [string, Genes][]) => { grade = l; montar(); }, transformar: (a: number, b: number, t: number) => { de = a; para = b; meio = t; genes = misturar(MODELOS[a][1], MODELOS[b][1], t); mudou(); desenharPainel(); }, raioX: (v: number) => { raioX = v; }, zoom: (k: number) => { cam.esc *= k; }, quantos: (n: number) => { quantos = n; }, lugares: (n: number) => { lugares = n; }, get medidas() { return { msPasso, msDesenho, cada, nitidez, desenhados }; }, camera: (c: Partial<Camera>) => { cam = { ...cam, ...c }; }, ritmo: (v: number) => { ritmo = v; }, escolher, naTela: (x: number, y: number) => { const c = camera(), d = devicePixelRatio * nitidez; const W = bichos.W, v = (q: number) => q - W * Math.round(q / W); return [(v(x - cam.x) * c.esc + (cam.x - c.x) * c.esc + tela.width / 2) / d, (v(y - cam.y) * c.esc + (cam.y - c.y) * c.esc + tela.height / 2) / d]; }, selecionar, get eco() { return eco; }, get escolhida() { return escolhida; } } });
