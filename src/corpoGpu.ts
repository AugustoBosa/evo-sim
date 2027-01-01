// Física dos corpos da v2. Um passo = 1/60 s.
// Cada criatura é resolvida inteira por uma só tarefa da GPU: a coluna por restrições de posição (distância e ângulo),
// depois os membros, que aplicam força onde se prendem. Entre criaturas, só os nós da coluna colidem.
import { F, JUNTAS, L, NOS, NT, PARES, RMAX } from './corpo';

const BLOCO = 1024;
export const LADO = 2 * RMAX; // célula da grade de vizinhos = maior diâmetro
export const tamanhoMundo = (n: number, folga = 60) => Math.max(8, Math.ceil(Math.sqrt(n * folga) / LADO)) * LADO;

// `ini`: começo de cada célula, o total e os blocos da soma
export const tamanhoIni = (G: number) => (G * G + 1 + Math.ceil((G * G) / BLOCO)) * 4;

// Pedras: distância até a borda da pedra mais próxima (negativa por dentro), numa textura que cobre o mundo todo. De -12 a 4 unidades.
export const LONGE = 4;
export const ROCHA = /* wgsl */ `
fn rocha(p: vec2f) -> f32 { return textureSampleLevel(pedra, amP, p / u.W, 0.0).x * 16.0 - 12.0; }
`;

export const COMUM = /* wgsl */ `
struct U { n: u32, G: u32, W: f32, t: f32, modo: u32, passo: u32, a: f32, b: f32 };
struct Est { ang: f32, fase: f32, casa: vec2f, avanca: f32, vira: f32, nos: f32, sorte: f32 };
const NOS = ${NOS}u;
const NT = ${NT}u;
const PARES = ${PARES}u;
const JT = ${JUNTAS}u;
const TAU = 6.2831853;
@group(0) @binding(0) var<uniform> u: U;
fn dif(d: vec2f) -> vec2f { return d - u.W * round(d / u.W); }
fn gira(v: vec2f) -> vec2f { return vec2f(-v.y, v.x); }
fn seguro(v: vec2f, reserva: vec2f) -> vec2f { let l = length(v); return select(reserva, v / max(l, 1e-5), l > 1e-5); }
`;

const WGSL = COMUM + /* wgsl */ `
@group(0) @binding(1) var<storage, read_write> nos: array<vec4f>;
@group(0) @binding(2) var<storage, read> fen: array<f32>;
@group(0) @binding(3) var<storage, read_write> est: array<Est>;
@group(0) @binding(4) var<storage, read_write> cnt: array<atomic<u32>>;
@group(0) @binding(5) var<storage, read_write> ini: array<u32>;
@group(0) @binding(6) var<storage, read_write> ord: array<vec4f>;
@group(0) @binding(7) var<storage, read_write> ext: array<vec2f>;
@group(0) @binding(8) var pedra: texture_2d<f32>;
@group(0) @binding(9) var amP: sampler;
${ROCHA}

fn cel(p: vec2f) -> vec2i { return min(vec2i(p / ${LADO}), vec2i(i32(u.G) - 1)); }
fn idx(c: vec2i) -> u32 { let G = i32(u.G); let q = (c + G) % G; return u32(q.y * G + q.x); }
fn existe(i: u32) -> bool { return i < u.n * NOS && est[i / NOS].nos > 0.5 && f32(i % NOS) < fen[i / NOS * ${F}u]; } // est.nos = 0: lugar vago
fn ponto(i: u32) -> vec2f { return nos[i / NOS * NT + i % NOS].xy; }

@compute @workgroup_size(256) fn limpar(@builtin(global_invocation_id) g: vec3u) { if (g.x < u.G * u.G) { atomicStore(&cnt[g.x], 0u); } }
@compute @workgroup_size(256) fn contar(@builtin(global_invocation_id) g: vec3u) { if (existe(g.x)) { atomicAdd(&cnt[idx(cel(ponto(g.x)))], 1u); } }
// Soma acumulada em três passos: total de cada bloco de 1.024 células, soma dos blocos e, dentro de cada bloco, a de cada célula. Os totais dos blocos ficam no fim de ini.
var<workgroup> parcial: array<u32, 256>;
var<workgroup> bloco: atomic<u32>;
@compute @workgroup_size(256) fn somarBlocos(@builtin(workgroup_id) w: vec3u, @builtin(local_invocation_index) t: u32) {
  let T = u.G * u.G;
  let a = w.x * ${BLOCO}u + t * 4u;
  var s = 0u;
  for (var c = a; c < min(a + 4u, T); c++) { s += atomicLoad(&cnt[c]); }
  atomicAdd(&bloco, s);
  workgroupBarrier();
  if (t == 0u) { ini[T + 1u + w.x] = atomicLoad(&bloco); }
}
@compute @workgroup_size(256) fn acumularBlocos(@builtin(local_invocation_index) t: u32) {
  let T = u.G * u.G;
  let B = (T + ${BLOCO - 1}u) / ${BLOCO}u;
  let trecho = (B + 255u) / 256u;
  let a = min(t * trecho, B);
  let b = min(a + trecho, B);
  var s = 0u;
  for (var c = a; c < b; c++) { s += ini[T + 1u + c]; }
  parcial[t] = s;
  workgroupBarrier();
  if (t == 0u) {
    var soma = 0u;
    for (var k = 0u; k < 256u; k++) { let v = parcial[k]; parcial[k] = soma; soma += v; }
    ini[T] = soma;
  }
  workgroupBarrier();
  var acc = parcial[t];
  for (var c = a; c < b; c++) { let v = ini[T + 1u + c]; ini[T + 1u + c] = acc; acc += v; }
}
@compute @workgroup_size(256) fn acumular(@builtin(workgroup_id) w: vec3u, @builtin(local_invocation_index) t: u32) {
  let T = u.G * u.G;
  let a = min(w.x * ${BLOCO}u + t * 4u, T);
  let b = min(a + 4u, T);
  var s = 0u;
  for (var c = a; c < b; c++) { s += atomicLoad(&cnt[c]); }
  parcial[t] = s;
  workgroupBarrier();
  if (t == 0u) {
    var soma = ini[T + 1u + w.x];
    for (var k = 0u; k < 256u; k++) { let v = parcial[k]; parcial[k] = soma; soma += v; }
  }
  workgroupBarrier();
  var acc = parcial[t];
  for (var c = a; c < b; c++) { let v = atomicLoad(&cnt[c]); ini[c] = acc; atomicStore(&cnt[c], acc); acc += v; }
}
@compute @workgroup_size(256) fn espalhar(@builtin(global_invocation_id) g: vec3u) {
  if (!existe(g.x)) { return; }
  let p = ponto(g.x);
  ord[atomicAdd(&cnt[idx(cel(p))], 1u)] = vec4f(p, f32(g.x), fen[g.x / NOS * ${F}u + ${L.raio}u + g.x % NOS]);
}
@compute @workgroup_size(256) fn colidir(@builtin(global_invocation_id) g: vec3u) {
  if (g.x >= ini[u.G * u.G]) { return; }
  let eu = ord[g.x];
  let i = u32(eu.z);
  let c = cel(eu.xy);
  var fo = vec2f(0.0);
  for (var oy = -1; oy <= 1; oy++) { for (var ox = -1; ox <= 1; ox++) {
    let k = idx(c + vec2i(ox, oy));
    for (var t = ini[k]; t < ini[k + 1u]; t++) {
      let q = ord[t];
      if (u32(q.z) / NOS == i / NOS) { continue; }
      let d = dif(eu.xy - q.xy);
      let r = length(d);
      let falta = eu.w + q.w - r;
      if (falta > 0.0 && r > 1e-4) { fo += d / r * falta * 90.0 * min(eu.w, q.w); }
    }
  } }
  ext[i] = fo;
}

@compute @workgroup_size(16) fn mover(@builtin(global_invocation_id) gid: vec3u) {
  let b = gid.x;
  if (b >= u.n) { return; }
  let f0 = b * ${F}u;
  let n = u32(fen[f0]);
  let esp = fen[f0 + 1u];
  let sust = fen[f0 + 2u];
  let cil = fen[f0 + ${L.cilios}u];
  let flag = fen[f0 + ${L.flagelo}u];
  let ondaF = fen[f0 + ${L.freq}u];
  var e = est[b];
  let o = nos[b * NT].xy;
  var p: array<vec2f, ${NOS}>;
  var v: array<vec2f, ${NOS}>;
  var r: array<f32, ${NOS}>;
  var w: array<f32, ${NOS}>; // inverso da massa
  let antes = u32(e.nos);
  if (antes == 0u) { return; }
  // no mundo (modo 4), quem decide para onde ir é eco.ts; casa.x diz quanto o lugar é raso: perna rende no raso, nado no fundo
  let mundo = u.modo == 4u;
  let rendePerna = select(1.0, mix(0.35, 1.3, e.casa.x), mundo);
  let rendeNado = select(1.0, mix(1.1, 0.75, e.casa.x), mundo);
  for (var i = 0u; i < n; i++) {
    r[i] = fen[f0 + ${L.raio}u + i];
    w[i] = 1.0 / (r[i] * r[i]);
    if (i < antes) { let q = nos[b * NT + i]; p[i] = dif(q.xy - o); v[i] = q.zw; }
    else {
      // o corpo ganhou um nó: ele aparece na cauda
      var d = -vec2f(cos(e.ang), sin(e.ang));
      if (i > 1u) { d = seguro(p[i - 1u] - p[i - 2u], d); }
      p[i] = p[i - 1u] + d * esp;
      v[i] = v[i - 1u];
    }
  }
  e.nos = f32(n);
  var frente = vec2f(cos(e.ang), sin(e.ang));
  if (n > 1u) { frente = seguro(p[0] - p[min(2u, n - 1u)], frente); }

  // vontade: na bancada, passear; perto da borda do seu canto, voltar
  if (u.modo == 0u || u.modo == 1u) {
    let s = e.sorte * 50.0;
    e.avanca = 0.75 + 0.25 * sin(u.t * 0.5 + s);
    e.vira = 0.75 * sin(u.t * 0.43 + s * 1.7) * sin(u.t * 0.19 + s * 3.1);
    if (u.modo == 1u) {
      let casa = dif(e.casa - o - p[n / 2u]);
      let longe = length(casa) / u.a;
      let alvo = seguro(casa, frente);
      e.vira = mix(e.vira, clamp(2.0 * (frente.x * alvo.y - frente.y * alvo.x) + select(0.0, 1.0, dot(frente, alvo) < 0.0), -1.0, 1.0), smoothstep(0.35, 0.9, longe));
    }
  } else if (u.modo == 2u) { e.avanca = 1.0; e.vira = 0.0; }
  let livre = u.modo == 3u; // só para testar: sem água e sem vontade, as forças internas têm de somar zero
  if (livre) { e.avanca = 1.0; e.vira = 0.0; }

  // ---- membros: juntas, passo e a força que fazem no ponto onde se prendem ----
  e.fase = (e.fase + ${1 / 60} * TAU * ondaF * (0.35 + 0.65 * e.avanca)) % (TAU * 64.0);
  let dt = ${1 / 60};
  var raizes = array<vec2f, 2>(vec2f(0.0), vec2f(0.0)); // onde os membros do par anterior começam
  var i0 = 0u;
  var i1 = 0u;
  var fx = 0.0;
  if (!livre) { for (var m = 0u; m < PARES; m++) {
    let q = f0 + ${L.membro}u + m * 10u;
    let tam = fen[q];
    // galho: sai de uma junta do par anterior, e a força dele chega à coluna pela mesma raiz
    let galho = m > 0u && fen[f0 + ${L.novo}u + m * 4u] > 0.5;
    if (!galho) {
      let x = fen[q + 1u] * f32(n - 1u);
      i0 = min(u32(x), n - 1u);
      i1 = min(i0 + 1u, n - 1u);
      fx = x - f32(i0);
    }
    var ft = frente;
    if (n > 1u) { ft = seguro(p[select(i0, n - 2u, i0 == n - 1u)] - p[select(i1, n - 1u, i0 == n - 1u)], frente); }
    let eixo = mix(p[i0], p[i1], fx);
    let vel = mix(v[i0], v[i1], fx);
    let massa = mix(1.0 / w[i0], 1.0 / w[i1], fx);
    let raio = mix(r[i0], r[i1], fx);
    let ang0 = fen[q + 2u];
    let ex = f0 + ${L.extra}u + m * 4u;
    let larg = fen[q + 3u];
    let rig = fen[q + 4u];
    let pe = fen[q + 5u];
    let nad = fen[q + 6u];
    let dobra = fen[q + 8u];
    let tam0 = tam;
    var soma = vec2f(0.0);
    for (var lado = 0u; lado < 2u; lado++) {
      let s = 1.0 - 2.0 * f32(lado);
      var fl = ft; // para onde aponta aquilo de que o membro nasce
      var base = vec2f(0.0);
      var tam = tam0 * select(1.0, fen[ex + 1u], lado == 1u);
      if (galho) {
        let kp = b * NT + NOS + ((m - 1u) * 2u + lado) * JT;
        let jp = min(u32(fen[q + 1u] * f32(JT)), JT - 1u);
        base = dif(nos[kp + jp].xy - o);
        var de = raizes[lado];
        if (jp > 0u) { de = dif(nos[kp + jp - 1u].xy - o); }
        fl = seguro(base - de, ft);
        if (length(base - de) < 0.02) { tam = 0.0; } // o membro de onde ele sairia não existe
      }
      let nt = gira(fl) * s;
      let ang = ang0 + s * fen[ex];
      let seg = tam / f32(JT);
      let k0 = b * NT + NOS + (m * 2u + lado) * JT;
      if (!galho) { base = eixo + (fl * cos(ang) + nt * sin(ang)) * raio * 0.75; }
      raizes[lado] = base;
      if (tam < 0.1) { for (var k = 0u; k < JT; k++) { nos[k0 + k] = vec4f(o + base, 1.0, 0.0); } continue; }
      var j: array<vec2f, ${JUNTAS}>;
      for (var k = 0u; k < JT; k++) { j[k] = dif(nos[k0 + k].xy - o); }
      let ponta = j[JT - 1u];
      var andou = nos[k0 + JT - 1u].z;
      if (length(ponta - base) > 2.5 * tam) { for (var k = 0u; k < JT; k++) { j[k] = base + (fl * cos(ang) + nt * sin(ang)) * seg * f32(k + 1u); } }
      if (pe > 0.4) {
        // perna: o pé fica preso no chão e o corpo é puxado; quando fica longe demais, dá um passo
        let alvo = base + (fl * cos(ang) + nt * sin(ang)) * tam * 0.72 + vel * 0.14;
        var pePos = j[JT - 1u];
        let longe = length(pePos - alvo);
        let vez = fract(e.fase / TAU + fen[q + 9u] + 0.5 * f32(lado)) < 0.5;
        if (andou >= 1.0 && ((vez && longe > 0.28 * tam) || longe > 0.62 * tam)) { andou = 0.0; }
        if (andou < 1.0) { pePos = mix(pePos, alvo, 0.34); andou += 0.14; }
        else {
          let quer = ft * e.avanca * tam * ondaF * 0.95 + gira(eixo - p[n / 2u]) * e.vira * 1.6;
          soma += (quer - vel) * min(0.5, rendePerna * dt * 26.0 * pe * rig * (0.3 + larg) * tam / max(massa, 0.2)) * massa;
        }
        // juntas: empurrão numa, contrário na outra, e a corrente se ajusta nas duas pontas
        let jeito = gira(seguro(pePos - base, nt)) * s * dobra * seg;
        j[0] = mix(base, pePos, 0.33) + jeito;
        j[1] = mix(base, pePos, 0.7) + jeito * select(0.55, -0.5, rig > 0.95 && dobra * cos(ang) < 0.0);
        for (var z = 0; z < 4; z++) {
          j[2] = pePos;
          j[1] = j[2] + seguro(j[1] - j[2], ft) * seg;
          j[0] = j[1] + seguro(j[0] - j[1], ft) * seg;
          j[0] = base + seguro(j[0] - base, nt) * seg;
          j[1] = j[0] + seguro(j[1] - j[0], nt) * seg;
          j[2] = j[1] + seguro(pePos - j[1], nt) * min(seg, length(pePos - j[1]));
        }
      } else {
        // tentáculo, antena ou nadadeira: bate na água; quanto mais mole, mais a ponta atrasa
        let fase = e.fase + fen[q + 9u] * TAU;
        let forca = 0.12 + e.avanca * mix(0.34, 0.6, nad) * select(1.0, 0.25, fen[q + 7u] > 0.4);
        var ant = base;
        for (var k = 0u; k < JT; k++) {
          let a = ang + forca * sin(fase - f32(k) * 1.0 * (1.0 - rig)) + dobra * f32(k) + e.vira * s * 0.25 * nad;
          let pose = ant + (fl * cos(a) + nt * sin(a)) * seg;
          let atras = mix(0.1, 0.8, rig) / (1.0 + f32(k) * 0.35 * (1.0 - rig));
          j[k] = ant + seguro(mix(j[k], pose, atras) - ant, nt) * seg;
          ant = j[k];
        }
        let vp = (j[JT - 1u] - ponta) / dt;
        // a pá abre no golpe para trás e fecha na volta
        let volta = smoothstep(-1.0, 1.0, dot(vp - vel, ft));
        let area = tam * (larg + nad * 0.7) * mix(1.0, 0.22, volta * max(nad, 0.6));
        let fo = -vp * area * 0.55 * rendeNado;
        soma += fo * min(1.0, 6.0 * massa / max(length(fo), 1e-4)) * dt * 3.0;
        andou = 1.0;
      }
      for (var k = 0u; k < JT; k++) { nos[k0 + k] = vec4f(o + j[k], andou, 0.0); }
    }
    v[i0] += soma * (1.0 - fx) * w[i0];
    v[i1] += soma * fx * w[i1];
  } }

  // ---- coluna ----
  var cen = vec2f(0.0);
  var mt = 0.0;
  for (var i = 0u; i < n; i++) { cen += p[i] / w[i]; mt += 1.0 / w[i]; }
  cen /= mt;
  let empurra = select(select(1.0, mix(1.1, 0.5, e.casa.x), mundo) * e.avanca * (cil * 7.0 / (1.0 + 0.25 * f32(n)) + flag * ondaF * 2.2 / (0.6 + 0.4 * mt)), 0.0, livre);
  let torce = select(e.vira * (3.0 + cil * 5.0 + flag), 0.0, livre);
  let amp = fen[f0 + ${L.amp}u] * e.avanca;
  let atraso = fen[f0 + ${L.atraso}u];
  let h = ${1 / 120};
  // 0 = redonda, 1 = alongada: aos poucos, para que alongar um pouco já ajude um pouco
  let longa = clamp(1.5 * esp * f32(n - 1u) / (r[0] + r[n - 1u]), 0.0, 1.0);
  var forte = mix(0.1, 0.75, sust);
  for (var sub = 0; sub < 2; sub++) {
    var a: array<vec2f, ${NOS}>;
    for (var i = 0u; i < n; i++) {
      a[i] = p[i];
      v[i] += (frente * empurra + gira(p[i] - cen) * torce / (0.6 + 0.12 * f32(n * n)) * select(1.0, 0.5 + 0.35 * f32(n), mundo) + select(ext[b * NOS + i] * w[i], vec2f(0.0), livre)) * h;
      p[i] += v[i] * h;
    }
    for (var z = 0; z < 6; z++) {
      for (var i = 1u; i < n; i++) {
        let d = p[i] - p[i - 1u];
        let l = max(length(d), 1e-5);
        let c = d / l * (l - esp) / (w[i] + w[i - 1u]);
        p[i] -= c * w[i];
        p[i - 1u] += c * w[i - 1u];
      }
      // músculo = ângulo que cada junta quer ter; a onda desce da cabeça para a cauda
      for (var i = 1u; i + 1u < n; i++) {
        let d1 = p[i] - p[i - 1u];
        let d2 = p[i + 1u] - p[i];
        let quer = amp * (0.35 + 0.9 * f32(i) / f32(n)) * sin(e.fase - f32(i) * atraso) - e.vira * 0.9 / f32(n) + fen[f0 + ${L.enrola}u] / f32(n);
        let ang = atan2(d1.x * d2.y - d1.y * d2.x, dot(d1, d2));
        let g3 = gira(d2) / max(dot(d2, d2), 1e-4);
        let g1 = gira(d1) / max(dot(d1, d1), 1e-4);
        let g2 = -(g1 + g3);
        let den = w[i - 1u] * dot(g1, g1) + w[i] * dot(g2, g2) + w[i + 1u] * dot(g3, g3);
        let dobraMax = select(forte, 1.0, abs(ang) > 0.95); // dobra demais fecharia o corpo sobre si
        let c = clamp(ang - quer, -0.35, 0.35) * dobraMax / den;
        p[i - 1u] -= g1 * c * w[i - 1u];
        p[i] -= g2 * c * w[i];
        p[i + 1u] -= g3 * c * w[i + 1u];
      }
    }
    // pedra: põe para fora o que entrou neste passo; quem estava soterrado sai devagar
    if (mundo) { for (var i = 0u; i < n; i++) {
      let falta = r[i] * 0.9 - rocha(o + p[i]);
      if (falta > 0.0) {
        let q = o + p[i];
        let z = u.W / f32(textureDimensions(pedra).x);
        let fora = seguro(vec2f(rocha(q + vec2f(z, 0.0)) - rocha(q - vec2f(z, 0.0)), rocha(q + vec2f(0.0, z)) - rocha(q - vec2f(0.0, z))), frente);
        p[i] += fora * min(falta, max(dot(a[i] - p[i], fora), 0.0) + 0.04);
      }
    } }
    // teto de velocidade em relação ao centro: não cria nem tira impulso do corpo inteiro
    var vc = vec2f(0.0);
    for (var i = 0u; i < n; i++) { v[i] = (p[i] - a[i]) / h; vc += v[i] / w[i] / mt; }
    var pico = 1.0;
    for (var i = 0u; i < n; i++) { pico = max(pico, length(v[i] - vc)); }
    for (var i = 0u; i < n; i++) { v[i] = vc * min(1.0, 20.0 / max(length(vc), 1e-4)) + (v[i] - vc) * min(1.0, 20.0 / pico); }
    if (!livre) { for (var i = 0u; i < n; i++) {
      // água: resiste muito a andar de lado e pouco a andar de frente; é daí que sai o nado
      var t = frente;
      if (n > 1u) { t = seguro(p[select(i - 1u, 0u, i == 0u)] - p[min(i + 1u, n - 1u)], frente); }
      let vt = dot(v[i], t);
      let vn = v[i] - t * vt;
      let ao = mix(1.9, 0.75, longa);
      let fino = 1.0 / (0.45 + 0.55 * r[i]);
      v[i] = t * vt * exp(-h * ao * fino) + vn * exp(-h * mix(1.9, 8.5, longa) * fino);
    } }
  }
  if (n == 1u) { e.ang += e.vira * (0.5 + cil * 1.6 + flag * 0.3) * dt; }
  else { let d = seguro(p[0] - p[1], frente); e.ang = atan2(d.y, d.x); }
  for (var i = 0u; i < NOS; i++) {
    let k = min(i, n - 1u);
    let q = o + p[k];
    nos[b * NT + i] = vec4f(q - u.W * floor(q / u.W), v[k]);
  }
  est[b] = e;
}
`;

export interface Bichos {
  n: number; topo: number; W: number; device: GPUDevice; placa: string; erros: string[];
  buf: { u: GPUBuffer; nos: GPUBuffer; fen: GPUBuffer; est: GPUBuffer };
  corpos: Float32Array<ArrayBuffer>; // F por criatura; vazio no mundo, que não guarda cópia. `topo`: daí para cima todos os lugares estão vagos
  passo: number;
  modo: 0 | 1 | 2 | 3 | 4; // 0 passear, 1 passear perto de casa, 2 reto, 3 solto (teste), 4 mundo
  extra: ((p: GPUComputePassEncoder) => void) | null; // roda depois da física, a cada passo
  vizinhos: { G: number; limpar: GPUComputePipeline; somar: [GPUComputePipeline, number][]; ini: GPUBuffer; ord: GPUBuffer };
  raioCasa: number;
  sol: number; // quanto as plantas recebem de luz: 1 = normal
  pedra: GPUTexture; amP: GPUSampler;
  mudou(k: number): void; // reenvia o corpo k depois de gravarCorpo
  passar(vezes: number): void;
  ler(): Promise<{ nos: Float32Array; est: Float32Array }>;
  junto: { destroy(): void }[]; // o que quem desenha criou para este mundo: some com ele
  fechar(): void;
}

export async function abrirPlaca() {
  const ad = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' });
  if (!ad) throw new Error('sem WebGPU');
  const { maxStorageBufferBindingSize, maxBufferSize, maxTextureDimension2D } = ad.limits; // mundo grande passa dos limites padrão
  const device = await ad.requestDevice({ requiredLimits: { maxStorageBufferBindingSize, maxBufferSize, maxTextureDimension2D } });
  return { device, placa: `${ad.info.vendor} ${ad.info.architecture}`.trim() };
}

// Os programas da física, compilados uma vez por placa: cada retrato, oficina e mundo usa os mesmos
const ETAPAS = ['limpar', 'contar', 'somarBlocos', 'acumularBlocos', 'acumular', 'espalhar', 'colidir', 'mover'] as const;
const prontos = new WeakMap<GPUDevice, Record<(typeof ETAPAS)[number], GPUComputePipeline>>();
function programas(device: GPUDevice) {
  let p = prontos.get(device);
  if (!p) {
    const module = device.createShaderModule({ code: WGSL });
    prontos.set(device, p = Object.fromEntries(ETAPAS.map((entryPoint) => [entryPoint, device.createComputePipeline({ layout: 'auto', compute: { module, entryPoint } })])) as NonNullable<typeof p>);
  }
  return p;
}

// `quem`: os corpos, ou só quantos lugares, todos vagos. `casas`: onde cada um começa e para onde volta; sem isso, espalha ao acaso
export function criarBichos({ device, placa }: { device: GPUDevice; placa: string }, quem: Float32Array<ArrayBuffer> | number, W: number, casas?: [number, number][], TP = 256): Bichos {
  const vazio = typeof quem === 'number', corpos = vazio ? new Float32Array(0) : quem, n = vazio ? quem : corpos.length / F, G = Math.round(W / LADO), erros: string[] = [];
  const anotar = (e: Event) => { erros.push((e as GPUUncapturedErrorEvent).error.message); };
  device.addEventListener('uncapturederror', anotar);
  const A = GPUBufferUsage, faz = (size: number, usage = A.STORAGE | A.COPY_DST | A.COPY_SRC) => device.createBuffer({ size, usage });
  const buf = { u: faz(32, A.UNIFORM | A.COPY_DST), nos: faz(n * NT * 16), fen: faz(n * F * 4), est: faz(n * 32) };
  const todos = [buf.u, buf.nos, buf.fen, buf.est, faz(G * G * 4), faz(tamanhoIni(G)), faz(n * NOS * 16), faz(n * NOS * 8)];
  if (!vazio) {
  const nos = new Float32Array(n * NT * 4), est = new Float32Array(n * 8);
  for (let k = 0; k < n; k++) {
    const [x, y] = casas?.[k] ?? [Math.random() * W, Math.random() * W], a = Math.random() * 2 * Math.PI, esp = corpos[k * F + L.esp], q = corpos[k * F];
    for (let i = 0; i < NT; i++) { const d = Math.min(i, q - 1) * esp; nos.set([(x - Math.cos(a) * d + W) % W, (y - Math.sin(a) * d + W) % W, 0, 0], (k * NT + i) * 4); }
    est.set([a, Math.random() * 6, x, y, 0, 0, q, Math.random()], k * 8);
  }
  device.queue.writeBuffer(buf.nos, 0, nos);
  device.queue.writeBuffer(buf.est, 0, est);
  device.queue.writeBuffer(buf.fen, 0, corpos);
  }
  const pedra = device.createTexture({ size: [TP, TP], format: 'r8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST }), amP = device.createSampler({ addressModeU: 'repeat', addressModeV: 'repeat', magFilter: 'linear', minFilter: 'linear' });
  const blocos = Math.ceil((G * G) / BLOCO), nosDe = () => Math.ceil((b.topo * NOS) / 256);
  const usa: [(typeof ETAPAS)[number], number[], () => number][] = [
    ['limpar', [0, 4], () => Math.ceil((G * G) / 256)], ['contar', [0, 1, 2, 3, 4], nosDe], ['somarBlocos', [0, 4, 5], () => blocos], ['acumularBlocos', [0, 5], () => 1], ['acumular', [0, 4, 5], () => blocos],
    ['espalhar', [0, 1, 2, 3, 4, 6], nosDe], ['colidir', [0, 5, 6, 7], nosDe], ['mover', [0, 1, 2, 3, 7, 8, 9], () => Math.ceil(b.topo / 16)],
  ];
  const fila = usa.map(([entryPoint, b, vezes]) => {
    const pipe = programas(device)[entryPoint];
    return { pipe, vezes, grupo: device.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: b.map((binding) => ({ binding, resource: binding === 8 ? pedra.createView() : binding === 9 ? amP : { buffer: todos[binding] } })) }) };
  });
  const b: Bichos = {
    n, topo: n, W, device, placa, erros, buf, corpos, passo: 0, modo: casas ? 1 : 0, raioCasa: 6, sol: 1, pedra, amP, extra: null, vizinhos: { G, limpar: fila[0].pipe, somar: [[fila[2].pipe, blocos], [fila[3].pipe, 1], [fila[4].pipe, blocos]], ini: todos[5], ord: todos[6] },
    mudou(k) { device.queue.writeBuffer(buf.fen, k * F * 4, corpos, k * F, F); },
    passar(vezes) {
      for (let v = 0; v < vezes; v++) {
        const d = new ArrayBuffer(32), i = new Uint32Array(d), f = new Float32Array(d);
        i.set([n, G]); f.set([W, b.passo / 60], 2); i.set([b.modo, b.passo], 4); f[6] = b.raioCasa; f[7] = b.sol;
        device.queue.writeBuffer(buf.u, 0, d);
        const enc = device.createCommandEncoder(), pass = enc.beginComputePass();
        for (const e of fila) { pass.setPipeline(e.pipe); pass.setBindGroup(0, e.grupo); pass.dispatchWorkgroups(e.vezes()); }
        b.extra?.(pass);
        pass.end();
        device.queue.submit([enc.finish()]);
        b.passo++;
      }
    },
    async ler() {
      const N = n * NT * 16, fora = faz(N + n * 32, A.COPY_DST | A.MAP_READ), enc = device.createCommandEncoder();
      enc.copyBufferToBuffer(buf.nos, 0, fora, 0, N);
      enc.copyBufferToBuffer(buf.est, 0, fora, N, n * 32);
      device.queue.submit([enc.finish()]);
      await fora.mapAsync(GPUMapMode.READ);
      const d = new Float32Array(fora.getMappedRange().slice(0));
      fora.destroy();
      return { nos: d.subarray(0, N / 4), est: d.subarray(N / 4) };
    },
    junto: [],
    fechar() { device.removeEventListener('uncapturederror', anotar); [...todos, pedra, ...b.junto].forEach((x) => x.destroy()); },
  };
  return b;
}
