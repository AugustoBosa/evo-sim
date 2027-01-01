// O cenário da v2: regiões no fundo e cada pedaço de comida desenhado onde a boca o encontra, com o tamanho da energia que tem.
import { LADO, ROCHA } from './corpoGpu';
import { type Eco, FAIXA, REGRAS } from './eco';
import { CAM, type Cenario, type Pele, TINTA } from './peleGpu';

const WGSL = REGRAS + CAM + TINTA + /* wgsl */ `
@group(1) @binding(0) var<storage, read> com: array<Com>;
@group(1) @binding(1) var<storage, read> ener: array<i32>;
@group(1) @binding(2) var regiao: texture_2d<f32>;
@group(1) @binding(3) var am: sampler;
@group(1) @binding(4) var<storage, read> cheiro: array<vec4f>;
@group(1) @binding(5) var<uniform> camada: vec4f; // x = mostrar feromônio, y = luz do sol
@group(1) @binding(6) var pedra: texture_2d<f32>;
${ROCHA.replace('amP', 'am')}
fn cheiroDe(c: vec2i) -> vec3f { let G = i32(u.G); let q = (c + G) % G; return cheiro[q.y * G + q.x].xyz; }

@vertex fn vsChao(@builtin(vertex_index) v: u32) -> @builtin(position) vec4f { return vec4f(f32(v & 1u) * 4.0 - 1.0, f32(v >> 1u) * 4.0 - 1.0, 0.0, 1.0); }
@fragment fn fsChao(@builtin(position) s: vec4f) -> @location(0) vec4f {
  let c = s.xy - cam.tela * 0.5;
  let w = cam.centro + c / cam.esc;
  let treme = vec2f(ruido(w * 0.35), ruido(w * 0.35 + 40.0)) * 2.4 - 1.2; // borda irregular entre regiões
  let r = textureSampleLevel(regiao, am, (w + treme) / u.W, 0.0);
  let nuvem = ruido(w * 0.11) * 0.6 + ruido(w * 0.33 + 9.0) * 0.4;
  let perto = smoothstep(9.0, 26.0, cam.esc);
  var cor = r.x * mix(vec3f(0.004, 0.022, 0.050), vec3f(0.008, 0.045, 0.085), nuvem)
    + r.y * mix(vec3f(0.030, 0.088, 0.088), vec3f(0.060, 0.130, 0.112), nuvem)
    + r.z * mix(vec3f(0.010, 0.050, 0.026), vec3f(0.022, 0.082, 0.036), nuvem)
    + r.w * mix(vec3f(0.007, 0.006, 0.014), vec3f(0.018, 0.012, 0.028), nuvem);
  // raso: areia ondulada e grãos; fundo escuro: pedras
  let onda = sin(w.x * 1.1 + w.y * 2.3 + ruido(w * 0.5) * 7.0);
  cor += r.y * vec3f(0.022, 0.024, 0.015) * onda * (0.3 + 0.7 * perto);
  cor += (r.y + r.z * 0.5) * perto * vec3f(0.05, 0.06, 0.04) * smoothstep(0.10, 0.04, pontos(w * 1.3));
  cor += r.x * perto * vec3f(0.02, 0.05, 0.06) * smoothstep(0.07, 0.02, pontos(w * 0.55));
  cor += r.w * vec3f(0.016, 0.012, 0.022) * smoothstep(0.30, 0.22, pontos(w * 0.4));
  cor *= 0.35 + 0.65 * camada.y;
  // pedra: borda clara de um lado, sombra do outro, e uma sombra curta no chão
  let sd = rocha(w) + (ruido(w * 1.7) - 0.5) * 0.35;
  if (sd < 1.2) {
    let z = u.W / f32(textureDimensions(pedra).x);
    let nn = seguro(vec2f(rocha(w + vec2f(z, 0.0)) - rocha(w - vec2f(z, 0.0)), rocha(w + vec2f(0.0, z)) - rocha(w - vec2f(0.0, z))), vec2f(0.0));
    cor *= 1.0 - 0.6 * smoothstep(1.2, 0.0, sd);
    let grao = ruido(w * 1.1) * 0.5 + ruido(w * 3.7) * 0.3 + ruido(w * 9.0) * 0.2;
    let vulto = smoothstep(-1.6, 0.0, sd) * dot(nn, vec2f(-0.6, -0.8));
    let tom = mix(vec3f(0.075, 0.080, 0.088), vec3f(0.190, 0.185, 0.175), grao) * (1.0 + 0.75 * vulto) * (0.5 + 0.5 * camada.y);
    cor = mix(cor, tom, smoothstep(0.6 / cam.esc, -0.6 / cam.esc, sd));
  }
  if (camada.x > 0.5) {
    let q = (w - u.W * floor(w / u.W)) / ${LADO} - 0.5;
    let i = vec2i(floor(q));
    let f = smoothstep(vec2f(0.0), vec2f(1.0), fract(q));
    let ch = 1.0 - exp(-3.0 * mix(mix(cheiroDe(i), cheiroDe(i + vec2i(1, 0)), f.x), mix(cheiroDe(i + vec2i(0, 1)), cheiroDe(i + vec2i(1, 1)), f.x), f.y));
    cor = cor * 0.5 + ch.x * vec3f(0.75, 0.10, 0.45) + ch.y * vec3f(0.30, 0.15, 0.95) + ch.z * vec3f(0.05, 0.60, 0.75);
  }
  // o mundo dá a volta: fora de uma cópia dele, só penumbra
  let fora = max(abs(c.x), abs(c.y)) / cam.esc - u.W * 0.5;
  cor *= 1.0 - 0.85 * smoothstep(-1.0 / cam.esc, 1.0 / cam.esc, fora);
  cor *= 1.0 - 0.35 * dot(c, c) / dot(cam.tela * 0.5, cam.tela * 0.5);
  return vec4f(cor, 1.0);
}

// ---- que pedaços de comida aparecem na tela, na ordem de sempre: quem cobre quem não pode mudar de um quadro para o outro ----
@group(1) @binding(7) var<storage, read_write> lista: array<u32>; // os visíveis; no fim, quantos há em cada bloco de 1.024
@group(1) @binding(8) var<storage, read_write> pedido: array<u32, 4>;
@group(1) @binding(9) var<storage, read> visivel: array<u32>;
fn aparece(i: u32) -> bool {
  if (i >= u.n * ${FAIXA[5]}u) { return false; }
  let c = com[i];
  if (c.tipo < 0.5) { return false; }
  let e = ener[i];
  return e > 0 && all(abs(dif(c.p - cam.centro)) < cam.tela * 0.5 / cam.esc + raioCom(u32(c.tipo), e) * 1.35 + 3.3 / cam.esc);
}
var<workgroup> bloco: atomic<u32>;
var<workgroup> parcial: array<u32, 256>;
@compute @workgroup_size(256) fn contarVisiveis(@builtin(workgroup_id) w: vec3u, @builtin(local_invocation_index) t: u32) {
  var s = 0u;
  for (var k = 0u; k < 4u; k++) { s += u32(aparece(w.x * 1024u + t * 4u + k)); }
  atomicAdd(&bloco, s);
  workgroupBarrier();
  if (t == 0u) { lista[u.n * ${FAIXA[5]}u + w.x] = atomicLoad(&bloco); }
}
@compute @workgroup_size(1) fn somarVisiveis() {
  let B = (u.n * ${FAIXA[5]}u + 1023u) / 1024u;
  var s = 0u;
  for (var k = 0u; k < B; k++) { let v = lista[u.n * ${FAIXA[5]}u + k]; lista[u.n * ${FAIXA[5]}u + k] = s; s += v; }
  pedido = array<u32, 4>(4u, s, 0u, 0u);
}
@compute @workgroup_size(256) fn listarVisiveis(@builtin(workgroup_id) w: vec3u, @builtin(local_invocation_index) t: u32) {
  var tem: array<bool, 4>;
  var s = 0u;
  for (var k = 0u; k < 4u; k++) { tem[k] = aparece(w.x * 1024u + t * 4u + k); s += u32(tem[k]); }
  parcial[t] = s;
  workgroupBarrier();
  if (t == 0u) {
    var soma = lista[u.n * ${FAIXA[5]}u + w.x];
    for (var k = 0u; k < 256u; k++) { let v = parcial[k]; parcial[k] = soma; soma += v; }
  }
  workgroupBarrier();
  var o = parcial[t];
  for (var k = 0u; k < 4u; k++) { if (tem[k]) { lista[o] = w.x * 1024u + t * 4u + k; o++; } }
}

struct V { @builtin(position) pos: vec4f, @location(0) p: vec2f, @location(1) @interpolate(flat) i: u32, @location(2) @interpolate(flat) q: vec3f }; // q: raio, tipo, idade
@vertex fn vsCom(@builtin(vertex_index) v: u32, @builtin(instance_index) inst: u32) -> V {
  var s: V;
  let i = visivel[inst];
  let c = com[i];
  let e = ener[i];
  let r = max(raioCom(u32(c.tipo), e), 1.3 / cam.esc);
  let folga = select(r * 1.35 + 1.5 / cam.esc, r + 0.5 / cam.esc, r * cam.esc < 3.5); // de longe é só um círculo: nada além da borda dele
  let p = (vec2f(f32(v & 1u), f32(v >> 1u)) * 2.0 - 1.0) * folga;
  let t = (dif(c.p - cam.centro) + p) * cam.esc / (cam.tela * 0.5);
  s.pos = vec4f(t.x, -t.y, 0.0, 1.0);
  s.p = p;
  s.i = i;
  s.q = vec3f(r, c.tipo, c.idade);
  return s;
}
fn cobre(d: f32, px: f32) -> f32 { return clamp(0.5 - d / px, 0.0, 1.0); }
@fragment fn fsCom(s: V) -> @location(0) vec4f {
  let R = s.q.x;
  let tipo = u32(s.q.y);
  let px = 1.0 / cam.esc;
  let semente = vec2f(f32(s.i % 977u), f32(s.i / 977u));
  let az = acaso(semente);
  let longe = R * cam.esc < 3.5; // poucos pontos na tela: só a cor
  let l = length(s.p);
  if (longe) {
    let cor = array<vec3f, 6>(vec3f(0.0), vec3f(0.20, 0.55, 0.09), vec3f(0.04, 0.27, 0.09), vec3f(0.85, 0.30, 0.03), vec3f(0.62, 0.05, 0.05), vec3f(0.13, 0.07, 0.05))[tipo];
    let a = cobre(l - R, px);
    return vec4f(cor * a * mix(0.25, 1.0, smoothstep(0.4, 2.5, cam.esc)), a); // no mapa inteiro de um mundo grande, a comida é fundo para as criaturas
  }
  let g = az.x * TAU;
  let p = vec2f(cos(g) * s.p.x + sin(g) * s.p.y, cos(g) * s.p.y - sin(g) * s.p.x);
  var cor = vec3f(0.0);
  var a = 0.0;
  if (tipo == 1u) {
    // colônia de bolinhas verdes, com miolo claro
    for (var k = 0u; k < 6u; k++) {
      let z = acaso(semente + f32(k) * 7.3);
      let ang = f32(k) * 2.4;
      let c = vec2f(cos(ang), sin(ang)) * R * select(0.62, 0.0, k == 0u) * (0.8 + 0.3 * z.x);
      let r = R * (0.36 + 0.12 * z.y);
      let d = distance(p, c);
      let m = cobre(d - r, px);
      let tom = mix(vec3f(0.30, 0.68, 0.12), vec3f(0.06, 0.26, 0.05), smoothstep(0.1, 1.0, d / r));
      cor = mix(cor, tom, m);
      a = max(a, m);
    }
  } else if (tipo == 2u) {
    // planta vista de cima: folhas em roda, com nervura
    let nf = 5.0 + floor(az.y * 3.0);
    for (var volta = 0; volta < 2; volta++) {
      let R2 = R * select(1.15, 0.68, volta == 1);
      let v = f32(volta) * 0.5;
      let ang = atan2(p.y, p.x) / TAU * nf + v;
      let k = round(ang);
      let th = (k - v) / nf * TAU + 0.06 * sin(cam.t * 0.9 + k * 2.0 + g);
      let dir = vec2f(cos(th), sin(th));
      let q = vec2f(dot(p, dir), dot(p, gira(dir)));
      let t = clamp(q.x / R2, 0.0, 1.0);
      let larg = R2 * 0.42 * sqrt(max(sin(t * 3.1416), 0.0)) * (1.0 - 0.35 * t);
      let d = max(abs(q.y) - larg, q.x - R2);
      let m = cobre(d, px);
      let nerv = smoothstep(px + R * 0.03, 0.0, abs(q.y)) + 0.5 * smoothstep(0.25, 0.0, abs(fract((q.x - abs(q.y) * 0.8) / R2 * 6.0) - 0.5)) * step(abs(q.y), larg * 0.85);
      var tom = mix(vec3f(0.015, 0.13, 0.05), vec3f(0.06, 0.34, 0.09), t) * (1.0 + 0.45 * f32(volta));
      tom = mix(tom, vec3f(0.16, 0.46, 0.17), 0.45 * min(nerv, 1.0));
      tom *= 0.6 + 0.4 * smoothstep(0.0, -R * 0.09, d);
      cor = mix(cor * (1.0 - 0.5 * cobre(d - R * 0.1, R * 0.15)), tom, m);
      a = max(a, m);
    }
    let m = cobre(l - R * 0.13, px);
    cor = mix(cor, vec3f(0.18, 0.40, 0.12), m);
    a = max(a, m);
  } else if (tipo == 3u) {
    // fruto: casca dura em gomos, com brilho
    let d = l - R;
    let z = sqrt(max(1.0 - l * l / (R * R), 0.0));
    a = cobre(d, px);
    let gomo = abs(fract(atan2(p.y, p.x) / TAU * 6.0) - 0.5);
    cor = mix(vec3f(0.42, 0.07, 0.01), vec3f(0.95, 0.38, 0.04), z);
    cor *= 1.0 - 0.45 * smoothstep(0.42, 0.5, gomo) * smoothstep(0.15, 0.4, l / R);
    cor = mix(cor, vec3f(0.10, 0.16, 0.03), cobre(l - R * 0.16, px));
    cor += 0.5 * smoothstep(0.22, 0.0, length(s.p / R - vec2f(-0.35, -0.4)));
  } else {
    // carne: pedaço vermelho com gordura; carniça: escura, manchada, com uma névoa em volta
    let podre = select(0.0, 1.0, tipo == 5u);
    let ang = atan2(p.y, p.x);
    let borda = R * (0.88 + 0.13 * sin(ang * 3.0 + az.y * 6.0) + 0.07 * sin(ang * 5.0 + az.x * 9.0));
    let d = l - borda;
    a = cobre(d, px);
    let fibra = ruido(vec2f(p.x * 2.0, p.y * 7.0) / R + semente);
    let manchas = smoothstep(0.24, 0.14, pontos(p / R * 2.3 + semente));
    let carne = mix(mix(vec3f(0.45, 0.02, 0.03), vec3f(0.80, 0.12, 0.10), fibra), vec3f(0.90, 0.60, 0.48), smoothstep(0.66, 0.80, fibra));
    let ruim = mix(mix(vec3f(0.050, 0.028, 0.022), vec3f(0.150, 0.085, 0.045), fibra), vec3f(0.22, 0.25, 0.07), 0.8 * manchas);
    cor = mix(carne, ruim, podre);
    cor *= 0.55 + 0.45 * smoothstep(0.0, -R * 0.3, d);
    let nevoa = podre * 0.22 * smoothstep(R * 0.42, 0.0, d) * (1.0 - a);
    return vec4f(cor * a + vec3f(0.12, 0.15, 0.03) * nevoa, a + nevoa);
  }
  return vec4f(cor * a, a);
}
`;

export function criarCena(device: GPUDevice, pele: Pele) {
  const S = GPUShaderStage, module = device.createShaderModule({ code: WGSL });
  const meu = device.createBindGroupLayout({ entries: [...[0, 1].map((binding) => ({ binding, visibility: S.VERTEX, buffer: { type: 'read-only-storage' as const } })), { binding: 2, visibility: S.FRAGMENT, texture: {} }, { binding: 3, visibility: S.FRAGMENT, sampler: {} }, { binding: 4, visibility: S.FRAGMENT, buffer: { type: 'read-only-storage' } }, { binding: 5, visibility: S.FRAGMENT, buffer: { type: 'uniform' } }, { binding: 6, visibility: S.FRAGMENT, texture: {} }, { binding: 9, visibility: S.VERTEX, buffer: { type: 'read-only-storage' } }] });
  const prepara = device.createBindGroupLayout({ entries: [0, 1, 7, 8].map((binding) => ({ binding, visibility: S.COMPUTE, buffer: { type: binding < 2 ? 'read-only-storage' : 'storage' } })) });
  const etapas = ['contarVisiveis', 'somarVisiveis', 'listarVisiveis'].map((entryPoint) => device.createComputePipeline({ layout: device.createPipelineLayout({ bindGroupLayouts: [pele.grupo, prepara] }), compute: { module, entryPoint } }));
  const layout = device.createPipelineLayout({ bindGroupLayouts: [pele.grupo, meu] }), soma: GPUBlendComponent = { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' };
  const faz = (vs: string, fs: string, topology: GPUPrimitiveTopology) => device.createRenderPipeline({ layout, vertex: { module, entryPoint: vs }, primitive: { topology }, fragment: { module, entryPoint: fs, targets: [{ format: pele.format, blend: { color: soma, alpha: soma } }] } });
  const chao = faz('vsChao', 'fsChao', 'triangle-list'), comida = faz('vsCom', 'fsCom', 'triangle-strip'), usados = new WeakMap<Eco, { le: GPUBindGroup; prepara: GPUBindGroup; pedido: GPUBuffer }>();
  const camada = device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  return (eco: Eco, feromonio = false): Cenario => {
    device.queue.writeBuffer(camada, 0, new Float32Array([+feromonio, eco.b.sol, 0, 0]));
    const NC = eco.n * FAIXA[5], blocos = Math.ceil(NC / 1024), A = GPUBufferUsage, liga = (l: [number, GPUBuffer][]): GPUBindGroupEntry[] => l.map(([binding, buffer]) => ({ binding, resource: { buffer } }));
    let g = usados.get(eco);
    if (!g) {
      const lista = device.createBuffer({ size: (NC + blocos) * 4, usage: A.STORAGE }), pedido = device.createBuffer({ size: 16, usage: A.STORAGE | A.INDIRECT }), comum: [number, GPUBuffer][] = [[0, eco.buf.com], [1, eco.buf.ener]];
      eco.b.junto.push(lista, pedido);
      usados.set(eco, g = { pedido, prepara: device.createBindGroup({ layout: prepara, entries: liga([...comum, [7, lista], [8, pedido]]) }), le: device.createBindGroup({ layout: meu, entries: [...liga([...comum, [4, eco.buf.cheiro], [5, camada], [9, lista]]), { binding: 2, resource: eco.textura.createView() }, { binding: 3, resource: eco.am }, { binding: 6, resource: eco.b.pedra.createView() }] }) });
    }
    const { le, prepara: p1, pedido } = g;
    return {
      antes(grupo, p) { p.setBindGroup(0, grupo); p.setBindGroup(1, p1); etapas.forEach((e, k) => { p.setPipeline(e); p.dispatchWorkgroups(k === 1 ? 1 : blocos); }); },
      desenhar(p) { p.setBindGroup(1, le); p.setPipeline(chao); p.draw(3); p.setPipeline(comida); p.drawIndirect(pedido, 0); },
    };
  };
}
