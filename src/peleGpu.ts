// Desenho dos corpos da v2: um retângulo por criatura e, em cada pixel, a distância até o contorno liso do corpo.
// Pele fina deixa ver o núcleo e os órgãos; couro, escama e carapaça escondem.
import { F, L, NOS } from './corpo';
import { COMUM, type Bichos } from './corpoGpu';

const LADRILHOS = [4, 8], ESC_PERTO = 14; // por lado: de longe e de perto
const FICHAS = 16384, LINHAS = 8192, LARG = 121; // criaturas com desenho completo ao mesmo tempo; a textura guarda uma por linha e recomeça na coluna seguinte
const MINIMO = 3; // menos pontos que isso na tela, de ponta a ponta: caminho curto, com a mesma aparência
export const CAM = /* wgsl */ `
struct Cam { centro: vec2f, tela: vec2f, esc: f32, t: f32, raioX: f32, molde: f32 };
@group(0) @binding(1) var<uniform> cam: Cam;
`;
export const TINTA = /* wgsl */ `
fn oklch(l: f32, c: f32, h: f32) -> vec3f {
  let a = c * cos(h * TAU);
  let b = c * sin(h * TAU);
  let q = vec3f(l + 0.3963377774 * a + 0.2158037573 * b, l - 0.1055613458 * a - 0.0638541728 * b, l - 0.0894841775 * a - 1.291485548 * b);
  let e = q * q * q;
  return clamp(mat3x3f(4.0767416621, -1.2684380046, -0.0041960863, -3.3077115913, 2.6097574011, -0.7034186147, 0.2309699292, -0.3413193965, 1.707614701) * e, vec3f(0.0), vec3f(1.0));
}
fn acaso(p: vec2f) -> vec2f { return fract(sin(vec2f(dot(p, vec2f(127.1, 311.7)), dot(p, vec2f(269.5, 183.3)))) * 43758.5453); }
fn ruido(p: vec2f) -> f32 {
  let i = floor(p);
  let f = p - i;
  let w = f * f * (3.0 - 2.0 * f);
  return mix(mix(acaso(i).x, acaso(i + vec2f(1.0, 0.0)).x, w.x), mix(acaso(i + vec2f(0.0, 1.0)).x, acaso(i + vec2f(1.0, 1.0)).x, w.x), w.y);
}
// um ponto por quadrado, longe das bordas: distância até ele
fn pontos(p: vec2f) -> f32 { let i = floor(p); return distance(p, i + 0.25 + 0.5 * acaso(i)); }
`;
const WGSL = COMUM + CAM + /* wgsl */ `
@group(0) @binding(2) var<storage, read> nos: array<vec4f>;
@group(0) @binding(3) var<storage, read> fen: array<f32>;
@group(0) @binding(4) var<storage, read> est: array<Est>;

// caixa de cada criatura (eixo e cantos) e lista de ladrilhos: criatura * 64 + ladrilho; membros que o tocam e trecho da coluna
struct Caixa { x: vec2f, a: vec2f, z: vec2f, T: f32, quem: f32 };
fn em(coluna: u32, vaga: u32) -> vec2u { return vec2u(coluna + vaga / ${LINHAS}u * ${LARG}u, vaga % ${LINHAS}u); }
struct V { @builtin(position) pos: vec4f, @location(0) p: vec2f, @location(1) @interpolate(flat) b: u32, @location(2) @interpolate(flat) usa: u32, @location(3) @interpolate(flat) quem: f32 }; // b: vaga na ficha; quem: a criatura

fn frenteDe(b: u32, n: u32) -> vec2f {
  let a = est[b].ang;
  let f = vec2f(cos(a), sin(a));
  if (n < 2u) { return f; }
  return seguro(dif(nos[b * NT].xy - nos[b * NT + min(2u, n - 1u)].xy), f);
}
fn ate(p: vec2f, a: vec2f, b: vec2f) -> f32 { let d = b - a; return distance(p, a + d * clamp(dot(p - a, d) / max(dot(d, d), 1e-6), 0.0, 1.0)); }
// O retângulo de cada criatura é dividido em ladrilhos. Só entram na lista os que tocam o corpo e estão na tela.
@group(1) @binding(0) var<storage, read_write> caixas: array<Caixa>;
@group(1) @binding(1) var<storage, read_write> lista: array<vec2u>;
@group(1) @binding(2) var<storage, read_write> conta: array<atomic<u32>, 12>; // 0 a 3: desenho dos ladrilhos; 4 a 7: das que têm poucos pontos; 8: fichas usadas
@group(1) @binding(5) var<storage, read_write> miudas: array<u32>;
// ficha da criatura visível, uma linha por bicho: placa integrada lê textura muito mais rápido que buffer.
// 0 a 27 = corpo; 28 a 63 = pontos, em relação à cabeça; 64 = frente, fase; 65 em diante = 7 pontos por membro:
// lugar, raio e um gene do membro (nadadeira, pinça, pé, rigidez, largura, bulbo e olho na ponta, quantos trechos)
@group(1) @binding(4) var<storage, read> tintas: array<vec4f>; // cor no lugar da dos genes: claro, cor, matiz, 1 = usar
@group(1) @binding(3) var fichaW: texture_storage_2d<rgba32float, write>;
@compute @workgroup_size(16) fn ladrilhar(@builtin(global_invocation_id) gid: vec3u) {
  let b = gid.x;
  if (b >= u.n || est[b].nos < 0.5) { return; }
  let T = select(${LADRILHOS[0]}u, ${LADRILHOS[1]}u, cam.esc > ${ESC_PERTO}.0);
  let f0 = b * ${F}u;
  let n = u32(fen[f0]);
  let o = nos[b * NT].xy;
  let alcance = fen[f0 + ${L.alcance}u] * 2.0 + fen[f0 + ${L.flagelo}u];
  if (any(abs(dif(o - cam.centro)) > cam.tela * 0.5 / cam.esc + alcance + 4.0)) { return; }
  let curta = alcance * cam.esc < ${MINIMO}.0 && cam.molde < 0.5;
  var vaga = ${FICHAS}u;
  if (!curta) { vaga = atomicAdd(&conta[8], 1u); }
  if (vaga >= min(u.n, ${FICHAS}u)) { miudas[atomicAdd(&conta[5], 1u)] = b; return; }
  let x = frenteDe(b, n);
  let y = gira(x);
  var P: array<vec2f, NT>;
  var R: array<f32, NOS>;
  var a = vec2f(0.0);
  var z = vec2f(0.0);
  for (var i = 0u; i < n; i++) {
    P[i] = dif(nos[b * NT + i].xy - o);
    R[i] = fen[f0 + ${L.raio}u + i];
    let q = vec2f(dot(P[i], x), dot(P[i], y));
    a = min(a, q - R[i]);
    z = max(z, q + R[i]);
  }
  for (var i = NOS; i < NT; i++) {
    if (fen[f0 + ${L.membro}u + (i - NOS) / (JT * 2u) * 10u] < 0.1) { continue; }
    P[i] = dif(nos[b * NT + i].xy - o);
    let q = vec2f(dot(P[i], x), dot(P[i], y));
    a = min(a, q - 1.5);
    z = max(z, q + 1.5);
  }
  let tin = tintas[b];
  for (var i = 0u; i < 28u; i++) {
    let q = f0 + i * 4u;
    var v = vec4f(fen[q], fen[q + 1u], fen[q + 2u], fen[q + 3u]);
    if (tin.w > 0.5) {
      if (i == ${(L.olho + 12) / 4}u) { v = vec4f(v.x, tin.z, tin.z, tin.y); } // espinho, matiz, matiz2, cor
      if (i == ${(L.olho + 16) / 4}u) { v = vec4f(tin.x, 0.0, max(fract(v.z), 0.7), v.w); } // claro, mancha, listra e pele, alcance
    }
    if (i == 25u) { v = vec4f(fen[f0 + ${L.olhar}u], fen[f0 + ${L.roda}u], select(clamp(fen[f0 + ${L.luz}u], 0.0, 1.0), 0.0, tin.w > 0.5), 0.0); } // aqui iria a digestão, que a pele não usa
    textureStore(fichaW, em(i, vaga), v);
  }
  for (var i = 0u; i < NT; i++) { textureStore(fichaW, em(28u + i, vaga), vec4f(P[i], 0.0, 0.0)); }
  textureStore(fichaW, em(64u, vaga), vec4f(x, est[b].fase, 0.0));
  var antes: array<vec2f, 14>; // o par anterior como foi desenhado: é dele que sai o galho
  var tinha = vec2f(0.0);
  var trAntes = 3u;
  for (var m = 0u; m < PARES; m++) {
    let q0 = f0 + ${L.membro}u + m * 10u;
    let galho = m > 0u && fen[f0 + ${L.novo}u + m * 4u] > 0.5;
    let pais = tinha;
    tinha = vec2f(0.0);
    if (fen[q0] < 0.1) { continue; }
    let onde = fen[q0 + 1u] * f32(n - 1u);
    let i0 = min(u32(onde), n - 1u);
    let i1 = min(i0 + 1u, n - 1u);
    let fx = onde - f32(i0);
    var ft = x;
    if (n > 1u) { ft = seguro(P[select(i0, n - 2u, i0 == n - 1u)] - P[select(i1, n - 1u, i0 == n - 1u)], x); }
    let ang0 = fen[q0 + 2u];
    let ex = f0 + ${L.extra}u + m * 4u;
    let larg = fen[q0 + 3u] * smoothstep(0.1, 0.5, fen[q0]);
    let bulbo = fen[ex + 2u];
    let rig = fen[q0 + 4u];
    let pe = fen[q0 + 5u];
    let nad = fen[q0 + 6u];
    let pin = fen[q0 + 7u];
    let trechos = select(3u, 6u, rig < 0.8 && cam.esc > 9.0);
    let genes = array<f32, 7>(nad, pin, pe, rig, larg, floor(bulbo * 100.0) + fen[ex + 3u] * 0.99, f32(trechos));
    var agora: array<vec2f, 14>;
    for (var l = 0u; l < 2u; l++) {
      let nt = gira(ft) * (1.0 - 2.0 * f32(l));
      let ang = ang0 + (1.0 - 2.0 * f32(l)) * fen[ex];
      let tam = fen[q0] * select(1.0, fen[ex + 1u], l == 1u);
      if (tam < 0.1 || (galho && pais[l] < 0.5)) { for (var k = 0u; k < 7u; k++) { textureStore(fichaW, em(65u + (m * 2u + l) * 7u + k, vaga), vec4f(0.0)); } continue; }
      tinha[l] = 1.0;
      var j0 = mix(P[i0], P[i1], fx) + (ft * cos(ang) + nt * sin(ang)) * mix(R[i0], R[i1], fx) * 0.75;
      if (galho) { j0 = antes[l * 7u + (min(u32(fen[q0 + 1u] * 3.0), 2u) + 1u) * trAntes / 3u]; }
      let k0 = NOS + (m * 2u + l) * JT;
      let J = array<vec2f, 4>(j0, P[k0], P[k0 + 1u], P[k0 + 2u]);
      for (var k = 0u; k < 7u; k++) {
        // membro mole vira curva; membro com osso mantém as juntas
        let v = min(f32(k) / f32(trechos), 1.0);
        let g = v * 3.0;
        let kk = min(u32(g + 0.001), 2u);
        let w = 1.0 - v;
        let macio = J[0] * w * w * w + (J[1] * 1.35 - (J[0] + J[2]) * 0.175) * 3.0 * w * w * v + (J[2] * 1.35 - (J[1] + J[3]) * 0.175) * 3.0 * w * v * v + J[3] * v * v * v;
        let c = mix(macio, mix(J[kk], J[kk + 1u], g - f32(kk)), select(smoothstep(0.45, 0.8, rig), 1.0, trechos == 3u));
        // nadadeira: abre em leque até dois terços e arredonda na ponta
        var r = larg * mix(1.15, mix(0.35, 0.7, pe) + 1.1 * fen[f0 + ${L.novo + 1}u + m * 4u], v) * (1.0 + 0.45 * fen[f0 + ${L.novo + 2}u + m * 4u] * cos(v * TAU * 1.5)) + nad * tam * 0.27 * smoothstep(0.0, 0.7, v) * (1.0 - 0.3 * smoothstep(0.7, 1.0, v));
        if (pin > 0.4 && k >= trechos) { r = min(larg, 0.45) * 0.9; }
        r = min(r + bulbo * (0.12 + larg * 0.9) * smoothstep(0.66, 1.0, v), 1.35);
        agora[l * 7u + k] = c;
        textureStore(fichaW, em(65u + (m * 2u + l) * 7u + k, vaga), vec4f(c, r, genes[k]));
        a = min(a, vec2f(dot(c, x), dot(c, y)) - r - 0.1); // o membro curvo passa das juntas
        z = max(z, vec2f(dot(c, x), dot(c, y)) + r + 0.1);
      }
    }
    antes = agora;
    trAntes = trechos;
  }
  let fl = fen[f0 + ${L.flagelo}u];
  a -= fen[f0 + ${L.lobos}u] * 0.35;
  z += fen[f0 + ${L.lobos}u] * 0.35;
  a -= 0.45 + vec2f(fl, min(fl, 0.8));
  z += 0.45 + vec2f(0.65, min(fl, 0.8));
  caixas[vaga] = Caixa(x, a, z, f32(T), f32(b));
  let halo = length(z - a) * 0.5 / f32(T) + 0.46 + fen[f0 + ${L.lobos}u] * 0.35;
  let canto = cam.tela * 0.5 / cam.esc + halo;
  let ro = dif(o - cam.centro);
  if (any(abs(ro) > canto + length(max(abs(a), abs(z))))) { return; }
  for (var t = 0u; t < T * T; t++) {
    let q = mix(a, z, (vec2f(f32(t % T), f32(t / T)) + 0.5) / f32(T));
    let c = x * q.x + y * q.y;
    if (any(abs(ro + c) > canto)) { continue; }
    var toca = distance(c, x * R[0]) < 0.65 + halo; // peças da boca
    var de = 99u;
    var fim = 0u;
    var perto1 = 1e3;
    var qual = 0u;
    for (var i = 0u; i < max(n - 1u, 1u); i++) {
      let j = min(i + 1u, n - 1u);
      let d = ate(c, P[i], P[j]) - max(R[i], R[j]);
      if (d < perto1) { perto1 = d; qual = i; }
      if (d < halo) { de = min(de, i); fim = i; }
    }
    if (de == 99u) { de = qual; fim = qual; } else { toca = true; }
    if (fl > 0.05) {
      let tr = select(seguro(P[n - 1u] - P[max(n, 2u) - 2u], -x), -x, n == 1u);
      toca = toca || ate(c, P[n - 1u], P[n - 1u] + tr * (fl + R[n - 1u])) < 0.55 + halo;
    }
    var bracos = 0u;
    for (var m = 0u; m < PARES; m++) {
      let q0 = f0 + ${L.membro}u + m * 10u;
      let tam = fen[q0];
      if (tam < 0.1) { continue; }
      let larg = fen[q0 + 3u];
      let alc = larg * (2.2 + 2.0 * fen[q0 + 7u] + 1.3 * fen[f0 + ${L.novo + 1}u + m * 4u] + 0.8 * fen[f0 + ${L.novo + 2}u + m * 4u]) + fen[q0 + 6u] * tam * 0.27 + fen[f0 + ${L.extra + 2}u + m * 4u] * (0.12 + larg) + 0.25 + 0.12 * tam + halo;
      let i0 = min(u32(fen[q0 + 1u] * f32(n - 1u) + 0.5), n - 1u);
      for (var l = 0u; l < 2u; l++) {
        if (l == 1u && tam * fen[f0 + ${L.extra + 1}u + m * 4u] < 0.1) { continue; }
        let k = NOS + (m * 2u + l) * JT;
        var raiz = P[i0];
        if (m > 0u && fen[f0 + ${L.novo}u + m * 4u] > 0.5) { raiz = P[k - 2u * JT + min(u32(fen[q0 + 1u] * 3.0), 2u)]; }
        if (min(min(ate(c, raiz, P[k]), ate(c, P[k], P[k + 1u])), ate(c, P[k + 1u], P[k + 2u])) < alc) { bracos |= 1u << (m * 2u + l); }
      }
    }
    if (toca || bracos != 0u) { lista[atomicAdd(&conta[1], 1u)] = vec2u(vaga * 64u + t, bracos | (de << 8u) | (fim << 16u)); }
  }
}
@group(1) @binding(0) var<storage, read> caixasL: array<Caixa>;
@group(1) @binding(1) var<storage, read> listaL: array<vec2u>;
@group(1) @binding(3) var ficha: texture_2d<f32>;
fn gene(b: u32, i: u32) -> f32 { return textureLoad(ficha, em(i / 4u, b), 0)[i % 4u]; }
fn no(b: u32, i: u32) -> vec2f { return textureLoad(ficha, em(28u + i, b), 0).xy; }
@vertex fn vs(@builtin(vertex_index) v: u32, @builtin(instance_index) inst: u32) -> V {
  let e = listaL[inst];
  let b = e.x / 64u;
  let k = caixasL[b];
  let T = u32(k.T);
  let t = e.x % 64u;
  let q = mix(k.a, k.z, vec2f(f32(t % T + (v & 1u)), f32(t / T + (v >> 1u))) / k.T);
  let p = k.x * q.x + gira(k.x) * q.y;
  let tela = (dif(nos[u32(k.quem) * NT].xy - cam.centro) + p) * cam.esc / (cam.tela * 0.5);
  var s: V;
  s.pos = vec4f(tela.x, -tela.y, 0.0, 1.0);
  s.p = p;
  s.b = b;
  s.usa = e.y;
  s.quem = k.quem;
  return s;
}

${TINTA}fn une(a: f32, b: f32, k: f32) -> f32 { let h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
struct Tira { d: f32, t: f32, dir: vec2f, r: f32, q: vec2f };
fn tira(p: vec2f, a: vec2f, b: vec2f, ra: f32, rb: f32) -> Tira {
  let ba = b - a;
  // cone com pontas redondas: a borda tangencia os dois círculos, sem quina onde a largura muda
  let c = max(length(ba), 1e-3);
  let k = clamp((rb - ra) / c, -0.94, 0.94);
  let x = dot(p - a, ba) / c;
  let y = abs(dot(p - a, gira(ba))) / c;
  let t = clamp((x + k * y / sqrt(1.0 - k * k)) / c, 0.0, 1.0);
  let r = mix(ra, rb, t);
  let q = p - a - ba * t;
  return Tira(length(q) - r, t, seguro(ba, vec2f(1.0, 0.0)), r, q);
}
// pinta c por cima do que já existe
fn por(f: ptr<function, vec4f>, c: vec3f, a: f32) { *f = vec4f(mix((*f).rgb, c, a), (*f).a + (1.0 - (*f).a) * a); }

// 1 mancha de pigmento; 2 taça; 3 furo; 4 lente. w = lugar no olho; wl = o mesmo, sem girar, para o brilho
fn olho(w: vec2f, R: f32, dirOlho: vec2f, grau: f32, wl: vec2f, px: f32, tom: f32, escuro: vec3f, olhar: f32) -> vec3f {
  let l = length(w);
  let olha = dirOlho * R;
  let taca = smoothstep(0.9, 1.7, grau);
  let furo = smoothstep(1.7, 2.6, grau);
  let lente = smoothstep(2.7, 3.5, grau);
  var ol = oklch(0.36, 0.11, 0.07);
  ol = mix(ol, mix(oklch(0.24, 0.08, 0.06), oklch(0.82, 0.07, 0.17), smoothstep(-0.2, 0.75, dot(w, olha) / (R * R))), taca);
  let br = vec3f(0.95, 0.95, 0.9) * (0.8 + 0.2 * sqrt(max(1.0 - l * l / (R * R), 0.0)));
  ol = mix(ol, mix(br, oklch(0.74, 0.14, tom + 0.5 * olhar) * (0.7 + 0.3 * br.x), smoothstep(0.1, 0.45, olhar)), furo);
  // pupila: redonda, depois fenda, depois anel
  let wp = w - olha * 0.28;
  let fenda = smoothstep(0.35, 0.55, olhar) * (1.0 - smoothstep(0.78, 0.88, olhar));
  let lp = length(wp);
  let lf = length(vec2f(dot(wp, dirOlho) * mix(1.0, 0.55, fenda), dot(wp, gira(dirOlho)) * mix(1.0, 2.6, fenda)));
  let pup = mix(lf - R * mix(0.3, 0.42, lente), abs(lp - R * 0.42) - R * 0.11, smoothstep(0.8, 0.9, olhar));
  let iris = oklch(0.66, 0.15, tom + 0.3) * (0.75 + 0.5 * smoothstep(0.2, 0.7, lp / R));
  ol = mix(ol, iris, lente * smoothstep(px, -px, lp - R * 0.68));
  ol = mix(ol, vec3f(0.03), furo * smoothstep(px, -px, pup));
  ol = mix(ol, vec3f(1.0), lente * smoothstep(px, -px, length(wl + vec2f(0.28, 0.32) * R) - R * 0.2));
  ol = mix(ol, escuro * 0.6, smoothstep(R * 0.86, R * 0.98, l) * 0.9);
  return ol;
}
@fragment fn fs(e: V) -> @location(0) vec4f {
  let b = e.b;
  let p = e.p;
  let n = u32(gene(b, 0u));
  let px = 1.0 / cam.esc; // tamanho de um pixel no mundo
  let perto = smoothstep(9.0, 26.0, cam.esc); // 0 = de longe, sem miudezas
  let esp = gene(b, 1u);
  let sust = gene(b, 2u);
  let geral = textureLoad(ficha, em(64u, b), 0);
  let fase = geral.z;
  let frente = geral.xy;

  // ---- coluna ----
  var d = 1e3;
  var somaW = 0.0;
  var s = 0.0;
  var eixo = vec2f(0.0);
  var raio = 0.0;
  var q = vec2f(0.0);
  let de = (e.usa >> 8u) & 255u;
  for (var i = de; i <= e.usa >> 16u; i++) {
    let j = min(i + 1u, n - 1u);
    let c = tira(p, no(b, i), no(b, j), gene(b, ${L.raio}u + i), gene(b, ${L.raio}u + j));
    d = select(une(d, c.d, 0.22), c.d, i == de);
    let w = exp(-c.d * 9.0) + 1e-9;
    somaW += w;
    s += w * (f32(i) + c.t);
    eixo += w * select(-c.dir, frente, n == 1u);
    raio += w * c.r;
    q += w * c.q;
  }
  s = s / somaW * esp;
  eixo = seguro(eixo, frente);
  raio /= somaW;
  q /= somaW;
  let lat = dot(q, gira(eixo));
  let cp = seguro(q, eixo);
  let volta = acos(clamp(dot(cp, eixo), -1.0, 1.0)) * raio + s; // posição ao longo do contorno, sem salto entre as pontas
  let lobos = gene(b, ${L.lobos}u);
  if (lobos > 0.02) {
    let meia = 3.1416 * raio + esp * f32(n - 1u); // da frente até a cauda, por um lado
    d -= lobos * 0.4 * min(raio, 0.9) * cos(volta / meia * 3.1416 * round(gene(b, ${L.nLobos}u))) * smoothstep(-raio, 0.0, d);
  }
  let espinho = gene(b, ${L.olho + 12}u);
  if (espinho > 0.02 && d < espinho * 0.5) {
    let u1 = abs(fract(volta / 0.42) - 0.5) * 2.0;
    d -= espinho * 0.42 * pow(max(1.0 - u1, 0.0), 1.6) * smoothstep(-0.25, 0.0, d);
  }

  // ---- membros ----
  var dm = 1e3;
  var mt = 0.0;
  var mq = vec2f(0.0);
  var mr = 1.0;
  var mNad = 0.0;
  var mDir = vec2f(1.0, 0.0);
  var mPe = 0.0;
  var mRig = 0.0;
  var liga = 0.15;
  var qual = 0u;
  var pontaOlho = vec3f(0.0);
  var pontaDir = vec2f(1.0, 0.0);
  for (var usa = e.usa & 255u; usa != 0u; usa &= usa - 1u) {
    let l0 = 65u + firstTrailingBit(usa) * 7u;
    let trechos = u32(textureLoad(ficha, em(l0 + 6u, b), 0).w);
    var a = textureLoad(ficha, em(l0, b), 0);
    for (var k = 1u; k <= trechos; k++) {
      let c = textureLoad(ficha, em(l0 + k, b), 0);
      let h = tira(p, a.xy, c.xy, a.z, c.z);
      if (h.d < dm) { dm = h.d; mt = (f32(k - 1u) + h.t) / f32(trechos); mq = h.q; mr = h.r; mDir = h.dir; qual = l0; }
      a = c;
    }
  }
  if (qual != 0u) {
    // só o membro mais perto ganha ponta: garra ou pé
    mNad = textureLoad(ficha, em(qual, b), 0).w;
    let pin = textureLoad(ficha, em(qual + 1u, b), 0).w;
    mPe = textureLoad(ficha, em(qual + 2u, b), 0).w;
    mRig = textureLoad(ficha, em(qual + 3u, b), 0).w;
    let larg = textureLoad(ficha, em(qual + 4u, b), 0).w;
    liga = 0.1 + min(larg, 0.6) * 0.9;
    let fim = textureLoad(ficha, em(qual + 5u, b), 0).w;
    if (fract(fim) > 0.3) {
      let u1 = u32(textureLoad(ficha, em(qual + 6u, b), 0).w);
      let c = textureLoad(ficha, em(qual + u1, b), 0);
      pontaDir = seguro(c.xy - textureLoad(ficha, em(qual + u1 - 1u, b), 0).xy, frente);
      pontaOlho = vec3f(c.xy, max(c.z, 0.12) * 0.8 * smoothstep(0.3, 0.6, fract(fim)));
    }
    let temPe = perto > 0.0 && mPe > 0.4 && larg > 0.17;
    if (pin > 0.4 || temPe) {
      let ult = u32(textureLoad(ficha, em(qual + 6u, b), 0).w);
      let c = textureLoad(ficha, em(qual + ult, b), 0).xy;
      let dir = seguro(c - textureLoad(ficha, em(qual + ult - 1u, b), 0).xy, frente);
      if (pin > 0.4) {
        // garra: duas pontas curvas que abrem e fecham
        let g2 = p - c;
        let gx = dot(g2, dir);
        let gy = dot(g2, gira(dir));
        let R = min(larg, 0.45) * (1.0 + pin * 1.1); // garra enorme passaria da caixa do corpo
        let palma = length(vec2f((gx - R * 0.45) / 1.35, gy)) - R;
        let abre = 0.12 + 0.16 * (0.5 + 0.5 * sin(fase * 0.7));
        let corte = R * 0.02 + abre * (gx - R * 0.35) - abs(gy - R * 0.12);
        dm = une(dm, max(palma, min(corte, gx - R * 0.35)), 0.08);
      } else {
        // pé: três dedos
        for (var z = -1; z <= 1; z++) {
          let an = f32(z) * 0.6;
          dm = une(dm, tira(p, c, c + (dir * cos(an) + gira(dir) * sin(an)) * min(larg, 0.5) * 2.1, min(larg, 0.5) * 0.36, min(larg, 0.5) * 0.16).d, 0.05);
        }
      }
    }
  }
  let ehMembro = smoothstep(-0.06, 0.1, d - dm);
  let dt = une(d, dm, liga);

  let cil = gene(b, ${L.cilios}u);
  let fl = gene(b, ${L.flagelo}u);
  let g0 = ${L.olho}u;
  let bocaFora = max(max(gene(b, g0 + 5u), gene(b, g0 + 6u)), max(gene(b, g0 + 7u), gene(b, g0 + 8u)));
  // quase todo o retângulo é água: sai antes da parte cara
  if (dt > 0.45 && fl < 0.05 && (bocaFora < 0.05 || dot(p, frente) < 0.0 || dt > 1.1)) { discard; }

  if (cam.molde > 0.5) { if (dt < px * 0.7) { return vec4f(1.0); } discard; }

  // ---- cor ----
  let couro = gene(b, g0 + 9u);
  let escama = gene(b, g0 + 10u);
  let carap = gene(b, g0 + 11u);
  let mancha = gene(b, g0 + 17u);
  let resto = gene(b, ${L.opaco}u);
  let listra = floor(resto) / 100.0;
  let opaco = fract(resto) * (1.0 - cam.raioX);
  let folha = 0.6 * gene(b, 102u); // pele que vive de luz puxa para o verde
  let c1 = mix(oklch(gene(b, g0 + 16u), gene(b, g0 + 15u), gene(b, g0 + 13u)), oklch(0.68, 0.15, 0.37), folha);
  let c2 = mix(oklch(gene(b, g0 + 16u) * 0.72, gene(b, g0 + 15u) * 1.1, gene(b, g0 + 14u)), oklch(0.5, 0.12, 0.4), folha);
  let claro = oklch(min(gene(b, g0 + 16u) + 0.2, 0.96), gene(b, g0 + 15u) * 0.6, gene(b, g0 + 13u));
  let escuro = oklch(gene(b, g0 + 16u) * 0.34, gene(b, g0 + 15u) * 0.6, gene(b, g0 + 13u));
  let sx = s - dot(q, eixo); // continua valendo além das pontas
  let uv = vec2f(sx, abs(lat)); // espelhado: os dois lados têm o mesmo desenho
  var cor = mix(c1, c2, mancha * smoothstep(0.5, 0.62, ruido(uv * 2.6 + 7.0)));
  cor = mix(cor, c2, listra * 0.9 * smoothstep(0.35, 0.65, 0.5 + 0.5 * sin(sx * 5.2 + cos(lat * 2.0))));
  cor = mix(cor, claro, 0.35 * (1.0 - smoothstep(0.0, 0.5, abs(lat) / raio)) * (1.0 - listra)); // dorso mais claro
  let corM = mix(mix(c1, c2, 0.25 + 0.5 * mt), escuro, mPe * mRig * 0.55 * smoothstep(0.82, 1.0, mt));
  cor = mix(cor, corM, ehMembro);

  if (perto == 0.0 && fl < 0.05) {
    // de longe, cada bicho tem poucos pixels: cor, luz, contorno e um ponto no lugar do olho
    let n2 = mix(q / max(raio, 0.05), mq / max(mr, 0.03), ehMembro);
    let luz2 = 0.78 - 0.32 * dot(n2, vec2f(0.6, 0.8));
    var f2 = mix(vec4f(mix(claro, c1, 0.5) * luz2, 0.62), vec4f(cor * luz2, 1.0), opaco);
    f2 = mix(f2, vec4f(mix(claro, escuro, opaco), 1.0), 0.7 * smoothstep(-px * 2.0, 0.0, dt));
    if (gene(b, g0) > 0.5 && gene(b, ${L.olhoPos}u) < 0.1) {
      let r1 = gene(b, ${L.raio}u);
      let an = mix(0.42, 1.4, gene(b, g0 + 1u));
      let w = vec2f(dot(p, frente), abs(dot(p, gira(frente)))) - vec2f(cos(an), sin(an)) * r1 * 0.75;
      f2 = mix(f2, vec4f(0.95, 0.95, 0.9, 1.0), smoothstep(1.4, 0.4, length(w) / max(px, gene(b, g0 + 2u) * r1)));
    }
    let a2 = f2.a * smoothstep(px * 0.75, -px * 0.75, dt);
    let s2 = 0.3 * smoothstep(0.4, 0.0, dt);
    let t2 = a2 + s2 * (1.0 - a2);
    return vec4f(f2.rgb * a2, t2);
  }
  // relevo: bola achatada, com luz de cima e da esquerda
  let nc = vec3f(q / max(raio, 0.05), 0.0);
  let nm = vec3f(mq / max(mr, 0.03) * (1.0 - 0.75 * mNad), 0.0);
  var N = mix(nc, nm, ehMembro);
  N = N * min(1.0, 0.96 / max(length(N), 1e-3));
  N.z = sqrt(max(1.0 - dot(N.xy, N.xy), 0.05));
  if (perto > 0.0 && escama > 0.03 && ehMembro < 0.9) {
    // escamas em fileiras alternadas, viradas para a cauda
    let te = 0.24;
    let fila = floor(sx / te);
    let ce = vec2f(fract(sx / te), fract(abs(lat) / te * 0.9 + 0.5 * (fila % 2.0)) - 0.5);
    let arco = length(vec2f(ce.x, ce.y * 1.7));
    let forca = escama * perto * (1.0 - ehMembro) * smoothstep(0.0, 0.18, -d);
    cor = mix(cor, mix(escuro, cor, 0.35), forca * smoothstep(0.72, 0.95, arco) * 0.75);
    cor = mix(cor, claro, forca * 0.35 * smoothstep(0.7, 0.2, arco));
  }
  if (carap > 0.03) {
    // placas: um sulco por gomo e uma linha no meio das costas
    let gomo = select(0.95, max(esp, 0.7), n > 1u);
    let u1 = abs(fract(sx / gomo + 0.5 + 0.08 * cos(lat * 2.2)) - 0.5) * gomo;
    let sulco = max(smoothstep(0.055 + px, 0.0, u1), smoothstep(0.035 + px, 0.0, abs(lat)) * step(0.8, s) );
    cor = mix(cor, escuro, carap * (1.0 - ehMembro) * sulco * 0.8 * step(0.12, -d));
  }
  let luz = normalize(vec3f(-0.45, -0.6, 0.75));
  let dif0 = max(dot(N, luz), 0.0);
  let brilho = pow(max(dot(N, normalize(luz + vec3f(0.0, 0.0, 1.0))), 0.0), mix(14.0, 60.0, max(carap, escama * 0.5)));
  var pele = cor * (0.42 + 0.72 * dif0) + (0.1 + 0.5 * carap + 0.2 * escama) * brilho;
  pele = mix(pele, pele * (0.86 + 0.28 * ruido(uv * 14.0)), couro * perto * (1.0 - ehMembro) * 0.6);

  // ---- célula: gel claro, membrana dupla, núcleo e órgãos ----
  let fundo = clamp(-dt / max(mix(raio, mr, ehMembro), 0.05), 0.0, 1.0);
  var gel = mix(c1, claro, 0.25 + 0.3 * dif0);
  var ag = mix(0.62, 0.3, smoothstep(0.0, 0.75, fundo));
  var cel = vec4f(gel * (0.75 + 0.35 * dif0), ag);
  if (perto > 0.0) {
    let gr = pontos(uv * 6.5 + vec2f(0.12 * sin(cam.t * 0.5 + s), 0.0));
    por(&cel, claro, 0.3 * perto * smoothstep(0.2, 0.12, gr) * smoothstep(0.05, 0.2, -dt) * (1.0 - ehMembro));
  }
  // tubo digestivo: da boca até perto do fim
  let compr = esp * f32(n - 1u);
  let interno = 1.0 - ehMembro;
  let est0 = oklch(0.74, 0.12, 0.2);
  if (n > 2u) {
    let u1 = clamp(s / compr, 0.0, 1.0);
    let bojo = 0.13 + 0.3 * exp(-pow((u1 - 0.38) * 6.0, 2.0));
    let dd = abs(lat + 0.12 * raio * sin(u1 * 22.0) * step(0.5, u1)) - bojo * raio;
    por(&cel, est0 * (0.7 + 0.3 * dif0), interno * 0.7 * smoothstep(px + 0.03, -0.03, dd) * smoothstep(0.02, 0.1, u1) * smoothstep(0.97, 0.9, u1));
  } else {
    let vac = no(b, 0) * 0.5 + no(b, n - 1u) * 0.5 + frente * raio * 0.32 + gira(frente) * raio * 0.34;
    let dv = length(p - vac) - raio * (0.2 + 0.015 * sin(cam.t * 1.3 + e.quem));
    por(&cel, est0, 0.55 * smoothstep(px + 0.02, -0.02, dv));
    por(&cel, claro, 0.6 * smoothstep(px + 0.02, 0.0, abs(dv)));
  }
  // osso
  if (sust > 0.4 && n > 1u) {
    let vert = 0.05 + 0.05 * smoothstep(0.28, 0.1, abs(fract(s / esp + 0.5) - 0.5));
    por(&cel, vec3f(0.95, 0.93, 0.85), interno * (sust - 0.4) * 1.5 * smoothstep(px + 0.01, -0.01, abs(lat) - vert * (0.6 + raio)));
  }
  if (mRig > 0.6) { por(&cel, vec3f(0.95, 0.93, 0.85), ehMembro * 0.8 * smoothstep(px + 0.01, -0.01, length(mq) - 0.22 * mr) * (1.0 - mNad)); }
  // núcleo: um por célula; em corpo comprido, um pequeno por gomo
  {
    let gomo = select(0.0, round(s / max(esp, 0.01)), n > 2u);
    var cn = no(b, 0) * 0.5 + no(b, n - 1u) * 0.5 - frente * raio * 0.18 - gira(frente) * raio * 0.1;
    var rn = raio * 0.34;
    var dn = length(p - cn) - rn;
    if (n > 2u) { rn = 0.13 * raio + 0.03; dn = length(vec2f(s - gomo * esp, abs(lat) - raio * 0.55)) - rn; }
    let nuc = oklch(0.42, 0.11, gene(b, g0 + 14u) + 0.42);
    por(&cel, mix(nuc, claro, 0.25 * smoothstep(0.0, -rn, dn)), interno * 0.85 * smoothstep(px + 0.02, -0.02, dn));
    por(&cel, nuc * 0.45, interno * 0.9 * smoothstep(px + 0.02, -0.01, dn + rn * 0.66));
  }
  // membrana dupla
  let lin = 0.035 + px * 0.6;
  por(&cel, claro, 0.9 * smoothstep(lin + px, lin * 0.4, abs(dt + lin * 1.3)));
  por(&cel, c2, 0.45 * perto * smoothstep(lin, 0.0, abs(dt + lin * 4.0)));
  por(&cel, vec3f(1.0), 0.32 * smoothstep(0.93, 1.0, dot(N, luz)) * (1.0 - ehMembro));
  // nadadeira: lâmina fina com raios
  let raios = 0.5 + 0.5 * cos(atan2(dot(mq, gira(mDir)), 0.55 + mt) * 34.0);
  let lamina = mix(corM, claro, 0.35 * raios) * (0.7 + 0.4 * dif0);
  let ehNad = ehMembro * smoothstep(0.25, 0.6, mNad) * smoothstep(0.05, 0.3, mt);

  var f = mix(cel, vec4f(pele, 1.0), opaco);
  f = mix(f, vec4f(lamina, 0.72), ehNad * 0.85);
  // contorno escuro da pele grossa
  f = mix(f, vec4f(escuro, 1.0), max(opaco, 0.25 * ehNad) * 0.85 * smoothstep(-0.05 - px * 1.3, -0.01, dt));
  var a = f.a * smoothstep(px * 0.75, -px * 0.75, dt);
  var c = f.rgb;

  // ---- por fora: cílios, flagelo e peças da boca, atrás do corpo ----
  var ex = vec4f(0.0);
  if (cil > 0.02 && d > -0.03 && perto > 0.0) {
    let compC = 0.32 * cil + 0.05;
    let bate = 0.1 * sin(volta * 3.0 - cam.t * 7.0) * clamp(d / compC, 0.0, 1.0);
    let u1 = abs(fract((volta + bate) / 0.15) - 0.5) * 0.15;
    por(&ex, claro, perto * 0.8 * smoothstep(0.02 + px * 0.7, 0.004, u1) * smoothstep(compC, compC * 0.5, d) * smoothstep(0.0, 0.25, cil));
  }
  if (fl > 0.05) {
    let tr = select(seguro(no(b, n - 1u) - no(b, select(0u, n - 2u, n > 1u)), -frente), -frente, n == 1u);
    let rt = gene(b, ${L.raio}u + n - 1u);
    let r2 = p - no(b, n - 1u) - tr * rt * 0.9;
    let u1 = dot(r2, tr);
    let amp = min(0.13 * fl, 0.5) * smoothstep(0.0, fl * 0.5, u1);
    let kk = 9.0 / max(fl, 1.0);
    let g = u1 * kk - fase * 2.0;
    let y = dot(r2, gira(tr)) - amp * sin(g);
    let df = abs(y) / sqrt(1.0 + pow(amp * kk * cos(g), 2.0)) - mix(0.09, 0.03, clamp(u1 / fl, 0.0, 1.0));
    por(&ex, mix(c1, claro, 0.5), 0.95 * smoothstep(px * 0.8, -px * 0.8, max(df, max(-u1, u1 - fl))));
  }
  // cabeça: x para a frente a partir do focinho, y para o lado
  let r0 = gene(b, ${L.raio}u);
  let h = vec2f(dot(p, frente) - r0, dot(p, gira(frente)));
  let hy = abs(h.y);
  let filtro = gene(b, g0 + 5u);
  let tromba = gene(b, g0 + 6u);
  let mand = gene(b, g0 + 7u);
  let bico = gene(b, g0 + 8u);
  let dente = oklch(0.5, 0.08, 0.13);
  if (filtro > 0.05 && h.x > -r0) {
    let an = atan2(hy, h.x + r0);
    let rr = length(vec2f(h.x + r0, hy)) - r0;
    let u1 = abs(fract(an * 7.0 + 0.06 * sin(cam.t * 3.0 + rr * 6.0)) - 0.5) / 7.0 * (r0 + rr);
    por(&ex, claro, 0.85 * smoothstep(1.25, 1.1, an) * smoothstep(0.03 + px, 0.012, u1) * smoothstep(0.5 * filtro, 0.45 * filtro, rr) * step(-0.05, rr));
  }
  if (tromba > 0.05) {
    let y = h.y - 0.05 * sin(cam.t * 1.5 + h.x * 4.0);
    por(&ex, mix(c2, dente, 0.4), smoothstep(px, -px, max(abs(y) - mix(0.13, 0.05, clamp(h.x / 0.6, 0.0, 1.0)) * r0 - 0.02, max(h.x - 0.6 * tromba, -h.x - 0.2))));
  }
  if (mand > 0.05) {
    let R = r0 * (0.35 + 0.3 * mand);
    let v0 = 0.08 * sin(fase * 0.8);
    let w = vec2f(h.x - R * 0.35, hy - R * (0.42 + v0));
    let dg = max(length(w) - R * 0.8, -(length(w - vec2f(-R * 0.1, -R * 0.42)) - R * 0.74));
    por(&ex, dente * 0.75, smoothstep(0.02, 0.2, mand) * smoothstep(px, -px, dg));
    por(&ex, dente * 1.5, 0.5 * smoothstep(px, -px, dg + 0.05 * R));
  }
  if (bico > 0.05) {
    let db = max(hy - r0 * 0.5 * bico * (1.0 - clamp((h.x + 0.2) / (0.3 + 0.55 * bico), 0.0, 1.0)), max(-h.x - 0.3, h.x - 0.1 - 0.55 * bico));
    por(&ex, oklch(0.72, 0.13, 0.2), smoothstep(px, -px, db));
    por(&ex, dente * 0.5, smoothstep(px + 0.015, 0.0, hy) * smoothstep(px, -px, db));
  }
  // sombra curta em volta: separa o bicho do fundo e dos vizinhos
  let sombra = 0.34 * exp(-max(dt, 0.0) * 5.0) * step(-px, dt) * smoothstep(0.45, 0.1, dt);
  let fora = ex.a + sombra * (1.0 - ex.a);
  let corFora = ex.rgb * ex.a / max(fora, 1e-4);
  let total = a + fora * (1.0 - a);
  c = (c * a + corFora * fora * (1.0 - a)) / max(total, 1e-4);
  a = total;

  // ---- por cima: boca e olhos ----
  var topo = vec4f(c, a);
  let boca = gene(b, g0 + 4u);
  if (boca > 0.03 && bico < 0.3) {
    let db = length(vec2f((h.x + r0 * 0.16) / 0.55, h.y)) - r0 * 0.34 * boca;
    por(&topo, escuro * 0.5, 0.85 * smoothstep(px, -px, db));
  }
  let grau = gene(b, g0);
  if (grau > 0.05) {
    let po = gene(b, ${L.olhoPos}u) * f32(n - 1u);
    let i0 = min(u32(po), n - 1u);
    let i1 = min(i0 + 1u, n - 1u);
    let ro = mix(gene(b, ${L.raio}u + i0), gene(b, ${L.raio}u + i1), po - f32(i0));
    let eo = select(frente, seguro(no(b, max(i1, 1u) - 1u) - no(b, i1), frente), n > 1u && po > 0.01);
    let onde = p - mix(no(b, i0), no(b, i1), po - f32(i0));
    let ho = vec2f(dot(onde, eo), dot(onde, gira(eo)));
    let lado = gene(b, g0 + 1u);
    let pares = u32(gene(b, g0 + 3u));
    let sg = select(-1.0, 1.0, ho.y > 0.0);
    for (var k = 0u; k < pares; k++) {
      // dos lados, juntos num olho só no meio, ou, no corpo em roda, à volta toda
      let an = select(mix(0.42 * smoothstep(0.0, 0.25, lado), 1.4, lado) + f32(k) * 0.55, (f32(k) + 0.5) / f32(pares) * 3.1416, gene(b, 101u) > 0.5);
      let R = gene(b, g0 + 2u) * ro * (0.5 + 0.5 * smoothstep(0.0, 2.0, grau)) * smoothstep(0.0, 0.4, grau) * (1.0 - 0.18 * f32(k)) * 1.35;
      let ce = vec2f(cos(an), sin(an)) * (ro - R * 0.8);
      let w = vec2f(ho.x, abs(ho.y)) - ce;
      if (length(w) > R + px * 2.0) { continue; }
      let olha = vec2f(cos(an * 0.6), sin(an * 0.6));
      let ce2 = eo * ce.x + gira(eo) * sg * ce.y;
      por(&topo, olho(w, R, olha, grau, onde - ce2, px, gene(b, g0 + 14u), escuro, gene(b, 100u)), smoothstep(px, -px, length(w) - R));
    }
  }
  if (pontaOlho.z > 0.02) {
    let w = p - pontaOlho.xy;
    por(&topo, olho(w, pontaOlho.z, pontaDir, max(grau, 1.0), w, px, gene(b, g0 + 14u), escuro, gene(b, 100u)), smoothstep(px, -px, length(w) - pontaOlho.z));
  }
  return vec4f(topo.rgb * topo.a, topo.a);
}

// ---- a criatura com poucos pontos na tela: a coluna, da cabeça à cauda, com as cores que o desenho completo tem de longe ----
@group(1) @binding(5) var<storage, read> miudasL: array<u32>;
struct M { @builtin(position) pos: vec4f, @location(0) p: vec2f, @location(1) @interpolate(flat) meio: vec4f, @location(2) @interpolate(flat) cor: vec4f, @location(3) @interpolate(flat) borda: vec4f };
@vertex fn vsMiuda(@builtin(vertex_index) v: u32, @builtin(instance_index) inst: u32) -> M {
  let b = miudasL[inst];
  let f0 = b * ${F}u;
  let n = u32(fen[f0]);
  let o = nos[b * NT].xy;
  let c = dif(nos[b * NT + n / 2u].xy - o);
  let z = dif(nos[b * NT + n - 1u].xy - o);
  var raio = 0.0;
  for (var i = 0u; i < n; i++) { raio += fen[f0 + ${L.raio}u + i]; }
  raio /= f32(n);
  let miudo = 1.0 - smoothstep(1.2, 3.5, raio * cam.esc); // menor que uns pontos da tela: sem borda escura e com tamanho mínimo, para não sumir no mapa inteiro
  raio = max(raio, 1.25 / cam.esc);
  let tin = tintas[b];
  let g0 = f0 + ${L.olho}u;
  var lch = vec3f(fen[g0 + 16u], fen[g0 + 15u], fen[g0 + 13u]);
  var h2 = fen[g0 + 14u];
  var pinta = 0.3 * fen[g0 + 17u] + 0.4 * floor(fen[f0 + ${L.opaco}u]) / 100.0;
  var folha = 0.6 * clamp(fen[f0 + ${L.luz}u], 0.0, 1.0);
  var opaco = fract(fen[f0 + ${L.opaco}u]);
  if (tin.w > 0.5) { lch = tin.xyz; h2 = tin.z; pinta = 0.0; folha = 0.0; opaco = max(opaco, 0.7); }
  opaco *= 1.0 - cam.raioX;
  let c1 = mix(oklch(lch.x, lch.y, lch.z), oklch(0.68, 0.15, 0.37), folha);
  let c2 = mix(oklch(lch.x * 0.72, lch.y * 1.1, h2), oklch(0.5, 0.12, 0.4), folha);
  let claro = oklch(min(lch.x + 0.2, 0.96), lch.y * 0.6, lch.z);
  let folga = length(max(abs(c), abs(z))) + raio + 0.4 + 1.0 / cam.esc;
  let p = (vec2f(f32(v & 1u), f32(v >> 1u)) * 2.0 - 1.0) * folga;
  let tela = (dif(o - cam.centro) + p) * cam.esc / (cam.tela * 0.5);
  var s: M;
  s.pos = vec4f(tela.x, -tela.y, 0.0, 1.0);
  s.p = p;
  s.meio = vec4f(c, z);
  s.cor = mix(vec4f(mix(claro, c1, 0.5), 0.62), vec4f(mix(mix(c1, c2, pinta), claro, 0.17), 1.0), opaco);
  s.cor = mix(s.cor, vec4f(mix(claro, c1, select(0.4, 1.0, tin.w > 0.5)), 1.0), miudo);
  s.borda = vec4f(mix(mix(claro, oklch(lch.x * 0.34, lch.y * 0.6, lch.z), opaco), s.cor.rgb, miudo), raio);
  return s;
}
@fragment fn fsMiuda(e: M) -> @location(0) vec4f {
  let px = 1.0 / cam.esc;
  let raio = e.borda.w;
  let a = e.meio.xy * clamp(dot(e.p, e.meio.xy) / max(dot(e.meio.xy, e.meio.xy), 1e-6), 0.0, 1.0);
  let r = e.meio.zw - e.meio.xy;
  let z = e.meio.xy + r * clamp(dot(e.p - e.meio.xy, r) / max(dot(r, r), 1e-6), 0.0, 1.0);
  let q = select(e.p - z, e.p - a, distance(e.p, a) < distance(e.p, z));
  let dt = length(q) - raio;
  if (dt > 0.45) { discard; }
  let luz = 0.78 - 0.32 * dot(q / max(raio, 0.05), vec2f(0.6, 0.8));
  let f = mix(vec4f(e.cor.rgb * luz, e.cor.a), vec4f(e.borda.rgb, 1.0), 0.7 * smoothstep(-px * 2.0, 0.0, dt));
  let a2 = f.a * smoothstep(px * 0.75, -px * 0.75, dt);
  return vec4f(f.rgb * a2, a2 + 0.3 * smoothstep(0.4, 0.0, dt) * (1.0 - a2));
}

// ---- fundo: água de lâmina de microscópio ----
@vertex fn vsFundo(@builtin(vertex_index) v: u32) -> @builtin(position) vec4f { return vec4f(f32(v & 1u) * 4.0 - 1.0, f32(v >> 1u) * 4.0 - 1.0, 0.0, 1.0); }
@fragment fn fsFundo(@builtin(position) s: vec4f) -> @location(0) vec4f {
  if (cam.molde > 0.5) { return vec4f(0.0, 0.0, 0.0, 1.0); }
  let c = s.xy - cam.tela * 0.5;
  let w = cam.centro + c / cam.esc;
  let nuvem = ruido(w * 0.11) * 0.6 + ruido(w * 0.33 + 9.0) * 0.4;
  var cor = mix(vec3f(0.006, 0.027, 0.038), vec3f(0.012, 0.058, 0.064), smoothstep(0.2, 0.8, nuvem));
  let po = pontos(w * 0.55);
  cor += vec3f(0.03, 0.07, 0.065) * smoothstep(9.0, 26.0, cam.esc) * smoothstep(0.07, 0.02, po) * ruido(w * 0.7 + 3.0);
  cor *= 1.0 - 0.45 * dot(c, c) / dot(cam.tela * 0.5, cam.tela * 0.5);
  return vec4f(cor, 1.0);
}
`;

export interface Camera { x: number; y: number; esc: number } // esc = pixels por unidade do mundo
export interface Cenario { antes(grupo: GPUBindGroup, p: GPUComputePassEncoder): void; desenhar(p: GPURenderPassEncoder): void } // antes: o que a placa prepara; desenhar: o fundo e a comida, no lugar da água lisa
// cor de cada lugar: uma lista pronta, ou quem a calcula na própria placa, a cada quadro
export type Tintas = Float32Array<ArrayBuffer> | ((alvo: GPUBuffer, p: GPUComputePassEncoder) => void);
export interface Pele { desenhar(b: Bichos, cam: Camera, op?: { raioX?: number; molde?: boolean; tintas?: Tintas; cenario?: Cenario }): void; grupo: GPUBindGroupLayout; format: GPUTextureFormat }

// O brilho é calculado em luz linear: a tela recebe o formato srgb, que converte sozinho.
export function criarPele(device: GPUDevice, tela: HTMLCanvasElement | OffscreenCanvas): Pele {
  const ctx = tela.getContext('webgpu') as GPUCanvasContext, base = navigator.gpu.getPreferredCanvasFormat(), format = `${base}-srgb` as GPUTextureFormat;
  ctx.configure({ device, format: base, viewFormats: [format], alphaMode: 'opaque' });
  const A = GPUBufferUsage, S = GPUShaderStage, module = device.createShaderModule({ code: WGSL }), camera = device.createBuffer({ size: 32, usage: A.UNIFORM | A.COPY_DST });
  const grupo = device.createBindGroupLayout({ entries: [0, 1, 2, 3, 4].map((binding) => ({ binding, visibility: S.VERTEX | S.FRAGMENT | S.COMPUTE, buffer: { type: binding < 2 ? 'uniform' : 'read-only-storage' } })) });
  const escreve = device.createBindGroupLayout({ entries: [...[0, 1, 2].map((binding) => ({ binding, visibility: S.COMPUTE, buffer: { type: 'storage' as const } })), { binding: 3, visibility: S.COMPUTE, storageTexture: { format: 'rgba32float', access: 'write-only' } }, { binding: 4, visibility: S.COMPUTE, buffer: { type: 'read-only-storage' } }, { binding: 5, visibility: S.COMPUTE, buffer: { type: 'storage' } }] });
  const le = device.createBindGroupLayout({ entries: [...[0, 1].map((binding) => ({ binding, visibility: S.VERTEX, buffer: { type: 'read-only-storage' as const } })), { binding: 3, visibility: S.FRAGMENT, texture: { sampleType: 'unfilterable-float' } }, ...[4, 5].map((binding) => ({ binding, visibility: S.VERTEX, buffer: { type: 'read-only-storage' as const } }))] });
  const soma: GPUBlendComponent = { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' };
  const faz = (vs: string, fs: string, topology: GPUPrimitiveTopology, grupos: GPUBindGroupLayout[]) => device.createRenderPipeline({ layout: device.createPipelineLayout({ bindGroupLayouts: grupos }), vertex: { module, entryPoint: vs }, primitive: { topology }, fragment: { module, entryPoint: fs, targets: [{ format, blend: { color: soma, alpha: soma } }] } });
  const fundo = faz('vsFundo', 'fsFundo', 'triangle-list', [grupo]), corpo = faz('vs', 'fs', 'triangle-strip', [grupo, le]), miuda = faz('vsMiuda', 'fsMiuda', 'triangle-strip', [grupo, le]);
  const ladrilhar = device.createComputePipeline({ layout: device.createPipelineLayout({ bindGroupLayouts: [grupo, escreve] }), compute: { module, entryPoint: 'ladrilhar' } });
  const usados = new WeakMap<Bichos, { g: GPUBindGroup; e: GPUBindGroup; l: GPUBindGroup; conta: GPUBuffer; tinta: GPUBuffer; tintas?: Tintas }>();
  return {
    grupo, format,
    desenhar(b, cam, { raioX = 0, molde = false, tintas, cenario } = {}) {
      let m = usados.get(b);
      if (!m) {
        const grupoDe = (layout: GPUBindGroupLayout, bufs: GPUBuffer[], ...mais: GPUBindGroupEntry[]) => device.createBindGroup({ layout, entries: [...bufs.map((buffer, binding) => ({ binding, resource: { buffer } })), ...mais] });
        const fichas = Math.min(b.n, FICHAS), fichaT = device.createTexture({ size: [LARG * Math.ceil(fichas / LINHAS), Math.min(fichas, LINHAS)], format: 'rgba32float', usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING }), ficha = { binding: 3, resource: fichaT.createView() };
        const caixas = device.createBuffer({ size: fichas * 32, usage: A.STORAGE }), lista = device.createBuffer({ size: fichas * 64 * 8, usage: A.STORAGE }), poucos = device.createBuffer({ size: b.n * 4, usage: A.STORAGE }), miudas = { binding: 5, resource: { buffer: poucos } }, conta = device.createBuffer({ size: 48, usage: A.STORAGE | A.INDIRECT | A.COPY_DST }), tinta = device.createBuffer({ size: b.n * 16, usage: A.STORAGE | A.COPY_DST });
        m = { g: grupoDe(grupo, [b.buf.u, camera, b.buf.nos, b.buf.fen, b.buf.est]), e: grupoDe(escreve, [caixas, lista, conta], ficha, { binding: 4, resource: { buffer: tinta } }, miudas), l: grupoDe(le, [caixas, lista], ficha, { binding: 4, resource: { buffer: tinta } }, miudas), conta, tinta };
        usados.set(b, m); b.junto.push(fichaT, caixas, lista, poucos, conta, tinta);
      }
      device.queue.writeBuffer(camera, 0, new Float32Array([cam.x, cam.y, tela.width, tela.height, cam.esc, b.passo / 60, raioX, +molde]));
      if (tintas !== m.tintas && typeof tintas !== 'function') device.queue.writeBuffer(m.tinta, 0, tintas ?? new Float32Array(b.n * 4)); // só quando muda: quem pinta faz uma lista nova a cada vez
      m.tintas = tintas;
      device.queue.writeBuffer(m.conta, 0, new Uint32Array([4, 0, 0, 0, 4, 0, 0, 0, 0, 0, 0, 0]));
      const enc = device.createCommandEncoder(), c = enc.beginComputePass();
      if (typeof tintas === 'function') tintas(m.tinta, c);
      c.setPipeline(ladrilhar); c.setBindGroup(0, m.g); c.setBindGroup(1, m.e); c.dispatchWorkgroups(Math.ceil(b.topo / 16)); cenario?.antes(m.g, c); c.end();
      const p = enc.beginRenderPass({ colorAttachments: [{ view: ctx.getCurrentTexture().createView({ format }), loadOp: 'clear', storeOp: 'store' }] });
      p.setBindGroup(0, m.g);
      if (cenario) cenario.desenhar(p); else { p.setPipeline(fundo); p.draw(3); }
      p.setPipeline(corpo); p.setBindGroup(1, m.l); p.drawIndirect(m.conta, 0); p.setPipeline(miuda); p.drawIndirect(m.conta, 16);
      p.end();
      device.queue.submit([enc.finish()]);
    },
  };
}
