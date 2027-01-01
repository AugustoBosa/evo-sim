// O mundo da v2: regiões, comida que se vê, digestão, crescimento, nascimento e morte.
// A GPU sente, pensa, come, ataca, digere, cresce e mata; a CPU escolhe quem nasce, muda os genes da filha e refaz o corpo de quem cresceu.
// Energia é inteira e a conta fecha: comida + criaturas + calor = luz recebida.
import { A as AC, internos, NN, NS, S } from './cerebro';
import { deLuz, ENERGIA_CORPO, F, gasto, gravarCorpo, type Genes, L, MODELOS, mutar, NOS, NT, ORGAOS, PARES, tubo } from './corpo';
import { Historia } from './historia';
import { type Bichos, COMUM, criarBichos, LADO, LONGE, ROCHA, tamanhoIni, tamanhoMundo } from './corpoGpu';
import { arredondar, criarMonte, criarPedacos } from './memoria';

export const COMIDAS = ['alga', 'folha', 'fruto', 'carne', 'carnica'] as const;
export const REGIOES = ['Água funda', 'Raso', 'Folhagem', 'Fundo escuro'] as const;
export const MORTES = ['', 'fome', 'velhice', 'caca', 'veneno', 'desastre'] as const;
// lugares de comida por lugar de criatura: alga, folha, fruto, restos que caem no fundo escuro, carne de quem morreu
export const FAIXA = [0, 6, 7, 8, 9, 13];
const PLANTADO = [1200, 6000, 2600, 1500, 900]; // energia de cada pedaço posto pela pessoa: alga, folha, fruto, carne, carniça
// o que a boca arranca de alga, folha, fruto, carne e carniça: sem nada, e o que somam boca, filtro, tromba, mandíbula e bico
export const MORDE = [[0.3, 0.3, 1.4, 0, 0.2, 0], [0.13, 0, 0, 0, 1.1, 0.5], [0.13, 0, 0, 0.9, 0.15, 1.2], [0.08, 0, 0, 0.4, 1.1, 0.7], [0.2, 0.3, 0.5, 0.6, 0.4, 0]];
export const TUBO = 0.8; // quanto o tubo digestivo de um corpo comprido apressa a digestão
const ABSORVE = '320.0'; // quanto a pele de um segmento absorve por vez: ele tem uma vez a cada onze passos
const COLHE = '420.0'; // quanto a ponta de um braço apanha por vez: ele tem uma vez a cada oito passos
// cor de cada alimento (claro, cor, matiz), a mesma no mapa, no painel e nos olhos das criaturas
export const TINTA = [[0.78, 0.17, 0.36], [0.6, 0.13, 0.43], [0.74, 0.16, 0.148], [0.6, 0.18, 0.065], [0.55, 0.06, 0.17]];
export const DIGERE = { pressa: [1, 1.4, 1.6, 1.8, 1.1], rende: [0.75, 0.75, 0.9, 0.9, 0.85] };
export const V = 14; // vida: reserva, corpo, estômago (5), idade, motivo da morte, energia ganha, maior corpo que já teve, veneno no sangue, dor, carne arrancada de outros
const RAIO = [0, 0.2, 0.46, 0.27, 0.27, 0.27]; // raio de um pedaço com mil de energia, por tipo (1 a 5)
const MAX_ALGA = 1500, MAX_FOLHA = 9000, SEM_MAE = 0xffffffff;

export const REGRAS = COMUM + /* wgsl */ `
struct Com { p: vec2f, idade: f32, tipo: f32 }; // tipo: 0 = vago, 1 alga, 2 folha, 3 fruto, 4 carne, 5 carniça
// quanto uma criatura vive, em passos, se nada a matar antes; e a maior reserva de energia que cabe nela. A cor por idade e por energia usa as mesmas contas.
fn vidaToda(adulto: f32, sorte: f32) -> f32 { return 3600.0 * (2.0 + 2.0 * sqrt(adulto / ${ENERGIA_CORPO}.0)) * (0.8 + 0.4 * sorte); }
fn tetoDe(corpo: f32, gordura: f32) -> f32 { return corpo * (0.9 + 0.8 * gordura); }
// a parte da planta que boca nenhuma alcança: é dela que a planta volta a crescer
fn raiz(tipo: u32) -> i32 { return array<i32, 6>(0, 150, 700, 0, 0, 0)[tipo]; }
fn raioCom(tipo: u32, e: i32) -> f32 { return array<f32, 6>(${RAIO.map((r) => r.toFixed(2)).join(', ')})[tipo] * sqrt(f32(max(e, 0)) / 1000.0); }
`;
const AVISOS = 16;
// o que muda no corpo quando a criatura cresce
const ESCALAM = [L.esp, L.flagelo, L.alcance, ...Array.from({ length: NOS }, (_, k) => L.raio + k), ...Array.from({ length: PARES }, (_, m) => [L.membro + m * 10, L.membro + m * 10 + 3]).flat()];
const WGSL = REGRAS + /* wgsl */ `
@group(0) @binding(1) var<storage, read_write> nos: array<vec4f>;
@group(0) @binding(2) var<storage, read> fen: array<f32>;
@group(0) @binding(3) var<storage, read_write> est: array<Est>;
@group(0) @binding(4) var<storage, read_write> cnt: array<atomic<u32>>;
@group(0) @binding(5) var<storage, read> ini: array<u32>;
@group(0) @binding(6) var<storage, read_write> ord: array<vec4f>;
@group(0) @binding(7) var<storage, read_write> com: array<Com>;
@group(0) @binding(8) var<storage, read_write> ener: array<atomic<i32>>;
@group(0) @binding(9) var<storage, read_write> vida: array<atomic<i32>>;
@group(0) @binding(10) var<storage, read_write> conta: array<atomic<u32>>; // 0 calor, 1 luz: dão a volta em 2^32; a CPU soma as diferenças
@group(0) @binding(11) var<storage, read> ordens: array<vec4u>;
@group(0) @binding(12) var regiao: texture_2d<f32>;
@group(0) @binding(13) var am: sampler;
@group(0) @binding(14) var<storage, read> iniB: array<u32>; // vizinhança das criaturas, feita pela física
@group(0) @binding(15) var<storage, read> ordB: array<vec4f>;
@group(0) @binding(16) var<storage, read_write> neur: array<f32>; // sentidos e ações de cada criatura; depois, os neurônios internos de todas, cada um com o valor de agora e o próximo
@group(0) @binding(17) var<storage, read> cer: array<u32>; // por criatura: começo e quantidade das ligações, começo e quantidade dos internos; depois, as ligações: de (endereço em neur), para, peso
@group(0) @binding(18) var<storage, read_write> cheiro: array<vec4f>; // três feromônios por célula da grade
@group(0) @binding(19) var<storage, read_write> solta: array<atomic<i32>>;
@group(0) @binding(20) var pedra: texture_2d<f32>;
@group(0) @binding(21) var<storage, read_write> fenW: array<f32>;
@group(0) @binding(22) var<storage, read_write> esc: array<f32>; // tamanho em relação ao adulto; negativo = lugar vago, ou morte de que a CPU já sabe
@group(0) @binding(23) var<storage, read_write> avisos: array<atomic<u32>>; // 0 = quantos; de 1 em diante, pedaços e energia de cada alimento; de ${AVISOS} em diante, um aviso por criatura: lugar * 8 + motivo da morte (0 = pode parir, 6 = não chegou a nascer)
${ROCHA.replace('amP', 'am')}
const ESCALAM = array<u32, ${ESCALAM.length}>(${ESCALAM.map((v) => `${v}u`).join(', ')});
fn cd(i: u32) -> i32 { return atomicLoad(&vida[i]); }
fn tiraV(i: u32, q: i32) -> i32 {
  let tinha = atomicSub(&vida[i], q);
  if (tinha >= q) { return q; }
  let deu = max(tinha, 0);
  atomicAdd(&vida[i], q - deu);
  return deu;
}

fn cel(p: vec2f) -> vec2i { return min(vec2i(p / ${LADO}), vec2i(i32(u.G) - 1)); }
fn idx(c: vec2i) -> u32 { let G = i32(u.G); let q = (c + G) % G; return u32(q.y * G + q.x); }
fn lugar(p: vec2f) -> vec4f { return textureSampleLevel(regiao, am, p / u.W, 0.0); }
fn volta(p: vec2f) -> vec2f { return p - u.W * floor(p / u.W); }
fn sorte(a: u32, k: u32) -> f32 {
  var x = (a * 1664525u + 1013904223u) ^ (u.passo * 2654435769u) ^ (k * 3266489917u);
  x = (x ^ (x >> 16u)) * 2246822519u; x = (x ^ (x >> 13u)) * 3266489917u;
  return f32((x ^ (x >> 16u)) >> 8u) / 16777216.0;
}
// arredonda para um inteiro, para cima ou para baixo ao acaso: na média, dá o valor certo
fn inteiro(v: f32, a: u32, k: u32) -> i32 { return i32(floor(v + sorte(a, k))); }
// tira até q sem deixar negativo, mesmo com várias bocas no mesmo pedaço
fn tira(i: u32, q: i32) -> i32 {
  let tinha = atomicSub(&ener[i], q);
  if (tinha >= q) { return q; }
  let deu = max(tinha, 0);
  atomicAdd(&ener[i], q - deu);
  return deu;
}

// ---- vizinhança da comida: mesma grade das criaturas ----
@compute @workgroup_size(256) fn contarC(@builtin(global_invocation_id) g: vec3u) {
  if (g.x < u.n * ${FAIXA[5]}u && com[g.x].tipo > 0.5) { atomicAdd(&cnt[idx(cel(com[g.x].p))], 1u); }
}
@compute @workgroup_size(256) fn espalharC(@builtin(global_invocation_id) g: vec3u) {
  if (g.x >= u.n * ${FAIXA[5]}u || com[g.x].tipo < 0.5) { return; }
  let c = com[g.x];
  ord[atomicAdd(&cnt[idx(cel(c.p))], 1u)] = vec4f(c.p, f32(g.x), c.tipo + 0.99 * clamp(f32(atomicLoad(&ener[g.x]) - raiz(u32(c.tipo))) / 10000.0, 0.0, 1.0)); // tipo + energia ao alcance da boca
}

// pedra no caminho tapa a vista; som e cheiro passam
fn ve_ate(p: vec2f, d: vec2f) -> bool { return min(min(rocha(p + d * 0.2), rocha(p + d * 0.4)), min(rocha(p + d * 0.6), rocha(p + d * 0.8))) > 0.0; }

// ---- sentir: cada criatura olha em volta um passo em cada quatro ----
// quanto cada boca arranca de cada alimento: alga, folha, fruto (casca dura), carne, carniça
fn morde(f0: u32) -> array<f32, 5> {
  let bo = fen[f0 + ${L.olho + 4}u];
  let filtro = fen[f0 + ${L.olho + 5}u];
  let tromba = fen[f0 + ${L.olho + 6}u];
  let mand = fen[f0 + ${L.olho + 7}u];
  let bico = fen[f0 + ${L.olho + 8}u];
  return array<f32, 5>(${MORDE.map((m) => m.map((v, k) => `${v.toFixed(3)}${['', ' * bo', ' * filtro', ' * tromba', ' * mand', ' * bico'][k]}`).join(' + ')).join(', ')});
}
// velocidade com que o estômago desfaz cada alimento e quanto dele vira energia. Folha pede intestino longo; carne e fruto se desfazem logo.
const PRESSA = array<f32, 5>(${DIGERE.pressa.map((v) => v.toFixed(3)).join(', ')});
const RENDE = array<f32, 5>(${DIGERE.rende.map((v) => v.toFixed(3)).join(', ')});
struct Dig { pressa: array<f32, 5>, rende: array<f32, 5> };
fn digestao(f0: u32) -> Dig {
  var enzimas = 0.0;
  for (var t = 0u; t < 5u; t++) { enzimas += fen[f0 + ${L.dig}u + t]; }
  let longo = fen[f0 + ${L.intestino}u];
  let tubo = fen[f0 + ${L.tubo}u];
  var d: Dig;
  for (var t = 0u; t < 5u; t++) {
    let z = fen[f0 + ${L.dig}u + t] / max(1.0, enzimas);
    d.pressa[t] = (0.2 + 0.9 * z) * (1.0 - 0.4 * longo) * (1.0 + ${TUBO} * tubo) * PRESSA[t];
    d.rende[t] = RENDE[t] * (0.3 + 0.7 * sqrt(z)) * select(1.0, 0.45 + 0.55 * max(longo, tubo), t == 1u) * smoothstep(0.0, 0.03, z);
  }
  return d;
}
// de quão longe se cheira cada alimento, em relação ao faro: planta de perto, carniça de longe. A vista não faz essa diferença.
const AROMA = array<f32, 5>(0.9, 0.8, 1.4, 1.3, 1.6);
// de que lado está: -1 a 1, positivo = o lado para onde "virar" positivo leva. Atrás também conta como lado.
fn lado(fr: vec2f, a: vec2f) -> f32 { let s = fr.x * a.y - fr.y * a.x; return select(s, select(-1.0, 1.0, s >= 0.0), dot(fr, a) < 0.0); }
// O que o olho recebe, em 7 canais: vermelho, verde, azul, movimento, amarelo, ciano e magenta.
// tom = quanto separa as cores; em 0, só claro e escuro. fino = quanto cada canal se estreita: olho simples tem três cores largas; o complexo, seis nítidas
const MATIZ = array<f32, 7>(0.05, 0.36, 0.70, 0.0, 0.15, 0.48, 0.87);
fn canal(k: u32, cor: vec3f, tom: f32, fino: f32) -> f32 {
  let s = clamp(cor.y * mix(10.0, 16.0, fino), 0.0, 1.0) * tom; // olho complexo distingue até cor apagada
  return cor.x * (1.0 - s + s * pow(max(cos((cor.z - MATIZ[k]) * TAU), 0.0), 1.0 + 6.0 * fino)) * select(1.0, fino, k > 3u);
}
// o olho responde a contraste, não a área: coisa grande chama mais, mas não esconde as pequenas
fn brilho(raio: f32, l: f32, nitido: f32) -> f32 { return 0.25 * sqrt(raio) * pow(max(l, 0.5), -nitido); }
// cor da comida: a mesma com que ela é desenhada (claro, cor, matiz)
const TINTA = array<vec3f, 5>(${TINTA.map((c) => `vec3f(${c.map((v) => v.toFixed(3)).join(', ')})`).join(', ')});
@compute @workgroup_size(16) fn sentir(@builtin(global_invocation_id) g: vec3u) {
  let b = g.x * 4u + (4u - u.passo % 4u) % 4u; // um quarto delas a cada passo
  if (b >= u.n || est[b].nos < 0.5) { return; }
  let f0 = b * ${F}u;
  let n0 = b * ${NN}u;
  let r0 = fen[f0 + ${L.raio}u];
  let fr = vec2f(cos(est[b].ang), sin(est[b].ang));
  let p = volta(nos[b * NT].xy + fr * r0);
  let faro = fen[f0 + ${L.faro}u];
  let ouvido = fen[f0 + ${L.ouvido}u];
  let olho = fen[f0 + ${L.olho}u];
  let lados = fen[f0 + ${L.olho + 1}u];
  let w = lugar(p);
  // olho na frente vê longe num campo estreito; dos lados, perto e em volta
  let ve = min(2.4 * olho * mix(1.3, 0.85, lados) * (0.75 + fen[f0 + ${L.olho + 2}u]), 9.6) * (1.0 - 0.65 * w.w);
  let campo = cos(min(mix(0.6, 2.7, lados) + 0.4 * (fen[f0 + ${L.olho + 3}u] - 1.0), 3.14159)); // cada par a mais abre o campo
  let cheira = select(0.0, 2.1 + 0.8 * faro, faro > 0.05);
  let ouve = select(0.0, min(4.0 + 2.2 * ouvido, 9.6), ouvido > 0.05);
  // qualidade: olho simples borra tudo numa média; quanto melhor, mais separa as cores e uma coisa da outra. De cada cor, passa a informar a que mais se destaca
  let foco = clamp(olho / 4.0, 0.0, 1.0);
  let tom = 1.0 - exp(-2.0 * olho); // as três cores largas aparecem cedo; a nitidez vem com o grau
  // cheiro se espalha: faro fraco sente uma nuvem, em que o perto e o longe pesam quase igual; faro forte segue o rastro da fonte
  let rastro = 0.25 + 0.3 * faro;
  let nitido = 2.0 + 1.5 * foco;
  let livre = rocha(p); // até aqui não há pedra que tape a vista
  var ls: array<f32, 7>; // luz que chega em cada canal
  var lv: array<vec2f, 7>; // a mesma luz vezes a direção de onde vem
  var maior: array<f32, 7>; // em cada canal, o brilho e a direção da coisa que mais se destaca
  var mv: array<vec2f, 7>;
  var cs: array<f32, 5>; // um cheiro por alimento
  var cv: array<vec2f, 5>;
  let c = cel(p);
  let ac = i32(ceil(max(ve, cheira * 1.6) / ${LADO}));
  if (ve > 0.0 || cheira > 0.0) { for (var oy = -ac; oy <= ac; oy++) { for (var ox = -ac; ox <= ac; ox++) {
    let k = idx(c + vec2i(ox, oy));
    for (var t = ini[k]; t < ini[k + 1u]; t++) {
      let q = ord[t];
      let tipo = u32(q.w);
      let tem = fract(q.w) * 10000.0;
      if (tem < 1.0) { continue; }
      let d = dif(q.xy - p);
      let l = max(length(d), 0.01);
      let alc = cheira * AROMA[tipo - 1u];
      if (l < alc) { let f = min(tem, 600.0) / 600.0 * (1.0 - l / alc) * 0.5 * pow(0.4 + l * l, -rastro); cs[tipo - 1u] += f; cv[tipo - 1u] += d / l * f; }
      if (l < ve && dot(d, fr) > campo * l && (l < livre || ve_ate(p, d))) {
        let co = TINTA[tipo - 1u];
        let br = brilho(raioCom(tipo, i32(tem)), l, nitido) * (1.0 - l / ve);
        for (var k2 = 0u; k2 < 7u; k2++) {
          let f = br * select(canal(k2, co, tom, foco), 0.0, k2 == 3u);
          ls[k2] += f; lv[k2] += f * d / l;
          if (f > maior[k2]) { maior[k2] = f; mv[k2] = d / l; }
        }
      }
    }
  } } }
  // corpos: o olho recebe a cor da pele e o movimento, o nariz o cheiro de carne, o ouvido o barulho
  var rv = vec2f(0.0);
  var rs = 0.0;
  var vv = vec2f(0.0);
  var vs = 0.0;
  let fareja = cheira * AROMA[3];
  let ab = i32(ceil(max(max(ve, ouve), fareja) / ${LADO}));
  if (ab > 0) { for (var oy = -ab; oy <= ab; oy++) { for (var ox = -ab; ox <= ab; ox++) {
    let k = idx(c + vec2i(ox, oy));
    for (var t = iniB[k]; t < iniB[k + 1u]; t++) {
      let q = ordB[t];
      let i = u32(q.z);
      let o = i / NOS;
      if (o == b) { continue; }
      let d = dif(q.xy - p);
      let l = max(length(d), 0.01);
      let fo = o * ${F}u;
      if (l < ve && dot(d, fr) > campo * l && (l < livre || ve_ate(p, d))) {
        let co = mix(vec3f(fen[fo + ${L.olho + 16}u], fen[fo + ${L.olho + 15}u], fen[fo + ${L.olho + 13}u]), vec3f(0.68, 0.15, 0.37), 0.6 * fen[fo + ${L.verde}u]);
        let br = brilho(q.w, l, nitido) * (1.0 - l / ve);
        for (var k2 = 0u; k2 < 7u; k2++) {
          let f = br * select(canal(k2, co, tom, foco), 0.5 * length(nos[o * NT].zw), k2 == 3u);
          ls[k2] += f; lv[k2] += f * d / l;
          if (f > maior[k2]) { maior[k2] = f; mv[k2] = d / l; }
        }
      }
      if (i % NOS == 0u && l < fareja) { let f = 0.5 * (1.0 - l / fareja) * 0.5 * pow(0.4 + l * l, -rastro); cs[3] += f; cv[3] += d / l * f; }
      if (i % NOS == 0u && l < ouve) {
        // mover-se faz barulho; corpo grande, mais
        let some = (1.0 - l / ouve) / (1.0 + 0.25 * l * l);
        let ru = est[o].avanca * sqrt(fen[fo + ${L.adulto}u] / ${ENERGIA_CORPO}.0) * some;
        let vo = fen[fo + ${L.voz}u] * max(neur[o * ${NN}u + ${AC('Chamar')}u], 0.0) * 4.0 * some;
        rs += ru; rv += d / l * ru;
        vs += vo; vv += d / l * vo;
      }
    }
  } } }
  let luz = dot(w, vec4f(0.7, 1.0, 0.5, 0.0));
  let ld = clamp(olho, 0.0, 1.0);
  let gi = gira(fr) * 1.5;
  neur[n0 + ${S('Claridade')}u] = min(luz * u.b, 1.0) * ld;
  neur[n0 + ${S('Lado da luz')}u] = clamp((dot(lugar(p + gi), vec4f(0.7, 1.0, 0.5, 0.0)) - dot(lugar(p - gi), vec4f(0.7, 1.0, 0.5, 0.0))) * 6.0, -1.0, 1.0) * ld;
  // faro fraco mistura os cheiros e mal sabe o lado; faro melhor separa um do outro
  let separa = faro / (faro + 0.5);
  var todo = 0.0;
  var tv = vec2f(0.0);
  for (var t = 0u; t < 5u; t++) { todo += cs[t]; tv += cv[t]; }
  for (var t = 0u; t < 5u; t++) {
    let q = mix(todo, cs[t], separa);
    let d = mix(tv, cv[t], separa);
    neur[n0 + ${S('Lado do cheiro de alga')}u + 2u * t] = select(0.0, lado(fr, seguro(d, fr)) * min(length(d) / max(q, 1e-4), 1.0) * clamp(faro, 0.0, 1.0), q > 1e-4);
    neur[n0 + ${S('Cheiro de alga')}u + 2u * t] = 1.0 - exp(-2.0 * sqrt(q)); // raiz: sensível ao fraco, satura no forte
  }
  for (var t = 0u; t < 7u; t++) {
    let d = mix(lv[t] / max(ls[t], 1e-6), mv[t], foco);
    let onde = n0 + select(${S('Lado do vermelho')}u + 2u * t, ${S('Lado do amarelo')}u + 2u * (t - 4u), t > 3u);
    neur[onde] = lado(fr, seguro(d, fr)) * min(length(d) * 1.5, 1.0) * select(1.0, min(4.0 * foco, 1.0), t > 3u) * step(1e-4, ls[t]);
    neur[onde + 1u] = 1.0 - exp(-4.0 * sqrt(ls[t])); // raiz: sensível ao fraco, satura no forte
  }
  // som vai longe, mesmo para o ouvido fraco. A direção cresce aos poucos, desde o começo
  let dirO = clamp(ouvido / 1.5, 0.0, 1.0);
  neur[n0 + ${S('Lado do ruído')}u] = select(0.0, lado(fr, seguro(rv, fr)) * dirO, rs > 1e-4);
  neur[n0 + ${S('Ruído')}u] = 1.0 - exp(-rs * 2.0);
  neur[n0 + ${S('Lado da voz')}u] = select(0.0, lado(fr, seguro(vv, fr)) * dirO, vs > 1e-4);
  neur[n0 + ${S('Voz ouvida')}u] = 1.0 - exp(-vs * 2.0);
}

// ---- feromônio: espalha e some ----
@compute @workgroup_size(256) fn difundir(@builtin(global_invocation_id) g: vec3u) {
  if (g.x >= u.G * u.G) { return; }
  let c = vec2i(i32(g.x % u.G), i32(g.x / u.G));
  let viz = cheiro[idx(c + vec2i(1, 0))] + cheiro[idx(c - vec2i(1, 0))] + cheiro[idx(c + vec2i(0, 1))] + cheiro[idx(c - vec2i(0, 1))];
  let novo = vec4f(f32(atomicExchange(&solta[g.x * 3u], 0)), f32(atomicExchange(&solta[g.x * 3u + 1u], 0)), f32(atomicExchange(&solta[g.x * 3u + 2u], 0)), 0.0) / 1000.0;
  cheiro[g.x] = mix(cheiro[g.x], viz * 0.25, 0.02) * 0.996 + novo;
}
fn cheiroEm(p: vec2f) -> vec3f {
  let q = p / ${LADO} - 0.5;
  let i = vec2i(floor(q));
  let f = fract(q);
  return mix(mix(cheiro[idx(i)], cheiro[idx(i + vec2i(1, 0))], f.x), mix(cheiro[idx(i + vec2i(0, 1))], cheiro[idx(i + vec2i(1, 1))], f.x), f.y).xyz;
}

// ---- pensar ----
@compute @workgroup_size(16) fn pensar(@builtin(global_invocation_id) g: vec3u) {
  let b = g.x;
  if (b >= u.n || est[b].nos < 0.5) { return; }
  let f0 = b * ${F}u;
  let v0 = b * ${V}u;
  let n0 = b * ${NN}u;
  let corpo = f32(cd(v0 + 1u));
  let teto = tetoDe(corpo, fen[f0 + ${L.gordura}u]);
  var cheio = 0;
  for (var t = 2u; t < 7u; t++) { cheio += cd(v0 + t); }
  var e = est[b];
  neur[n0] = 1.0;
  neur[n0 + ${S('Fome')}u] = clamp(1.0 - f32(cd(v0)) / teto, 0.0, 1.0);
  neur[n0 + ${S('Estômago cheio')}u] = clamp(f32(cheio) / (fen[f0 + ${L.estomago}u] * corpo / fen[f0 + ${L.adulto}u]), 0.0, 1.0);
  neur[n0 + ${S('Dor')}u] = clamp(f32(cd(v0 + 12u)) / 200.0, 0.0, 1.0);
  neur[n0 + ${S('Ritmo')}u] = sin(u.t * 0.43 + e.sorte * 85.0) * sin(u.t * 0.19 + e.sorte * 155.0) * 1.4;
  let faro = clamp(fen[f0 + ${L.faro}u], 0.0, 1.0);
  let r0 = fen[f0 + ${L.raio}u];
  let fr = vec2f(cos(e.ang), sin(e.ang));
  let p = nos[b * NT].xy + fr * r0;
  let h = gira(fr) * (1.0 + r0);
  let ce = cheiroEm(p + h);
  let cd2 = cheiroEm(p - h);
  for (var k = 0u; k < 3u; k++) {
    neur[n0 + ${S('Lado do feromônio 1')}u + k] = clamp(3.0 * (ce[k] - cd2[k]) / (ce[k] + cd2[k] + 0.02), -1.0, 1.0) * faro;
    neur[n0 + ${S('Feromônio 1')}u + k] = (1.0 - exp(-2.0 * (ce[k] + cd2[k]))) * faro;
  }
  // todas as ligações leem o passo anterior: um neurônio ligado a si mesmo guarda memória. para menor que o número de ações é uma ação; o resto é endereço
  var soma: array<f32, ${NN - NS}>;
  let li = cer[b * 4u];
  let li2 = li + cer[b * 4u + 1u] * 3u;
  for (var k = li; k < li2; k += 3u) {
    let v = bitcast<f32>(cer[k + 2u]) * neur[cer[k]];
    let para = cer[k + 1u];
    if (para < ${NN - NS}u) { soma[para] += v; } else { neur[para] += v; }
  }
  let dentro = cer[b * 4u + 2u];
  let quantos = cer[b * 4u + 3u];
  for (var k = dentro; k < dentro + quantos; k++) { neur[k] = tanh(neur[k + quantos]); neur[k + quantos] = 0.0; }
  for (var k = 0u; k < ${NN - NS}u; k++) { neur[n0 + ${NS}u + k] = tanh(soma[k]); }
  // veneno no sangue e ferimento aberto deixam lenta: é o que dá ao caçador tempo de alcançar
  let tonto = 1.0 / (1.0 + 20.0 * f32(cd(v0 + 11u)) / corpo) / (1.0 + f32(cd(v0 + 12u)) / 120.0);
  let mordeu = e.casa.y;
  let quer = max(neur[n0 + ${AC('Avançar')}u], 0.0) * fen[f0 + ${L.lento}u] * tonto * select(1.0, 0.14, mordeu > 0.5);
  e.avanca = mix(e.avanca, quer, 0.1);
  e.casa.y = select(max(e.casa.y, 0.0), -1.0, neur[n0 + ${AC('Fechar a boca')}u] > 0.3);
  e.vira = mix(e.vira, neur[n0 + ${AC('Virar')}u] * tonto * fen[f0 + ${L.lento}u], 0.15);
  est[b] = e;
  let sol = max(neur[n0 + ${AC('Soltar feromônio')}u], 0.0) * fen[f0 + ${L.fero}u];
  if (sol > 0.0) { atomicAdd(&solta[idx(cel(nos[b * NT].xy)) * 3u + min(u32(fen[f0 + ${L.feroTom}u] * 3.0), 2u)], i32(sol * 30.0)); }
}

// ---- atacar: arranca carne de quem a boca alcança ----
@compute @workgroup_size(16) fn atacar(@builtin(global_invocation_id) g: vec3u) {
  let b = g.x;
  if (b >= u.n || est[b].nos < 0.5 || neur[b * ${NN}u + ${AC('Atacar')}u] < 0.3) { return; }
  let f0 = b * ${F}u;
  let v0 = b * ${V}u;
  let r0 = fen[f0 + ${L.raio}u];
  let fr = vec2f(cos(est[b].ang), sin(est[b].ang));
  let boca = volta(nos[b * NT].xy + fr * r0);
  var perto = 0.25 + r0 * 0.5;
  var v = ${SEM_MAE}u;
  let c = cel(boca);
  for (var oy = -1; oy <= 1; oy++) { for (var ox = -1; ox <= 1; ox++) {
    let k = idx(c + vec2i(ox, oy));
    for (var t = iniB[k]; t < iniB[k + 1u]; t++) {
      let q = ordB[t];
      let o = u32(q.z) / NOS;
      if (o == b) { continue; }
      let d = length(dif(q.xy - boca)) - q.w;
      if (d < perto) { perto = d; v = o; }
    }
  } }
  if (v == ${SEM_MAE}u || est[v].nos < 0.5) { return; }
  atomicAdd(&conta[0], u32(tiraV(v0, 1))); // o esforço
  let fv = v * ${F}u;
  let vv = v * ${V}u;
  let forca = 30.0 * r0 * fen[f0 + ${L.mordida}u] / fen[fv + ${L.defesa}u];
  // o pedaço leva carne e, junto, a parte da reserva que estava nela
  let tinha = max(cd(vv + 1u), 1);
  let carne = tiraV(vv + 1u, inteiro(forca, b, 50u));
  let q = carne + tiraV(vv, inteiro(f32(carne) * f32(max(cd(vv), 0)) / f32(tinha), b, 54u));
  var cheio = 0;
  for (var t = 2u; t < 7u; t++) { cheio += cd(v0 + t); }
  let cabe = max(i32(fen[f0 + ${L.estomago}u] * f32(cd(v0 + 1u)) / fen[f0 + ${L.adulto}u]) - cheio, 0);
  let come = min(q, cabe);
  atomicAdd(&vida[v0 + 5u], come);
  atomicAdd(&vida[v0 + 13u], come);
  atomicAdd(&conta[0], u32(q - come));
  atomicAdd(&vida[vv + 12u], carne * 6 + 2);
  // veneno entra com a mordida, e também em quem morde uma pele venenosa
  atomicAdd(&vida[vv + 11u], inteiro(30.0 * fen[f0 + ${L.veneno}u] / (1.0 + 7.0 * fen[fv + ${L.resist}u]), b, 51u));
  atomicAdd(&vida[v0 + 11u], inteiro(30.0 * fen[fv + ${L.veneno}u] / (1.0 + 7.0 * fen[f0 + ${L.resist}u]), b, 52u));
  // espinho fere quem morde
  let fura = tiraV(v0 + 1u, inteiro(6.0 * fen[fv + ${L.olho + 12}u] / fen[f0 + ${L.defesa}u], b, 53u));
  if (fura > 0) { atomicAdd(&vida[v0 + 12u], fura * 6); atomicAdd(&conta[0], u32(fura)); }
}

// ---- comer: a boca pega o que alcança e consegue arrancar, sirva ou não, a menos que o cérebro a feche; a ponta de cada braço também colhe ----
// o pedaço que melhor se deixa arrancar a até r de um ponto; -1 = nenhum. Não sabe se ele alimenta: isso é com o cérebro
fn procura(p: vec2f, r: f32, arranca: array<f32, 5>) -> i32 {
  var forca = arranca;
  var perto = -1;
  var nota = 1.0;
  let a = vec2i(floor((p - r - 0.8) / ${LADO}));
  let z = vec2i(floor((p + r + 0.8) / ${LADO}));
  for (var y = a.y; y <= z.y; y++) { for (var x = a.x; x <= z.x; x++) {
    let k = idx(vec2i(x, y));
    for (var t = ini[k]; t < ini[k + 1u]; t++) {
      let q = ord[t];
      let i = u32(q.z);
      let tipo = u32(q.w);
      let tem = atomicLoad(&ener[i]) - raiz(tipo);
      if (tem <= 0 || length(dif(q.xy - p)) > raioCom(tipo, tem + raiz(tipo)) + r) { continue; }
      let solta = forca[tipo - 1u] * min(f32(tem), 600.0);
      if (solta > nota) { nota = solta; perto = i32(i); }
    }
  } }
  return perto;
}
@compute @workgroup_size(16) fn comer(@builtin(global_invocation_id) g: vec3u) {
  let b = g.x;
  if (b >= u.n || est[b].nos < 0.5) { return; }
  let f0 = b * ${F}u;
  let v0 = b * ${V}u;
  let r0 = fen[f0 + ${L.raio}u];
  let fr = vec2f(cos(est[b].ang), sin(est[b].ang));
  let boca = volta(nos[b * NT].xy + fr * r0);
  let arranca = morde(f0);
  let fechada = est[b].casa.y < -0.5; // o cérebro mandou
  var cheio = 0;
  for (var t = 2u; t < 7u; t++) { cheio += cd(v0 + t); }
  let cabe = i32(fen[f0 + ${L.estomago}u] * f32(cd(v0 + 1u)) / fen[f0 + ${L.adulto}u]) - cheio;
  var perto = -1;
  if (cabe > 0 && !fechada) { perto = procura(boca, r0 * 0.9, arranca); }
  var mordeu = 0.0;
  if (perto >= 0) {
    let tipo = u32(com[perto].tipo);
    let q = min(min(inteiro(60.0 * r0 * arranca[tipo - 1u], b, 1u), cabe), atomicLoad(&ener[perto]) - raiz(tipo));
    if (q > 0 && tipo > 0u) { atomicAdd(&vida[v0 + 1u + tipo], tira(u32(perto), q)); mordeu = 1.0; }
  }
  // braços: a cada passo, a vez de um dos oito. Ponta larga, em folha ou com pinça apanha mais; pé está ocupado em andar
  let br = (b + u.passo) % (PARES * 2u);
  let q0 = f0 + ${L.membro}u + br / 2u * 10u;
  let ex = f0 + ${L.extra}u + br / 2u * 4u;
  let tam = fen[q0] * select(1.0, fen[ex + 1u], br % 2u == 1u);
  if (cabe > 60 && tam > 0.3 && !fechada) {
    let mao = 0.2 + min(fen[q0 + 3u], 0.6) * (0.6 + fen[f0 + ${L.novo + 1}u + br / 2u * 4u]) + 0.08 * fen[q0 + 6u] * tam + 0.3 * fen[ex + 2u];
    let i = procura(volta(nos[b * NT + NOS + br * JT + JT - 1u].xy), mao, arranca);
    if (i >= 0) {
      let tipo = u32(com[i].tipo);
      let q = min(min(inteiro(${COLHE} * mao * arranca[tipo - 1u] * (1.0 + fen[q0 + 7u]) * (1.0 - 0.5 * fen[q0 + 5u]), b, 60u), cabe - 60), atomicLoad(&ener[i]) - raiz(tipo));
      if (q > 0 && tipo > 0u) { atomicAdd(&vida[v0 + 1u + tipo], tira(u32(i), q)); }
    }
  }
  // pele mole absorve o que encosta nela: a cada passo, a vez de um segmento. Escama e carapaça não deixam
  let no = 1u + (b + u.passo) % (NOS - 1u);
  let mole = 1.0 - max(fen[f0 + ${L.olho + 10}u], fen[f0 + ${L.olho + 11}u]);
  if (cabe > 120 && f32(no) < est[b].nos && mole > 0.1) {
    let rn = fen[f0 + ${L.raio}u + no];
    let i = procura(volta(nos[b * NT + no].xy), rn * 0.9, arranca);
    if (i >= 0) {
      let tipo = u32(com[i].tipo);
      let q = min(min(inteiro(${ABSORVE} * rn * mole * arranca[tipo - 1u], b, 62u), cabe - 120), atomicLoad(&ener[i]) - raiz(tipo));
      if (q > 0 && tipo > 0u) { atomicAdd(&vida[v0 + 1u + tipo], tira(u32(i), q)); }
    }
  }
  let w = lugar(boca);
  est[b].casa = vec2f(w.y + w.z, mordeu);
}

// ---- digerir, gastar, crescer, morrer ----
@compute @workgroup_size(16) fn viver(@builtin(global_invocation_id) g: vec3u) {
  let b = g.x;
  if (b >= u.n || est[b].nos < 0.5) { return; }
  let f0 = b * ${F}u;
  let v0 = b * ${V}u;
  let adulto = fen[f0 + ${L.adulto}u];
  var reserva = cd(v0);
  var corpo = cd(v0 + 1u);
  let m = f32(corpo) / ${ENERGIA_CORPO}.0 * fen[f0 + ${L.carne}u];
  let parte = f32(corpo) / adulto;
  let teto = i32(tetoDe(f32(corpo), fen[f0 + ${L.gordura}u]));
  var calor = 0;
  var cheio = 0;
  for (var t = 0u; t < 5u; t++) { cheio += cd(v0 + 2u + t); }
  if (reserva < teto && cheio > 0) {
    let dg = digestao(f0);
    for (var t = 0u; t < 5u; t++) {
      let tem = cd(v0 + 2u + t);
      if (tem <= 0) { continue; }
      let q = min(inteiro(16.0 * m * dg.pressa[t] * (0.3 + 0.7 * f32(tem) / f32(cheio)), b, 2u + t), tem);
      let ganho = inteiro(f32(q) * dg.rende[t], b, 8u + t);
      let g1 = clamp(ganho, 0, q);
      atomicStore(&vida[v0 + 2u + t], tem - q);
      reserva += g1;
      atomicAdd(&vida[v0 + 9u], g1);
      calor += q - g1;
    }
  }
  // pele verde: luz do lugar, menos a sombra de quem está em volta. Rende parado: quem nada não segura a folha aberta para o sol
  let sol = fen[f0 + ${L.luz}u];
  if (sol > 0.0 && reserva < teto) {
    let c = cel(nos[b * NT].xy);
    var gente = 0u;
    for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) { let k = idx(c + vec2i(x, y)); gente += iniB[k + 1u] - iniB[k]; } }
    let g2 = min(inteiro(sol * parte * min(est[b].casa.x, 1.0) * u.b * (1.0 - 0.8 * est[b].avanca) / (1.0 + 0.3 * max(f32(gente) - fen[f0], 0.0)), b, 61u), teto - reserva);
    if (g2 > 0) { reserva += g2; atomicAdd(&vida[v0 + 9u], g2); atomicAdd(&conta[1], u32(g2)); }
  }
  let gasta = min(inteiro(fen[f0 + ${L.manut}u] * pow(parte, 0.75) + fen[f0 + ${L.andar}u] * parte * est[b].avanca, b, 14u), reserva);
  reserva -= gasta;
  calor += gasta;
  // veneno no sangue queima reserva até acabar
  let toxico = cd(v0 + 11u);
  if (toxico > 0) {
    let q = min(1 + toxico / 60, reserva);
    reserva -= q;
    calor += q;
    atomicSub(&vida[v0 + 11u], min(1 + toxico / 60, toxico));
  }
  let dor = cd(v0 + 12u);
  if (dor > 0) { atomicStore(&vida[v0 + 12u], min(dor, 600) - 1 - dor / 100); }
  let maior = max(cd(v0 + 10u), corpo);
  let sobra = reserva - i32(f32(corpo) * 0.5); // só cresce com folga: quem gasta tudo crescendo morre no primeiro aperto
  if (sobra > 0 && f32(corpo) < adulto) {
    let cresce = min(min(inteiro(adulto * 0.0008, b, 15u), sobra), i32(adulto) - corpo);
    if (cresce > 0) { corpo += cresce; reserva -= cresce; }
  }
  let idade = cd(v0 + 7u) + 1;
  let fim = vidaToda(adulto, est[b].sorte);
  var motivo = 0;
  let desastre = cd(v0 + 8u) == 5; // marcada pela CPU, em extinguir
  if (desastre) { motivo = 5; } else if (corpo * 2 < maior) { motivo = 3; } else if (reserva <= 0) { motivo = select(select(1, 3, dor > 60), 4, toxico > 200); } else if (f32(idade) > fim) { motivo = 2; }
  atomicStore(&vida[v0 + 7u], idade);
  atomicStore(&vida[v0 + 10u], maior);
  atomicAdd(&conta[0], u32(calor));
  // (só esta tarefa mexe nestes números neste momento: ataques e mordidas já terminaram)
  if (motivo == 0) { atomicStore(&vida[v0], reserva); atomicStore(&vida[v0 + 1u], corpo); return; }
  // vira carne: tudo o que havia no corpo fica em quatro pedaços, ao longo dele
  var resto = reserva + corpo;
  for (var t = 2u; t < 7u; t++) { resto += atomicExchange(&vida[v0 + t], 0); }
  let n = u32(fen[f0]);
  let vez = atomicAdd(&conta[2], 1u); // os lugares de carne são ocupados em rodízio: a nova toma o lugar da mais velha
  for (var k = 0u; k < 4u; k++) {
    let i = u.n * ${FAIXA[4]}u + (vez * 4u + k) % (u.n * ${FAIXA[5] - FAIXA[4]}u);
    let q = resto / i32(4u - k);
    resto -= q;
    atomicAdd(&ener[i], q);
    let a = sorte(b, 20u + k) * TAU;
    com[i] = Com(volta(nos[b * NT + k * (n - 1u) / 3u].xy + vec2f(cos(a), sin(a)) * 0.35), 0.0, 4.0);
  }
  atomicStore(&vida[v0], 0);
  atomicStore(&vida[v0 + 1u], 0);
  atomicStore(&vida[v0 + 8u], motivo);
  est[b].nos = 0.0;
}

// ---- plantas e restos. Cada lugar age um passo em cada oito; quem brota puxa energia de outra planta, que está parada nesse passo ----
@compute @workgroup_size(64) fn brotar(@builtin(global_invocation_id) g: vec3u) {
  let i = g.x * 8u + (8u - u.passo % 8u) % 8u;
  if (i >= u.n * ${FAIXA[5]}u) { return; }
  var c = com[i];
  let e = atomicLoad(&ener[i]);
  c.idade += 8.0 / 60.0;
  let a = sorte(i, 30u) * TAU;
  let dir = vec2f(cos(a), sin(a));
  if (e <= 0) { c.tipo = 0.0; }
  if (c.tipo > 0.5 && rocha(c.p) < 0.0) { atomicAdd(&conta[0], u32(tira(i, 20 + e / 8))); com[i] = c; return; } // soterrada
  if (i < u.n * ${FAIXA[2]}u) {
    // alga e folha
    let folha = i >= u.n * ${FAIXA[1]}u;
    let maximo = select(${MAX_ALGA}, ${MAX_FOLHA}, folha);
    if (c.tipo < 0.5) {
      if (sorte(i, 31u) > select(0.03, 0.006, folha)) { com[i] = c; return; }
      let j = select(0u, u.n * ${FAIXA[1]}u, folha) + u32(sorte(i, 32u) * f32(u.n * select(${FAIXA[1]}u, 1u, folha)));
      if (sorte(i, 33u) < 0.02) {
        // esporo solto: semente que chega de fora
        c.p = vec2f(sorte(i, 34u), sorte(i, 35u)) * u.W;
        atomicStore(&ener[i], 60);
        atomicAdd(&conta[1], 60u);
      } else {
        if (j % 8u == i % 8u || com[j].tipo < 0.5 || atomicLoad(&ener[j]) < maximo * 6 / 10) { com[i] = c; return; }
        c.p = volta(com[j].p + dir * mix(1.0, select(5.0, 11.0, folha), sorte(i, 36u)));
        atomicAdd(&ener[i], tira(j, maximo / 8));
      }
      c.tipo = select(1.0, 2.0, folha);
      c.idade = 0.0;
      com[i] = c;
      return;
    }
    let w = lugar(c.p);
    let luz = select(dot(w, vec4f(0.7, 1.0, 0.15, 0.0)), dot(w, vec4f(0.0, 0.25, 1.0, 0.0)), folha); // na sombra da folhagem quase não há alga
    let cheia = f32(e) / f32(maximo);
    // folha mordida cresce mais devagar do que alga: precisa de folha para fazer folha
    let cresce = select(5.0 * (0.4 + cheia), 7.0 + 24.0 * cheia, folha) * luz * u.b * max(1.0 - cheia, 0.0);
    let q = inteiro(cresce, i, 37u);
    if (q > 0) { atomicAdd(&ener[i], q); atomicAdd(&conta[1], u32(q)); }
    if (luz < 0.25) { atomicAdd(&conta[0], u32(tira(i, 4))); }
  } else if (i < u.n * ${FAIXA[3]}u) {
    // fruto: a folha madura faz um de cada vez
    if (c.tipo < 0.5) {
      let j = u.n * ${FAIXA[1]}u + u32(sorte(i, 42u) * f32(u.n));
      if (sorte(i, 38u) < 0.04 && com[j].tipo > 1.5 && j % 8u != i % 8u && atomicLoad(&ener[j]) > ${MAX_FOLHA} / 2) {
        atomicAdd(&ener[i], tira(j, 2600));
        c = Com(volta(com[j].p + dir * 1.5), 0.0, 3.0);
      }
    } else if (c.idade > 100.0) { c.tipo = 5.0; }
  } else if (i < u.n * ${FAIXA[4]}u) {
    // restos que caem de fora no fundo escuro: é a comida de lá
    if (c.tipo < 0.5 && sorte(i, 39u) < 0.02) {
      let p = vec2f(sorte(i, 40u), sorte(i, 41u)) * u.W;
      if (lugar(p).w > 0.5) { c = Com(p, 0.0, 5.0); atomicAdd(&ener[i], 900); atomicAdd(&conta[1], 900u); }
    }
  } else if (c.tipo > 3.5 && c.tipo < 4.5 && c.idade > 40.0) { c.tipo = 5.0; }
  if (c.tipo > 4.5) { atomicAdd(&conta[0], u32(tira(i, 1 + e / 500))); }
  com[i] = c;
}

// ---- plantar: a pessoa põe comida; o que havia no lugar vira calor e o novo entra na conta da luz ----
@compute @workgroup_size(16) fn plantar(@builtin(global_invocation_id) g: vec3u) {
  if (g.x >= arrayLength(&ordens)) { return; }
  let q = ordens[g.x]; // lugar, tipo, x, y
  if (q.y == 0u) { return; }
  let e = array<i32, 6>(0, ${PLANTADO.join(', ')})[q.y];
  let de = u.n * array<u32, 6>(0u, ${FAIXA.slice(0, 5).map((v) => `${v}u`).join(', ')})[q.y];
  let cabem = u.n * array<u32, 6>(0u, ${FAIXA.slice(1).map((v, k) => `${v - FAIXA[k]}u`).join(', ')})[q.y];
  // procura um lugar vago a partir do sorteado; se não achar, o novo toma o lugar do que está lá
  var i = q.x;
  var achou = false;
  for (var k = 0u; k < min(cabem, 4096u) && !achou; k++) {
    let c = de + (q.x - de + k) % cabem;
    if (atomicLoad(&ener[c]) > 0) { continue; }
    let r = atomicCompareExchangeWeak(&ener[c], 0, e);
    if (r.exchanged) { i = c; achou = true; }
  }
  if (!achou) { atomicAdd(&conta[0], u32(max(atomicExchange(&ener[i], e), 0))); }
  atomicAdd(&conta[1], u32(e));
  com[i] = Com(vec2f(bitcast<f32>(q.z), bitcast<f32>(q.w)), 0.0, f32(q.y));
}

// ---- nascer: a CPU escolhe mãe e lugar; aqui a energia sai de uma e entra na outra ----
@compute @workgroup_size(16) fn nascer(@builtin(global_invocation_id) g: vec3u) {
  if (g.x * 2u >= arrayLength(&ordens)) { return; }
  let q = ordens[g.x * 2u];
  let p2 = bitcast<vec4f>(ordens[g.x * 2u + 1u]);
  if (q.w == 0u) { return; }
  let b = q.x;
  let v0 = b * ${V}u;
  let corpo = i32(q.z);
  esc[b] = sqrt(f32(corpo) / fen[b * ${F}u + ${L.adulto}u]);
  let reserva = i32(q.w);
  var p = p2.xy;
  if (q.y == ${SEM_MAE}u) { atomicAdd(&conta[1], u32(corpo + reserva)); }
  else {
    let mv = q.y * ${V}u;
    if (est[q.y].nos < 0.5 || cd(mv) < corpo + reserva + 100) { atomicStore(&vida[v0 + 7u], 0); return; } // morreu ou gastou antes da hora
    atomicSub(&vida[mv], corpo + reserva);
    let n = u32(est[q.y].nos);
    let am2 = est[q.y].ang;
    p = nos[q.y * NT + n - 1u].xy - vec2f(cos(am2), sin(am2)) * fen[q.y * ${F}u + ${L.raio}u + n - 1u];
  }
  for (var k = 0u; k < ${V}u; k++) { atomicStore(&vida[v0 + k], 0); }
  atomicStore(&vida[v0], reserva);
  atomicStore(&vida[v0 + 1u], corpo);
  for (var k = 0u; k < ${NN}u; k++) { neur[b * ${NN}u + k] = 0.0; }
  let a = p2.z;
  let n = u32(fen[b * ${F}u]);
  let esp = fen[b * ${F}u + 1u];
  for (var k = 0u; k < NT; k++) { nos[b * NT + k] = vec4f(volta(p - vec2f(cos(a), sin(a)) * esp * f32(min(k, n - 1u))), 0.0, 0.0); }
  est[b] = Est(a, p2.w * 6.0, vec2f(0.5, 0.0), 0.5, 0.0, f32(n), p2.w);
}

// ---- novidades para a CPU: quem cresceu tem o corpo refeito aqui mesmo; quem morreu e quem pode parir entram na lista ----
@compute @workgroup_size(16) fn avisar(@builtin(global_invocation_id) g: vec3u) {
  let b = g.x;
  if (b >= u.n || esc[b] < 0.0) { return; }
  let v0 = b * ${V}u;
  let f0 = b * ${F}u;
  if (est[b].nos < 0.5) {
    esc[b] = -1.0;
    atomicStore(&avisos[${AVISOS}u + atomicAdd(&avisos[0], 1u)], b * 8u + select(6u, u32(cd(v0 + 8u)), cd(v0 + 7u) > 0));
    return;
  }
  let adulto = fenW[f0 + ${L.adulto}u];
  let corpo = f32(cd(v0 + 1u));
  let feita = corpo >= adulto - 1.0;
  let antes = esc[b];
  var agora = select(sqrt(corpo / adulto), 1.0, feita);
  if (abs(agora - antes) > 0.015 || (feita && antes < 1.0)) {
    let r = agora / antes;
    esc[b] = agora;
    for (var k = 0u; k < ${ESCALAM.length}u; k++) { fenW[f0 + ESCALAM[k]] *= r; }
  } else { agora = antes; }
  if (agora == 1.0 && f32(cd(v0)) > adulto * (fenW[f0 + ${L.cria}u] * 1.8 + 0.2)) { atomicStore(&avisos[${AVISOS}u + atomicAdd(&avisos[0], 1u)], b * 8u); }
}
var<workgroup> pedacos: array<atomic<u32>, 5>;
var<workgroup> energia: array<atomic<u32>, 5>;
@compute @workgroup_size(256) fn contarComida(@builtin(workgroup_id) w: vec3u, @builtin(local_invocation_index) t: u32) {
  for (var k = 0u; k < 16u; k++) {
    let i = w.x * 4096u + t * 16u + k;
    if (i >= u.n * ${FAIXA[5]}u) { break; }
    let e = atomicLoad(&ener[i]);
    let tipo = u32(com[i].tipo);
    if (e > 0 && tipo > 0u) { atomicAdd(&pedacos[tipo - 1u], 1u); atomicAdd(&energia[tipo - 1u], u32(e)); }
  }
  workgroupBarrier();
  // a energia passa de 32 bits: vai em duas partes
  if (t < 5u) { let e = atomicLoad(&energia[t]); atomicAdd(&avisos[1u + t], atomicLoad(&pedacos[t])); atomicAdd(&avisos[6u + t], e & 4095u); atomicAdd(&avisos[11u + t], e >> 12u); }
}

// ---- marcar para morrer, e achar a criatura sob o dedo ----
@compute @workgroup_size(16) fn marcar(@builtin(global_invocation_id) g: vec3u) {
  if (g.x >= arrayLength(&ordens)) { return; }
  let q = ordens[g.x];
  for (var k = 0u; k < 4u; k++) { if (q[k] != ${SEM_MAE}u) { atomicStore(&vida[q[k] * ${V}u + 8u], 5); } }
}
@compute @workgroup_size(16) fn achar(@builtin(global_invocation_id) g: vec3u) {
  let b = g.x;
  if (b >= u.n || est[b].nos < 0.5) { return; }
  let q = bitcast<vec4f>(ordens[0]); // ponto e alcance
  let l = length(dif(nos[b * NT + u32(fen[b * ${F}u]) / 2u].xy - q.xy));
  if (l < q.z) { atomicMin(&avisos[0], (u32(l / q.z * 4095.0) << 20u) | b); }
}
`;

// ---- regiões: relevo suave que emenda nas bordas do mundo ----
// lado das texturas de regiões e de pedra: 256 até onde isso já bastava; mundo maior, textura maior
const ladoDe = (unidades: number) => (W: number) => Math.max(256, 2 ** Math.ceil(Math.log2(W / unidades)));
const ladoRegioes = ladoDe(4.2), ladoPedra = ladoDe(2.1);
export function sortearRegioes(rnd: () => number, W: number, T: number) {
  const base = Math.max(2, Math.round(W / 75)), liso = (t: number) => t * t * (3 - 2 * t);
  const ruido = () => {
    const oit = [1, 2, 4].map((k) => { const n = base * k, v = Float32Array.from({ length: n * n }, rnd); return { n, v, peso: 1 / k }; });
    return Float32Array.from({ length: T * T }, (_, q) => oit.reduce((s, { n, v, peso }) => {
      const x = ((q % T) / T) * n, y = (Math.floor(q / T) / T) * n, i = Math.floor(x), j = Math.floor(y), a = liso(x - i), b = liso(y - j), p = (X: number, Y: number) => v[(Y % n) * n + (X % n)];
      return s + peso * ((p(i, j) * (1 - a) + p(i + 1, j) * a) * (1 - b) + (p(i, j + 1) * (1 - a) + p(i + 1, j + 1) * a) * b);
    }, 0));
  };
  const corte = (v: Float32Array, f: number) => Float32Array.from(v).sort()[Math.floor(f * v.length)], passa = (v: number, c: number) => liso(Math.min(1, Math.max(0, (v - c) / 0.14 + 0.5)));
  const alto = ruido(), umido = ruido(), c1 = corte(alto, 0.22), c2 = corte(alto, 0.5), c3 = corte(umido, 0.5), d = new Uint8Array(T * T * 4);
  for (let k = 0; k < T * T; k++) {
    const claro = passa(alto[k], c1), raso = passa(alto[k], c2) * claro, mato = raso * passa(umido[k], c3);
    d.set([claro - raso, raso - mato, mato, 1 - claro].map((v) => Math.round(255 * Math.max(0, v))), k * 4);
  }
  return d;
}

// ---- dieta: só para mostrar cores e legenda ----
// parte de cada alimento no que ela consegue aproveitar: o que a boca arranca vezes o que o estômago tira dele. Mesmas contas de `morde` e `digestao`, acima. Só para mostrar: a criatura não sabe disso.
export function dieta(g: Genes) {
  const enzimas = [g.digAlga, g.digFolha, g.digFruto, g.digCarne, g.digCarnica], soma = Math.max(1, enzimas.reduce((a, b) => a + b, 0)), longo = g.intestino, comprido = tubo(g);
  const r = COMIDAS.map((_, t) => {
    const [base, boca, filtro, tromba, mand, bico] = MORDE[t], z = enzimas[t] / soma, s = Math.min(1, z / 0.03);
    return Math.min(1, base + boca * g.boca + filtro * g.filtro + tromba * g.tromba + mand * g.mand + bico * g.bico) * (0.2 + 0.9 * z) * (1 - 0.4 * longo) * (1 + TUBO * comprido) * DIGERE.pressa[t] * DIGERE.rende[t] * (0.3 + 0.7 * Math.sqrt(z)) * (t === 1 ? 0.45 + 0.55 * Math.max(longo, comprido) : 1) * s * s * (3 - 2 * s);
  }), total = r.reduce((a, b) => a + b, 0) || 1;
  return r.map((v) => v / total);
}
const ESPECIALISTA = 0.4; // abaixo disso nenhum alimento domina: come de tudo
// 0 a 4 = alimento; 5 = de tudo; 6 = vive de luz: a pele verde paga mais da metade do gasto
export function comeMais(g: Genes) { if (deLuz(g) > gasto(g).parado * 0.5) return 6; const d = dieta(g), m = Math.max(...d); return m < ESPECIALISTA ? 5 : d.indexOf(m); }

export class Ser {
  #h: Historia;
  mae: number; geracao: number; nasceu: number;
  constructor(h: Historia, public id: number, public slot: number, public orgaos: number, public come: number) { this.#h = h; this.mae = h.mae[id]; this.geracao = h.geracao[id]; this.nasceu = h.nasceu[id]; }
  get g(): Genes { return this.#h.genomas.get(this.id)!; } // cópia aberta do genoma guardado: não mudar
}
// quais órgãos ela tem, um bit para cada
export const orgaosDe = (g: Genes) => ORGAOS.reduce((s, [, tem], k) => s | (+tem(g) << k), 0);
export interface Leitura { est: Float32Array; vida: Int32Array; com: Float32Array; ener: Int32Array; calor: number; luz: number; passo: number }
export interface Novidades { calor: number; luz: number; passo: number; comida: { pedacos: number[]; energia: number[] } }
// Mundo guardado: MAGICO, tamanho do cabeçalho, cabeçalho em JSON e as partes em sequência. Mudou o formato ou o tamanho de algum buffer: mude `formato`.
const MAGICO = 0x31573245, FORMATO = 2; // "E2W1". Sem `formato` = 1: genomas em texto, e todos os lugares, inclusive os vagos
interface Cabecalho { formato?: number; n: number; topo?: number; passo: number; mutacao: number; nascimentos: number; mortes: Record<string, number>; luz: number; calor: number; contaAntes: number[]; amostra: number; sol?: number; serie?: { orgaos: string[]; pontos: number[][] }; vivas?: number[][]; historia: Parameters<typeof Historia.abrir>[0]; tamanhos: number[] }
export interface Volta { cab: Cabecalho; partes: ArrayBuffer[] }
export const MAIOR = 1e6; // `achar` guarda o lugar em 20 bits, e cada etapa aceita até 65.535 grupos de 16
export function lerRetrato(d: ArrayBuffer): Volta {
  const [magico, t] = d.byteLength > 8 ? new Uint32Array(d, 0, 2) : [0, 0];
  if (magico !== MAGICO) throw new Error('mundo guardado de outra versão');
  const cab: Cabecalho = JSON.parse(new TextDecoder().decode(new Uint8Array(d, 8, t)));
  if (!Number.isInteger(cab.n) || cab.n < 1 || cab.n > MAIOR || (cab.formato ?? 1) > FORMATO) throw new Error('mundo de tamanho impossível'); // o arquivo pode vir de qualquer lugar
  let o = 8 + t;
  const partes = cab.tamanhos.map((q) => d.slice(o, (o += q)));
  if (o !== d.byteLength) throw new Error('mundo guardado incompleto');
  return { cab, partes };
}
// Os maiores pedaços de memória: os pontos do corpo, 576 bytes por lugar, e a cópia usada para guardar, uns 1.300
export const cabem = ({ limits }: GPUDevice) => Math.min(MAIOR, Math.floor(Math.min(limits.maxStorageBufferBindingSize / (NT * 16), limits.maxBufferSize / 1350)));
const canal = new MessageChannel(), esperando: (() => void)[] = [];
canal.port1.onmessage = () => esperando.shift()!();
const folga = () => new Promise<void>((r) => { esperando.push(r); canal.port2.postMessage(0); }); // devolve a vez ao navegador, sem os 4 ms do setTimeout
export type Eco = Awaited<ReturnType<typeof criarEco>>;

export async function criarEco(placa: { device: GPUDevice; placa: string }, n: number, { fundadores = Math.round(n * 0.12), rnd = Math.random, mutacao = 1, volta }: { fundadores?: number; rnd?: () => number; mutacao?: number; volta?: Volta } = {}) {
  const { device } = placa, A = GPUBufferUsage, W = tamanhoMundo(n), NC = n * FAIXA[5];
  const T = volta ? Math.sqrt(volta.partes[0].byteLength / 4) : ladoRegioes(W), rochas = volta && (volta.cab.formato ? volta.partes.at(-1) : volta.partes[15]); // compat: mundo guardado antes das pedras não tem a última parte
  const pedra = rochas ? new Uint8Array(rochas) : new Uint8Array(ladoPedra(W) ** 2).fill(255), TP = Math.sqrt(pedra.length);
  device.pushErrorScope('out-of-memory');
  const b: Bichos = criarBichos(placa, n, W, undefined, TP), { G } = b.vizinhos;
  b.modo = 4; b.topo = 1;
  b.passar(1); // um passo vazio: preenche o tamanho do mundo, que `nascer` usa antes do primeiro passo
  const faz = (size: number, usage = A.STORAGE | A.COPY_DST | A.COPY_SRC) => device.createBuffer({ size, usage });
  const buf = { cnt: faz(G * G * 4), ini: faz(tamanhoIni(G)), ord: faz(NC * 16), com: faz(NC * 16), ener: faz(NC * 4), vida: faz(n * V * 4), conta: faz(16), neur: faz(n * (NN + 16) * 4), cer: faz(n * (4 + 32 * 3) * 4), cheiro: faz(G * G * 16), solta: faz(G * G * 12), esc: faz(n * 4), avisos: faz((AVISOS + n) * 4) };
  // Onde fica a cópia do mundo enquanto é guardado. Reservar centenas de MB a cada gravação pararia a tela.
  let copia = faz(n * (NT * 16 + 32 + V * 4 + (NN + 4) * 4 + 4) + NC * 20 + G * G * 28 + 1024), copiando = false;
  const regioes = volta ? new Uint8Array(volta.partes[0]) : sortearRegioes(rnd, W, T), textura = device.createTexture({ size: [T, T], format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
  device.queue.writeTexture({ texture: textura }, regioes, { bytesPerRow: T * 4 }, [T, T]);
  if (await device.popErrorScope()) { [textura, copia, ...Object.values(buf)].forEach((x) => x.destroy()); b.fechar(); throw new Error('sem memória'); }
  const am = device.createSampler({ addressModeU: 'repeat', addressModeV: 'repeat', magFilter: 'linear', minFilter: 'linear' });
  const em = (x: number, y: number) => { const k = (Math.floor((y / W) * T) % T) * T + (Math.floor((x / W) * T) % T); return [0, 1, 2, 3].map((q) => regioes[k * 4 + q] / 255); };
  device.queue.writeBuffer(buf.esc, 0, new Float32Array(n).fill(-1));

  // plantas já crescidas, cada uma onde vive
  let luz = 0, calor = 0;
  const algas: [number, number][] = []; // onde as primeiras criaturas podem nascer
  if (!volta) {
    const com = new Float32Array(NC * 4), ener = new Int32Array(NC);
    for (let i = 0; i < n * FAIXA[2]; i++) {
      const folha = i >= n * FAIXA[1], serve = (w: number[]) => rnd() < (folha ? w[2] : w[0] * 0.6 + w[1] * 0.8 + w[2] * 0.1);
      let x = rnd() * W, y = rnd() * W;
      for (let k = 0; k < (folha ? 8 : 1) && !serve(em(x, y)); k++) { x = rnd() * W; y = rnd() * W; if (k === (folha ? 7 : 0)) x = -1; }
      if (x < 0) continue;
      com.set([x, y, 0, folha ? 2 : 1], i * 4);
      luz += ener[i] = Math.round((folha ? MAX_FOLHA : MAX_ALGA) * (0.3 + 0.7 * rnd()));
      if (!folha) algas.push([x, y]);
    }
    // frutos já caídos perto de algumas folhas
    for (let i = n * FAIXA[2]; i < n * FAIXA[3]; i++) {
      const j = Math.floor(n * FAIXA[1] + rnd() * n), a = rnd() * 6.28, v = (q: number) => (((com[j * 4 + q] + 1.5 * (q ? Math.sin(a) : Math.cos(a))) % W) + W) % W;
      if (!ener[j] || rnd() < 0.5) continue;
      com.set([v(0), v(1), 0, 3], i * 4);
      luz += ener[i] = 2600;
    }
    device.queue.writeBuffer(buf.com, 0, com);
    device.queue.writeBuffer(buf.ener, 0, ener);
  }

  const module = device.createShaderModule({ code: WGSL });
  const recurso = (k: number): GPUBindingResource => (k === 12 ? textura.createView() : k === 20 ? b.pedra.createView() : k === 13 ? am : { buffer: [b.buf.u, b.buf.nos, b.buf.fen, b.buf.est, buf.cnt, buf.ini, buf.ord, buf.com, buf.ener, buf.vida, buf.conta, buf.conta, buf.conta, buf.conta, b.vizinhos.ini, b.vizinhos.ord, buf.neur, buf.cer, buf.cheiro, buf.solta, buf.conta, b.buf.fen, buf.esc, buf.avisos][k] });
  const grupo = (pipe: GPUComputePipeline, usa: number[], ordens?: GPUBuffer) => device.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: usa.map((binding) => ({ binding, resource: binding === 11 ? { buffer: ordens! } : recurso(binding) })) });
  const novo = (entryPoint: string) => device.createComputePipeline({ layout: 'auto', compute: { module, entryPoint } });
  const passo = (pipe: GPUComputePipeline, usa: number[], vezes: () => number) => ({ pipe, vezes, g: grupo(pipe, usa) });
  const etapa = { contarC: novo('contarC'), espalharC: novo('espalharC'), sentir: novo('sentir'), difundir: novo('difundir'), pensar: novo('pensar'), atacar: novo('atacar'), comer: novo('comer'), viver: novo('viver'), brotar: novo('brotar') };
  const vivas = () => Math.ceil(b.topo / 16), comidas = () => Math.ceil(NC / 256), celulas = () => Math.ceil((G * G) / 256);
  // A grade da comida percorre todos os pedaços, há gente ou não: metade do passo na placa. Comida não anda, então
  // ela é refeita um passo em cada quatro. O que mudou no meio aparece no máximo 3 passos depois; quem come confere o pedaço real.
  let refazer = true;
  const fazerFila = () => [
    ...[passo(b.vizinhos.limpar, [0, 4], celulas), passo(etapa.contarC, [0, 4, 7], comidas), ...b.vizinhos.somar.map(([pipe, vezes], k) => passo(pipe, k === 1 ? [0, 5] : [0, 4, 5], () => vezes)), passo(etapa.espalharC, [0, 4, 6, 7, 8], comidas)].map((e) => ({ ...e, grade: true })),
    passo(etapa.sentir, [0, 1, 2, 3, 5, 6, 12, 13, 14, 15, 16, 20], () => Math.ceil(b.topo / 64)), passo(etapa.difundir, [0, 18, 19], celulas), passo(etapa.pensar, [0, 1, 2, 3, 9, 16, 17, 18, 19], vivas), passo(etapa.atacar, [0, 1, 2, 3, 9, 10, 14, 15, 16], vivas),
    passo(etapa.comer, [0, 1, 2, 3, 5, 6, 7, 8, 9, 12, 13], vivas), passo(etapa.viver, [0, 1, 2, 3, 7, 8, 9, 10, 14], vivas), passo(etapa.brotar, [0, 7, 8, 10, 12, 13, 20], () => Math.ceil(NC / 512)),
  ];
  let fila = fazerFila();
  b.extra = (p) => {
    const grade = refazer || b.passo % 4 === 0; refazer = false;
    for (const e of fila) { if (!grade && 'grade' in e) continue; p.setPipeline(e.pipe); p.setBindGroup(0, e.g); p.dispatchWorkgroups(e.vezes()); }
  };
  const nascer = novo('nascer'), semear = novo('plantar'), marcar = novo('marcar'), achar = novo('achar');
  const novidades = [passo(novo('avisar'), [0, 3, 9, 21, 22, 23], vivas), passo(novo('contarComida'), [0, 7, 8, 23], () => Math.ceil(NC / 4096))];
  // uma tarefa avulsa, com a lista de ordens que ela lê
  const mandar = (pipe: GPUComputePipeline, usa: number[], d: Uint32Array<ArrayBuffer>, vezes: number, mais?: (enc: GPUCommandEncoder) => void) => {
    const ordens = faz(d.byteLength, A.STORAGE | A.COPY_DST), enc = device.createCommandEncoder(), p = enc.beginComputePass();
    device.queue.writeBuffer(ordens, 0, d);
    p.setPipeline(pipe); p.setBindGroup(0, grupo(pipe, usa, ordens)); p.dispatchWorkgroups(vezes); p.end();
    mais?.(enc);
    device.queue.submit([enc.finish()]);
    ordens.destroy();
  };
  // manda só o retângulo que mudou; se ele dá a volta no mundo, manda tudo
  const mostrarPedra = (x0 = 0, y0 = 0, l = TP, a = TP) => {
    if (x0 < 0 || y0 < 0 || x0 + l > TP || y0 + a > TP) { x0 = y0 = 0; l = a = TP; }
    device.queue.writeTexture({ texture: b.pedra, origin: [x0, y0] }, pedra, { offset: y0 * TP + x0, bytesPerRow: TP }, [l, a]);
  };
  mostrarPedra();
  const lugares: (Ser | null)[] = Array(n).fill(null);
  // Lugares vagos, com o menor em cima: as vivas ficam juntas no começo, e a placa não percorre o resto
  let vagos = criarMonte(n), pop = 0;
  const tem = new Int32Array(ORGAOS.length); // quantas vivas têm cada órgão
  const contar = (s: Ser, v: 1 | -1) => { pop += v; for (let k = 0; k < tem.length; k++) if ((s.orgaos >> k) & 1) tem[k] += v; };
  const ocupar = (s: Ser) => { lugares[s.slot] = s; b.topo = Math.max(b.topo, s.slot + 1); contar(s, 1); };
  const desocupar = (s: Ser) => { lugares[s.slot] = null; vagos.por(s.slot); contar(s, -1); largarCerebro(s.slot); };
  // Cérebros: área comum em que cada um ocupa o que precisa. Quando enche, a área dobra; ninguém muda de lugar.
  const ligs = criarPedacos(n * 4, 24), neus = criarPedacos(n * NN, 8), ninho = new Int32Array(n * 4); // por lugar: onde ficam as ligações e quantos números são; onde ficam os neurônios internos e quantos são
  const largarCerebro = (slot: number) => { const k = slot * 4; ligs.largar(ninho[k], ninho[k + 1]); neus.largar(ninho[k + 2], ninho[k + 3] * 2); ninho.fill(0, k, k + 4); };
  const caber = () => {
    const velhos: GPUBuffer[] = [], enc = device.createCommandEncoder();
    for (const [q, fim] of [['neur', neus.fim], ['cer', ligs.fim]] as const) if (fim * 4 > buf[q].size) {
      const v = buf[q]; buf[q] = faz(Math.min(device.limits.maxStorageBufferBindingSize & ~3, Math.max(v.size * 2, fim * 4)));
      enc.copyBufferToBuffer(v, 0, buf[q], 0, v.size); velhos.push(v);
    }
    if (!velhos.length) return;
    device.queue.submit([enc.finish()]);
    velhos.forEach((x) => x.destroy());
    fila = fazerFila();
  };
  // o corpo e o cérebro do lugar `slot`, escritos em listas; `por` leva um pedaço da lista até a placa
  type Por = (onde: GPUBuffer, em: number, d: Float32Array<ArrayBuffer> | Uint32Array<ArrayBuffer>) => void;
  const direto: Por = (onde, em, d) => device.queue.writeBuffer(onde, em * 4, d);
  const instalar = (slot: number, g: Genes, escala: number, por: Por = direto) => {
    const corpo = new Float32Array(F), dentro = internos(g.cerebro), c = g.cerebro.filter(([, para]) => para >= NS), d = new Uint32Array(c.length * 3), f = new Float32Array(d.buffer), k = slot * 4;
    gravarCorpo(corpo, 0, g, escala);
    ninho[k] = ligs.pegar(ninho[k + 1] = d.length); ninho[k + 2] = neus.pegar((ninho[k + 3] = dentro.length) * 2);
    if (ligs.fim * 4 > buf.cer.size || neus.fim * 4 > buf.neur.size) caber();
    const em = ninho[k + 2], onde = dentro.length ? new Map(dentro.map((x, q) => [x, q])) : null;
    c.forEach(([de, para, peso], q) => { d[q * 3] = de < NN ? slot * NN + de : em + onde!.get(de)!; d[q * 3 + 1] = para < NN ? para - NS : em + dentro.length + onde!.get(para)!; f[q * 3 + 2] = peso; });
    por(b.buf.fen, slot * F, corpo);
    por(buf.cer, k, new Uint32Array([ninho[k], c.length, em, dentro.length]));
    if (d.length) por(buf.cer, ninho[k], d);
    if (dentro.length) por(buf.neur, em, new Float32Array(dentro.length * 2));
    return corpo[L.adulto];
  };

  const historia = volta ? Historia.abrir(volta.cab.historia, volta.partes.slice(1, volta.cab.formato ? 10 : 6)) : new Historia();
  const PONTOS = 240; // amostras para os gráficos; passou disso, perde metade
  let taxa = mutacao, amostra = 0, contaAntes = [0, 0];
  const somarConta = (c: Uint32Array) => { calor += (c[0] - contaAntes[0]) >>> 0; luz += (c[1] - contaAntes[1]) >>> 0; contaAntes = [c[0], c[1]]; };
  // copia pedaços da placa e espera chegarem
  const trazer = async (partes: [GPUBuffer, de: number, quanto: number][], antes?: (enc: GPUCommandEncoder) => void) => {
    const fora = faz(partes.reduce((s, x) => s + x[2], 0), A.COPY_DST | A.MAP_READ), enc = device.createCommandEncoder();
    let o = 0;
    antes?.(enc);
    const onde = partes.map(([x, de, q]) => { if (q) enc.copyBufferToBuffer(x, de, fora, o, q); o += q; return o - q; });
    device.queue.submit([enc.finish()]);
    await fora.mapAsync(GPUMapMode.READ);
    return { fora, onde };
  };
  // o que a placa sabe e a CPU não consegue refazer; dos lugares, só até o último ocupado
  const paraGuardar = (topo: number): [GPUBuffer, number][] => [[b.buf.nos, topo * NT * 16], [b.buf.est, topo * 32], [buf.com, buf.com.size], [buf.ener, buf.ener.size], [buf.vida, topo * V * 4], [buf.conta, 16], [buf.neur, topo * NN * 4], [buf.cheiro, buf.cheiro.size], [buf.solta, buf.solta.size], [buf.esc, topo * 4]];
  const eco = {
    b, n, W, historia, buf, textura, am, lugares, em, tem, nascimentos: 0, mortes: { fome: 0, velhice: 0, caca: 0, veneno: 0, desastre: 0 } as Record<string, number>,
    get mutacao() { return taxa; }, set mutacao(v: number) { taxa = v; },
    get pop() { return pop; },
    serie: [] as number[][], // para os gráficos: passo, vivas, mortes até ali por causa e quantas vivas tinham cada órgão
    passar(v: number) { b.passar(v); },
    pedra,
    // distância de um ponto até a pedra mais próxima; negativa dentro dela
    rocha(x: number, y: number) { const k = (v: number) => Math.floor(((((v % W) + W) % W) / W) * TP) % TP; return (pedra[k(y) * TP + k(x)] / 255) * 16 - 12; },
    // põe (ou tira) um círculo de pedra
    pintar(x: number, y: number, raio: number, tirar = false) {
      const z = W / TP, r = Math.max(raio, 1.5 * z), alcance = Math.min(TP / 2, Math.ceil((r + LONGE) / z) + 1), cx = Math.floor(x / z), cy = Math.floor(y / z);
      for (let j = -alcance; j < alcance; j++) for (let i = -alcance; i < alcance; i++) {
        const k = ((((cy + j) % TP) + TP) % TP) * TP + ((((cx + i) % TP) + TP) % TP), d = Math.hypot((cx + i + 0.5) * z - x, (cy + j + 0.5) * z - y) - r, v = Math.round((Math.min(LONGE, Math.max(-12, tirar ? -d : d)) + 12) / 16 * 255);
        pedra[k] = tirar ? Math.max(pedra[k], v) : Math.min(pedra[k], v);
      }
      mostrarPedra(cx - alcance, cy - alcance, 2 * alcance, 2 * alcance);
    },
    // põe comida em volta de um ponto; o lugar de cada pedaço a placa procura
    plantar(x: number, y: number, raio: number, tipo: number, quantos: number) {
      const de = n * FAIXA[tipo - 1], ate = n * FAIXA[tipo], d = new Uint32Array(quantos * 4), f = new Float32Array(d.buffer), v = (q: number) => ((q % W) + W) % W;
      let feitos = 0;
      for (let k = 0; k < quantos; k++) {
        const a = rnd() * 6.28, r = raio * Math.sqrt(rnd()), px = v(x + r * Math.cos(a)), py = v(y + r * Math.sin(a)), i = de + Math.floor(rnd() * (ate - de));
        if (eco.rocha(px, py) < 0) continue;
        d.set([i, tipo], feitos * 4); f.set([px, py], feitos * 4 + 2); feitos++;
      }
      if (feitos) mandar(semear, [0, 7, 8, 10, 11], d, Math.ceil(quantos / 16));
      return feitos;
    },
    // marca parte das vivas para morrer no próximo passo; os corpos viram carne, como em qualquer morte
    extinguir(parte: number) {
      const quem = lugares.flatMap((s) => (s && rnd() < parte ? [s.slot] : [])), d = new Uint32Array(Math.max(4, Math.ceil(quem.length / 4) * 4)).fill(SEM_MAE);
      d.set(quem); mandar(marcar, [9, 11], d, Math.ceil(d.length / 64));
      return quem.length;
    },
    // põe criaturas no mundo; com mãe, a energia é dela; sem mãe, vem de fora e entra na conta da luz
    parir(lista: { g: Genes; mae?: Ser; x?: number; y?: number; especie?: string }[]) {
      const feitos = lista.slice(0, vagos.tamanho);
      if (!feitos.length) return [];
      const d = new Uint32Array(feitos.length * 8), f = new Float32Array(d.buffer);
      const seres = feitos.map(({ g: exato, mae, x = rnd() * W, y = rnd() * W, especie }, k) => {
        const slot = vagos.tirar(), g = arredondar(exato), adulto = gasto(g), inteiro = Math.fround((adulto.massa + adulto.construir) * ENERGIA_CORPO), corpo = Math.round(inteiro * g.cria), ser = new Ser(historia, historia.nascer(g, mae?.id ?? 0, b.passo, especie), slot, orgaosDe(g), comeMais(g));
        instalar(slot, g, Math.sqrt(corpo / inteiro));
        d.set([slot, mae ? mae.slot : SEM_MAE, corpo, Math.round(corpo * 0.8)], k * 8);
        f.set([x, y, rnd() * 6.28, rnd()], k * 8 + 4);
        ocupar(ser);
        return ser;
      });
      mandar(nascer, [0, 1, 2, 3, 9, 10, 11, 16, 22], d, Math.ceil(feitos.length / 16));
      eco.nascimentos += seres.length;
      return seres;
    },
    // o mundo inteiro, para conferir contas: caro num mundo grande
    async ler(): Promise<Leitura> {
      const quando = b.passo, { fora, onde } = await trazer([b.buf.est, buf.vida, buf.com, buf.ener, buf.conta].map((x) => [x, 0, x.size]));
      const d = fora.getMappedRange().slice(0), tudo = (k: number) => [d, onde[k], ((onde[k + 1] ?? d.byteLength) - onde[k]) / 4] as const;
      fora.destroy();
      somarConta(new Uint32Array(d, onde[4], 2));
      return { est: new Float32Array(...tudo(0)), vida: new Int32Array(...tudo(1)), com: new Float32Array(...tudo(2)), ener: new Int32Array(...tudo(3)), calor, luz, passo: quando };
    },
    // recebe as novidades da placa, enterra os mortos e manda nascer. Chamar a cada 30 passos ou menos.
    async ciclo(): Promise<Novidades> {
      const quando = b.passo, { fora, onde } = await trazer([[buf.conta, 0, 16], [buf.avisos, 0, (AVISOS + b.topo) * 4]], (enc) => {
        enc.clearBuffer(buf.avisos, 0, AVISOS * 4);
        const p = enc.beginComputePass();
        for (const e of novidades) { p.setPipeline(e.pipe); p.setBindGroup(0, e.g); p.dispatchWorkgroups(e.vezes()); }
        p.end();
      });
      const d = new Uint32Array(fora.getMappedRange()), a = d.subarray(onde[1] / 4), maes: { g: Genes; mae: Ser }[] = [], comida = { pedacos: [...a.subarray(1, 6)], energia: [0, 1, 2, 3, 4].map((k) => a[11 + k] * 4096 + a[6 + k]) };
      somarConta(d);
      for (let k = AVISOS; k < AVISOS + a[0]; k++) {
        const s = lugares[a[k] >> 3]!, motivo = a[k] & 7;
        if (!motivo) { const g = historia.genomas.ler(s.id); maes.push({ g: taxa > 0 ? mutar(g, rnd, taxa) : g, mae: s }); continue; }
        desocupar(s);
        if (motivo < 6) { eco.mortes[MORTES[motivo]]++; historia.morrer(s.id, quando, motivo); } else { eco.nascimentos--; historia.desfazer(s.id, quando); } // a mãe não tinha mais energia: não chegou a nascer
      }
      fora.destroy();
      while (b.topo > 1 && !lugares[b.topo - 1]) b.topo--;
      eco.parir(maes);
      if (quando - amostra >= 600) { amostra = quando; historia.amostrar(quando); eco.serie = [...eco.serie, [quando, pop, ...MORTES.slice(1).map((m) => eco.mortes[m]), ...tem]]; if (eco.serie.length > PONTOS) eco.serie = eco.serie.filter((_, k) => k % 2 === 0); }
      return { calor, luz, passo: quando, comida };
    },
    // O mundo inteiro neste instante, para guardar. A cópia da placa e o que muda na CPU são tirados juntos, antes de qualquer espera; o resto é montado aos poucos.
    async retrato(): Promise<Blob> {
      refazer = true;
      const topo = b.topo, guardados = paraGuardar(topo), dentro: [GPUBuffer, number, number][] = [], quem = new Int32Array(pop * 3);
      let q = 0;
      for (const s of lugares) if (s) { quem.set([s.id, s.slot, ninho[s.slot * 4 + 3] ? ninho[s.slot * 4 + 2] - n * NN : 0], q); q += 3; }
      dentro.push([buf.neur, n * NN * 4, (neus.fim - n * NN) * 4]);
      const rochas = pedra.slice(), cab: Omit<Cabecalho, 'historia' | 'tamanhos'> = { formato: FORMATO, n, topo, passo: b.passo, mutacao: taxa, nascimentos: eco.nascimentos, mortes: { ...eco.mortes }, luz, calor, contaAntes, amostra, sol: b.sol, serie: { orgaos: ORGAOS.map(([q]) => q), pontos: eco.serie } };
      // a cópia deste instante fica na placa e vem em pedaços de 2 MB: centenas de uma vez parariam a tela
      const todos = [...guardados.map(([x, t]): [GPUBuffer, number, number] => [x, 0, t]), ...dentro], total = todos.reduce((s, x) => s + x[2], 0), blocos: Blob[] = [], enc = device.createCommandEncoder();
      if (!copiando && copia.size < total) { copia.destroy(); copia = faz(Math.ceil(total * 1.2 / 4) * 4); }
      const propria = copiando, c = propria ? faz(total) : copia; // duas gravações ao mesmo tempo: a segunda usa um lugar só dela
      copiando = true;
      let em = 0;
      for (const [x, o, t] of todos) if (t) { enc.copyBufferToBuffer(x, o, c, em, t); em += t; }
      device.queue.submit([enc.finish()]);
      const h = historia.retrato(folga);
      try { for (let o = 0; o < total; o += 2 ** 23) for (const vem of [0, 1, 2, 3].map((k) => o + k * 2 ** 21).filter((x) => x < total).map((x) => trazer([[c, x, Math.min(2 ** 21, total - x)]]))) { const { fora } = await vem; blocos.push(new Blob([fora.getMappedRange()])); fora.destroy(); await folga(); } }
      finally { if (propria) c.destroy(); else copiando = false; }
      const { cab: historiaCab, partes } = await h, soma = (l: ArrayBufferView[]) => l.reduce((s, x) => s + x.byteLength, 0);
      // o Blob copia o que recebe: também aos poucos
      const emBlob: Blob[] = [];
      for (const x of partes.flat()) for (let o = 0; o < x.byteLength; o += 2 ** 21) { emBlob.push(new Blob([new Uint8Array(x.buffer as ArrayBuffer, x.byteOffset + o, Math.min(2 ** 21, x.byteLength - o))])); if (emBlob.length % 4 === 0 || x.byteLength > 2 ** 20) await folga(); }
      const txt = new TextEncoder().encode(JSON.stringify({ ...cab, historia: historiaCab, tamanhos: [regioes.byteLength, ...partes.map(soma), quem.byteLength, ...guardados.map((x) => x[1]), dentro[0][2], rochas.byteLength] }));
      return new Blob([new Uint32Array([MAGICO, txt.length]), txt, regioes, ...emBlob, quem, ...blocos, rochas] as BlobPart[]);
    },
    // tudo sobre uma criatura agora: pontos do corpo, estado, neurônios, vida e o corpo do tamanho em que está
    async olhar(slot: number) {
      const k = slot * 4, tem = ninho[k + 3], dentro = internos(lugares[slot]?.g.cerebro ?? []), { fora, onde } = await trazer([[b.buf.nos, slot * NT * 16, NT * 16], [b.buf.est, slot * 32, 32], [buf.neur, slot * NN * 4, NN * 4], [buf.vida, slot * V * 4, V * 4], [b.buf.fen, slot * F * 4, F * 4], [buf.neur, ninho[k + 2] * 4, tem * 4]]);
      const d = fora.getMappedRange().slice(0), nos = new Float32Array(d, 0, NT * 4), corpo = new Float32Array(d, onde[4], F), i = Math.floor(corpo[0] / 2) * 4;
      const neur = new Float32Array(Math.max(NN, (dentro.at(-1) ?? 0) + 1)); // pela numeração do genoma
      neur.set(new Float32Array(d, onde[2], NN)); new Float32Array(d, onde[5], tem).forEach((v, q) => { neur[dentro[q]] = v; });
      fora.destroy();
      return { cabeca: [nos[0], nos[1]] as [number, number], meio: [nos[i], nos[i + 1]] as [number, number], est: new Float32Array(d, onde[1], 8), neur, vida: new Int32Array(d, onde[3], V), corpo };
    },
    async onde(slot: number) { return (await eco.olhar(slot)).meio; },
    // a criatura com o meio do corpo mais perto de um ponto, até `alcance` dele
    async achar(x: number, y: number, alcance: number) {
      const ordem = new Uint32Array(4), v = (q: number) => ((q % W) + W) % W, saida = faz(16);
      new Float32Array(ordem.buffer).set([v(x), v(y), alcance]);
      device.queue.writeBuffer(saida, 0, new Uint32Array([SEM_MAE]));
      const ordens = faz(16, A.STORAGE | A.COPY_DST); device.queue.writeBuffer(ordens, 0, ordem);
      const { fora } = await trazer([[saida, 0, 4]], (enc) => {
        const p = enc.beginComputePass();
        p.setPipeline(achar); p.setBindGroup(0, device.createBindGroup({ layout: achar.getBindGroupLayout(0), entries: [0, 1, 2, 3, 11, 23].map((binding) => ({ binding, resource: binding === 11 ? { buffer: ordens } : binding === 23 ? { buffer: saida } : recurso(binding) })) }));
        p.dispatchWorkgroups(vivas()); p.end();
      });
      const r = new Uint32Array(fora.getMappedRange())[0];
      for (const x of [fora, saida, ordens]) x.destroy();
      return r === SEM_MAE ? null : lugares[r & 0xfffff];
    },
    total(l: Leitura) { let s = 0; for (const e of l.ener) s += e; for (let k = 0; k < n; k++) for (let q = 0; q < 7; q++) s += l.vida[k * V + q]; return s; },
    comida(l: Leitura) { const q = COMIDAS.map(() => 0), en = COMIDAS.map(() => 0); for (let i = 0; i < NC; i++) if (l.ener[i] > 0 && l.com[i * 4 + 3] > 0) { q[l.com[i * 4 + 3] - 1]++; en[l.com[i * 4 + 3] - 1] += l.ener[i]; } return { pedacos: q, energia: en }; },
    fechar() { b.fechar(); copia.destroy(); textura.destroy(); Object.values(buf).forEach((x) => x.destroy()); },
  };
  if (volta) {
    const { cab: c, partes } = volta, novo = !!c.formato, topo = c.topo ?? n, de = novo ? 11 : 6, guardados = paraGuardar(topo).slice(0, novo ? 10 : 9), NEUR = 6;
    // [identidade, lugar, onde estavam os neurônios internos] e, no formato antigo, o tamanho
    const quem = novo ? (() => { const q = new Int32Array(partes[10]); return Array.from({ length: q.length / 3 }, (_, k) => [q[k * 3], q[k * 3 + 1], q[k * 3 + 2]]); })() : c.vivas!.map(([id, slot, escala, , em]) => [id, slot, em - n * NN, escala]);
    if (guardados.some(([, t], k) => (novo || k !== NEUR) && t !== partes[de + k]?.byteLength) || quem.some(([, slot]) => !(slot >= 0 && slot < topo))) { eco.fechar(); throw new Error('mundo guardado de outra versão'); }
    guardados.forEach(([x], k) => { if (novo || k !== NEUR) device.queue.writeBuffer(x, 0, partes[de + k]); });
    b.passo = c.passo; luz = c.luz; calor = c.calor; contaAntes = c.contaAntes; amostra = c.amostra; eco.nascimentos = c.nascimentos; eco.mortes = { ...eco.mortes, ...c.mortes }; b.sol = c.sol ?? 1;
    // pelo nome: um mundo guardado antes de existir um órgão novo continua certo
    if (c.serie) { const { orgaos, pontos } = c.serie, fixos = 1 + MORTES.length, de = ORGAOS.map(([q]) => orgaos.indexOf(q)); eco.serie = pontos.slice(-PONTOS).map((p) => [...p.slice(0, fixos), ...de.map((k) => (k < 0 ? 0 : p[fixos + k]))].map(Number)); }
    const escalas = novo ? new Float32Array(partes[20]) : new Float32Array(n).fill(-1);
    if (!novo) { for (const [, slot, , escala] of quem) escalas[slot] = escala; device.queue.writeBuffer(buf.esc, 0, escalas); }
    // compat: sem o endereço dos neurônios o mundo é de antes do cérebro sem limite; a atividade recomeça do zero e volta em poucos passos
    const lembra = novo || c.vivas!.every((v) => v.length > 4), velho = novo ? new Float32Array(partes[21]) : lembra ? new Float32Array(partes[de + NEUR]).subarray(n * NN) : null;
    if (!novo && lembra) device.queue.writeBuffer(buf.neur, 0, partes[de + NEUR], 0, n * NN * 4);
    let k = 0;
    const vidas = novo ? new Int32Array(partes[15]) : null;
    for (const [id, slot, em] of quem) {
      // a placa já tinha avisado da morte, mas a foto foi tirada antes de a CPU saber: a morte é registrada agora, como em `ciclo`
      if (vidas && escalas[slot] < 0) {
        const motivo = vidas[slot * V + 8] || 1;
        if (vidas[slot * V + 7] > 0) { eco.mortes[MORTES[motivo]]++; historia.morrer(id, c.passo, motivo); } else { eco.nascimentos--; historia.desfazer(id, c.passo); }
        continue;
      }
      const g = historia.genomas.ler(id), s = new Ser(historia, id, slot, orgaosDe(g), comeMais(g)), m = slot * 4;
      ocupar(s); instalar(slot, g, escalas[slot]);
      if (velho && ninho[m + 3]) device.queue.writeBuffer(buf.neur, ninho[m + 2] * 4, velho, em, ninho[m + 3]);
      if (++k % 500 === 0) await folga();
    }
    vagos = criarMonte(n, (s) => !lugares[s]);
    return eco;
  }
  // as primeiras são todas a mesma célula, perto das algas
  for (let falta = fundadores; falta > 0; falta -= 1000) { eco.parir(Array.from({ length: Math.min(falta, 1000) }, () => { const [x, y] = algas[Math.floor(rnd() * algas.length)]; return { g: MODELOS[0][1], x, y }; })); if (falta > 1000) await folga(); }
  return eco;
}
