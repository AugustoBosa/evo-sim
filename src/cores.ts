// Cor que mostra a espécie, a dieta, a idade ou a energia, no lugar da cor dos genes.
import { F, L } from './corpo';
import { comeMais, dieta, type Eco, REGRAS, TINTA, V } from './eco';
import type { Tintas } from './peleGpu';
export { comeMais, dieta };

export type Modo = 'natural' | 'especie' | 'dieta';
export type Medida = 'idade' | 'energia';
type Cor = [claro: number, cor: number, matiz: number]; // oklch, matiz de 0 a 1
export interface Item { nome: string; cor: Cor; vivas: number }
export const css = ([l, c, h]: Cor) => `oklch(${l} ${c} ${h * 360})`;

// oito cores que continuam diferentes para quem não distingue verde de vermelho (Okabe e Ito, clareadas para o fundo escuro)
const PALETA: Cor[] = [[0.76, 0.16, 0.2], [0.76, 0.12, 0.655], [0.9, 0.17, 0.297], [0.64, 0.13, 0.455], [0.62, 0.19, 0.12], [0.76, 0.13, 0.96], [0.56, 0.17, 0.73], [0.95, 0.02, 0.6]];
const OUTRAS: Cor = [0.5, 0.01, 0.6];
// as mesmas cores da comida no mapa e no painel
const DIETA = TINTA as Cor[], DE_TUDO: Cor = [0.85, 0.02, 0.6], LUZ: Cor = [0.92, 0.17, 0.3];

// Idade e energia mudam a todo instante e só a placa sabe: a cor é calculada lá, a cada quadro. Do escuro ao claro, para valer também sem distinguir cores.
export const ESCALA: Record<Medida, [Cor, Cor]> = { idade: [[0.95, 0.05, 0.62], [0.45, 0.16, 0.74]], energia: [[0.48, 0.17, 0.08], [0.95, 0.15, 0.28]] };
const vetor = (c: Cor) => `vec3f(${c.map((v) => v.toFixed(3)).join(', ')})`;
const PINTOR = REGRAS + /* wgsl */ `
@group(0) @binding(1) var<storage, read> fen: array<f32>;
@group(0) @binding(2) var<storage, read> est: array<Est>;
@group(0) @binding(3) var<storage, read> vida: array<i32>;
@group(0) @binding(4) var<storage, read_write> tinta: array<vec4f>;
fn pinta(b: u32, v: f32, a: vec3f, z: vec3f) { tinta[b] = vec4f(mix(a, z, clamp(v, 0.0, 1.0)), 1.0); }
@compute @workgroup_size(64) fn idade(@builtin(global_invocation_id) g: vec3u) {
  let b = g.x;
  if (b >= u.n || est[b].nos < 0.5) { return; }
  pinta(b, f32(vida[b * ${V}u + 7u]) / vidaToda(fen[b * ${F}u + ${L.adulto}u], est[b].sorte), ${vetor(ESCALA.idade[0])}, ${vetor(ESCALA.idade[1])});
}
@compute @workgroup_size(64) fn energia(@builtin(global_invocation_id) g: vec3u) {
  let b = g.x;
  if (b >= u.n || est[b].nos < 0.5) { return; }
  pinta(b, f32(vida[b * ${V}u]) / max(tetoDe(f32(vida[b * ${V}u + 1u]), fen[b * ${F}u + ${L.gordura}u]), 1.0), ${vetor(ESCALA.energia[0])}, ${vetor(ESCALA.energia[1])});
}
`;
export function criarPintor(device: GPUDevice) {
  const module = device.createShaderModule({ code: PINTOR }), layout = device.createBindGroupLayout({ entries: [0, 1, 2, 3, 4].map((binding) => ({ binding, visibility: GPUShaderStage.COMPUTE, buffer: { type: binding === 0 ? 'uniform' : binding < 4 ? 'read-only-storage' : 'storage' } })) });
  const faz = (entryPoint: Medida) => device.createComputePipeline({ layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }), compute: { module, entryPoint } }), pipes = { idade: faz('idade'), energia: faz('energia') }, grupos = new WeakMap<GPUBuffer, GPUBindGroup>();
  return ({ b, buf }: Eco, medida: Medida): Tintas => (alvo, p) => {
    let g = grupos.get(alvo);
    if (!g) grupos.set(alvo, g = device.createBindGroup({ layout, entries: [b.buf.u, b.buf.fen, b.buf.est, buf.vida, alvo].map((buffer, binding) => ({ binding, resource: { buffer } })) }));
    p.setPipeline(pipes[medida]); p.setBindGroup(0, g); p.dispatchWorkgroups(Math.ceil(b.topo / 64));
  };
}

export function criarCores(nomes: string[], deTudo: string, outras: string) {
  let de: Eco | null = null, donas: number[] = [];
  // Cada espécie fica com a cor enquanto vive; só a perde para outra com o dobro de vivas, senão as cores piscariam.
  function repartir(e: Eco) {
    if (de !== e) { de = e; donas = PALETA.map(() => -1); }
    const E = e.historia.especies, vivas = (id: number) => (id < 0 ? 0 : E[id].vivas);
    donas = donas.map((id) => (vivas(id) ? id : -1));
    for (const q of [...e.historia.vivas].filter((x) => !donas.includes(x.id)).sort((a, b) => b.vivas - a.vivas).slice(0, PALETA.length)) {
      const k = donas.reduce((m, id, i) => (vivas(id) < vivas(donas[m]) ? i : m), 0);
      if (vivas(donas[k]) * 2 <= q.vivas) donas[k] = q.id;
    }
  }
  // tintas: quatro números por lugar (claro, cor, matiz, 1 = usar)
  return (e: Eco, modo: Modo): { tintas?: Float32Array<ArrayBuffer>; legenda: Item[] } => {
    if (modo === 'natural') return { legenda: [] };
    if (modo === 'especie') repartir(e);
    const itens: Item[] = modo === 'especie' ? [...donas.map((id, k) => ({ nome: id < 0 ? '' : e.historia.especies[id].nome, cor: PALETA[k], vivas: 0 })), { nome: outras, cor: OUTRAS, vivas: 0 }]
      : [...nomes, deTudo, 'Luz do sol'].map((nome, k) => ({ nome, cor: [...DIETA, DE_TUDO, LUZ][k], vivas: 0 }));
    const tintas = new Float32Array(e.n * 4);
    for (const s of e.lugares) if (s) {
      const k = modo === 'dieta' ? s.come : donas.indexOf(e.historia.especie[s.id]), i = itens.at(k)!, // -1 = a última: outras
      o = s.slot * 4;
      i.vivas++; tintas[o] = i.cor[0]; tintas[o + 1] = i.cor[1]; tintas[o + 2] = i.cor[2]; tintas[o + 3] = 1;
    }
    const [ultima, ...resto] = [itens.at(-1)!, ...itens.slice(0, -1).filter((i) => i.vivas).sort((a, b) => b.vivas - a.vivas)];
    return { tintas, legenda: ultima.vivas ? [...resto, ultima] : resto };
  };
}
