// Quem nasceu de quem. Todo indivíduo fica registrado em números; o genoma só de quem está vivo, de quem tem descendente vivo e do modelo de cada espécie.
import { completar, ESCALARES, FAIXAS, FAIXAS_MEMBRO, type Genes, massa, ORGAOS } from './corpo';
import { area, esticar, Genomas, juntarGenomas, separarGenomas } from './memoria';
import { nome } from './ui';

export interface Especie { id: number; mae: number; nome: string; ref: Genes; nasceu: number; fim: number; vivas: number; total: number; pico: number; hist: [passo: number, vivas: number][]; surgiu: string[]; perdeu: string[] }
const LIMIAR = 1.1; // distância entre genomas que separa espécies

// Distância entre dois genomas: cada gene conta pela sua faixa; cor conta pouco; órgão que um tem e o outro não conta mais.
const COR = new Set<string>(['matiz', 'matiz2', 'cor', 'claro', 'mancha', 'listra']);
// `basta`: passou disso, não importa quanto; devolve infinito sem terminar a conta
export function distancia(a: Genes, b: Genes, basta = Infinity) {
  let s = 0;
  const fim = basta * basta;
  for (const c of ESCALARES) {
    const [x, y] = FAIXAS[c];
    let d = Math.abs(a[c] - b[c]) / (y - x);
    if (c === 'matiz' || c === 'matiz2') d = Math.min(d, 1 - d);
    s += d * d * (COR.has(c) ? 0.25 : 1);
    if (s >= fim) return Infinity;
  }
  for (let m = 0; m < Math.max(a.membros.length, b.membros.length); m++) {
    const x = a.membros[m], y = b.membros[m];
    if (!x || !y) { s += Math.min(1, (x ?? y).tam / 2) * 0.6; continue; }
    for (const c of ['tam', 'pos', 'ang', 'larg', 'rig', 'pe', 'nad', 'pinca', 'galho'] as const) s += ((x[c] - y[c]) / (FAIXAS_MEMBRO[c][1] - FAIXAS_MEMBRO[c][0])) ** 2 * 0.3;
  }
  for (const [, tem] of ORGAOS) if (tem(a) !== tem(b)) s += 0.25;
  if (s >= fim) return Infinity;
  return Math.sqrt(s + Math.log2(massa(a) / massa(b)) ** 2 * 0.5);
}

const PICO_MINIMO = 3; // vivas ao mesmo tempo para uma espécie entrar na árvore
const VIVA = 0, NAO_NASCEU = 255;
export class Historia {
  n = 1; // próximo número livre; 0 = sem mãe
  limiar = LIMIAR;
  especies: Especie[] = [];
  vivas = new Set<Especie>(); // as que têm alguém vivo
  private filhasDe = new Map<number, Especie[]>(); private raizes: Especie[] = [];
  genomas = new Genomas();
  private cap = 4096; private areas = Array.from({ length: 9 }, () => area(this.cap * 4));
  private lista(k: number) { return new Int32Array(this.areas[k]); } // acompanha a área quando ela cresce
  mae = this.lista(0); nasceu = this.lista(1); morreu = this.lista(2); motivo = new Uint8Array(this.areas[3]); geracao = this.lista(4); especie = this.lista(5);
  private filha = this.lista(6); private irma = this.lista(7); private segura = this.lista(8); // filha mais nova, irmã anterior, motivos para guardar o genoma

  private crescer(ate: number) { this.cap = Math.max(ate, Math.min(this.cap * 2, this.cap + 2 ** 18)); const novas = this.areas.map((a, k) => esticar(a, this.cap * (k === 3 ? 1 : 4))); if (novas.some((a, k) => a !== this.areas[k])) { this.areas = novas; this.olhar(); } }
  private olhar() {
    this.mae = this.lista(0); this.nasceu = this.lista(1); this.morreu = this.lista(2); this.motivo = new Uint8Array(this.areas[3]); this.geracao = this.lista(4); this.especie = this.lista(5);
    this.filha = this.lista(6); this.irma = this.lista(7); this.segura = this.lista(8);
  }
  nascer(g: Genes, mae: number, passo: number, chamada?: string) {
    if (this.n >= this.cap) this.crescer(this.n + 1);
    const id = this.n++, e = this.classificar(g, mae, passo, chamada);
    this.mae[id] = mae; this.nasceu[id] = passo; this.especie[id] = e.id; this.segura[id] = 1;
    this.genomas.set(id, g);
    if (mae) { this.geracao[id] = this.geracao[mae] + 1; this.irma[id] = this.filha[mae]; this.filha[mae] = id; this.segura[mae]++; }
    if (!e.vivas++) this.vivas.add(e);
    e.total++; e.pico = Math.max(e.pico, e.vivas); e.fim = -1;
    return id;
  }
  private classificar(g: Genes, mae: number, passo: number, chamada = nome()) {
    const da = mae ? this.especies[this.especie[mae]] : this.raizes.find((e) => distancia(g, e.ref, this.limiar) < this.limiar);
    if (da && distancia(g, da.ref, this.limiar) < this.limiar) return da;
    const irma = da && this.filhasDe.get(da.id)?.find((e) => e.vivas > 0 && distancia(g, e.ref, this.limiar) < this.limiar);
    if (irma) return irma;
    const e: Especie = { id: this.especies.length, mae: da?.id ?? -1, nome: chamada, ref: g, nasceu: passo, fim: -1, vivas: 0, total: 0, pico: 0, hist: [], surgiu: ORGAOS.filter(([, t]) => t(g) && !(da && t(da.ref))).map(([q]) => q), perdeu: ORGAOS.filter(([, t]) => da && t(da.ref) && !t(g)).map(([q]) => q) };
    this.especies.push(e); this.ligar(e);
    return e;
  }
  private ligar(e: Especie) { if (e.mae < 0) this.raizes.push(e); else { const l = this.filhasDe.get(e.mae); if (l) l.push(e); else this.filhasDe.set(e.mae, [e]); } }
  morrer(id: number, passo: number, motivo: number) {
    this.morreu[id] = passo; this.motivo[id] = motivo;
    const e = this.especies[this.especie[id]];
    if (--e.vivas === 0) {
      e.fim = passo; this.vivas.delete(e);
      if (e.hist.length && e.hist.at(-1)![1] > 0) this.acabaram.push(e);
      const l = this.filhasDe.get(e.mae); // extinta não recebe mais ninguém: sai da procura
      if (l) { const k = l.indexOf(e); if (k >= 0) l.splice(k, 1); if (!l.length) this.filhasDe.delete(e.mae); }
      if (e.pico < PICO_MINIMO && e.mae >= 0) { e.ref = this.especies[e.mae].ref; e.hist = []; } // nunca aparece na árvore: solta o genoma e a série dela
    }
    this.soltar(id);
  }
  // a mãe não tinha energia: não chegou a nascer
  desfazer(id: number, passo: number) { this.morrer(id, passo, NAO_NASCEU); this.especies[this.especie[id]].total--; }
  viva(id: number) { return id > 0 && this.motivo[id] === VIVA; }
  segurar(id: number) { if (this.genomas.has(id)) { this.segura[id]++; return true; } return false; }
  soltar(id: number) { while (id && --this.segura[id] === 0) { this.genomas.delete(id); id = this.mae[id]; } }
  filhas(id: number) { const r: number[] = []; for (let k = this.filha[id]; k; k = this.irma[k]) if (this.motivo[k] !== NAO_NASCEU) r.push(k); return r.reverse(); }
  // população de cada espécie ao longo do tempo; série longa demais perde metade dos pontos
  private acabaram: Especie[] = []; // extintas desde a última amostra: falta marcar o fim na série
  amostrar(passo: number) {
    for (const e of [...this.vivas, ...this.acabaram]) if (e.vivas || e.hist.length) { e.hist.push([passo, e.vivas]); if (e.hist.length > 240) e.hist = e.hist.filter((_, k) => k % 2 === 0 || k === e.hist.length - 1); }
    this.acabaram = [];
  }
  // Espécies que valem mostrar: as que tiveram pelo menos `pico` vivas ao mesmo tempo. A mãe de cada uma passa a ser a ancestral mostrada mais próxima.
  arvore(maximo: number) {
    const ordem = this.especies.filter((e) => e.pico >= PICO_MINIMO || e.mae < 0).sort((a, b) => b.pico - a.pico), mostra = new Set(ordem.slice(0, maximo).map((e) => e.id));
    const maeDe = (e: Especie) => { let m = e.mae; while (m >= 0 && !mostra.has(m)) m = this.especies[m].mae; return m; };
    // o que surgiu desde a ancestral mostrada
    const lista = [...mostra].map((id) => { const e = this.especies[id], m = maeDe(e), r = m >= 0 ? this.especies[m].ref : null; return { e, mae: m, surgiu: ORGAOS.filter(([, t]) => t(e.ref) && !(r && t(r))).map(([q]) => q), perdeu: ORGAOS.filter(([, t]) => r && t(r) && !t(e.ref)).map(([q]) => q) }; });
    // filhas mais novas ficam logo abaixo da mãe: assim nenhuma linha cruza outra espécie
    const saida: ((typeof lista)[number] & { fundo: number })[] = [], poe = (m: number, fundo: number) => { for (const x of lista.filter((q) => q.mae === m).sort((a, b) => b.e.nasceu - a.e.nasceu)) { saida.push({ ...x, fundo }); poe(x.e.id, fundo + 1); } };
    poe(-1, 0);
    return saida;
  }
  // Só o que não dá para refazer; o resto (filhas, gerações, quem segura cada genoma) `abrir` refaz. O que muda é copiado antes de qualquer espera.
  async retrato(folga: () => Promise<unknown>) {
    // `hist` só cresce no fim, ou é trocado por outro: basta lembrar até onde ia
    const n = this.n, numero = new Map<Genes, number>(), ate: number[] = [], copia = this.especies.map((e) => { let k = numero.get(e.ref); if (k === undefined) numero.set(e.ref, k = numero.size); ate.push(e.hist.length); return { ...e, ref: k }; });
    const morreu = this.morreu.slice(0, n), motivo = this.motivo.slice(0, n), genomas = this.genomas.copiar(folga), fixas: Int32Array[] = [];
    for (const v of [this.mae, this.nasceu, this.especie]) { fixas.push(v.slice(0, n)); await folga(); }
    // as espécies em texto, aos poucos: um mundo grande tem dezenas de milhares
    const texto: Uint8Array[] = [], cod = new TextEncoder(), modelos = [...numero.keys()], refs: Float32Array[] = [];
    for (let k = 0; k < copia.length; k += 500) { texto.push(cod.encode((k ? ',' : '[') + JSON.stringify(copia.slice(k, k + 500).map((e, q) => ({ ...e, hist: e.hist.slice(0, ate[k + q]) }))).slice(1, -1))); await folga(); }
    texto.push(cod.encode(copia.length ? ']' : '[]'));
    for (let k = 0; k < modelos.length; k += 500) { refs.push(juntarGenomas(modelos.slice(k, k + 500))); await folga(); }
    const [ids, d] = await genomas;
    return { cab: { n }, partes: [[fixas[0]], [fixas[1]], [morreu], [fixas[2]], [motivo], [ids], d, refs, texto] as ArrayBufferView[][] };
  }
  static abrir(cab: { n: number; especies?: (Omit<Especie, 'ref'> & { ref: number | Genes })[]; genomas?: [number, Genes][] }, partes: ArrayBuffer[]) {
    const h = new Historia(), i32 = (k: number) => new Int32Array(partes[k]), mae = i32(0);
    h.crescer(cab.n + 1);
    h.n = cab.n;
    const especies = cab.especies ?? JSON.parse(new TextDecoder().decode(partes[8])) as NonNullable<typeof cab.especies>;
    if (cab.genomas) { for (const [id, g] of cab.genomas) h.genomas.set(id, completar(g)); for (const e of especies) completar(e.ref as Genes); } // compat: genomas em texto
    else { h.genomas.colar(i32(5), new Float32Array(partes[6])); const modelos = separarGenomas(new Float32Array(partes[7])); for (const e of especies) e.ref = modelos[e.ref as number]; }
    h.especies = especies as Especie[];
    for (const e of h.especies) { if (e.vivas) h.vivas.add(e); if (e.vivas || e.mae < 0) h.ligar(e); if (!e.vivas && e.hist.length && e.hist.at(-1)![1] > 0) h.acabaram.push(e); }
    h.mae.set(mae); h.nasceu.set(i32(1)); h.morreu.set(i32(2)); h.especie.set(i32(3)); h.motivo.set(cab.genomas ? i32(4) : new Uint8Array(partes[4]));
    for (let id = 1; id < h.n; id++) { const m = mae[id]; if (m) { h.geracao[id] = h.geracao[m] + 1; h.irma[id] = h.filha[m]; h.filha[m] = id; } }
    // da mais nova para a mais velha: segura quem está viva e quem tem descendente viva
    for (let id = h.n - 1; id > 0; id--) { if (h.motivo[id] === VIVA) h.segura[id]++; if (h.segura[id]) h.segura[mae[id]]++; else h.genomas.delete(id); }
    return h;
  }
  get bytes() { return this.cap * (8 * 4 + 1); }
}
