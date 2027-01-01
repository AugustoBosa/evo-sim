// Memória para mundos grandes: no Chrome, nada aqui copia tudo para crescer; em nenhum navegador se percorre tudo para achar um lugar.
import { DO_MEMBRO, ESCALARES, type Genes, MODELOS, type Membro } from './corpo';

// Lista de números que cresce. O Chrome e o Edge reservam o endereço e só ocupam o que se usa: lá ela cresce sem copiar.
// O Firefox ocupa a reserva inteira na hora (dez listas de 4 GB derrubaram um PC): fora do Chrome, a reserva é o dobro do uso, e passar dela copia.
const RESERVA = 'userAgentData' in navigator ? 2 ** 32 : 0; // só existe no Chrome e parentes
export function area(itens: number, reserva = RESERVA): ArrayBuffer {
  for (let r = Math.max(reserva, itens * 2); ; r /= 2) try { return new (ArrayBuffer as unknown as new (n: number, o: { maxByteLength: number }) => ArrayBuffer)(itens, { maxByteLength: r }); } catch (e) { if (r <= itens * 2) throw e; }
}
// Devolve a lista maior. Se ela for outra, quem olhava a antiga tem de passar a olhar a nova.
export function esticar(a: ArrayBuffer, bytes: number): ArrayBuffer {
  const v = a as unknown as { maxByteLength: number; resize(n: number): void };
  if (bytes <= v.maxByteLength) { v.resize(bytes); return a; }
  const maior = area(bytes); new Uint8Array(maior).set(new Uint8Array(a)); return maior;
}

// números de 0 a n-1, tirados sempre do menor para o maior
export function criarMonte(n: number, vale: (k: number) => boolean = () => true) {
  const v = new Int32Array(n); let t = 0;
  for (let k = 0; k < n; k++) if (vale(k)) v[t++] = k;
  return {
    get tamanho() { return t; },
    por(x: number) { let k = t++; for (let m; k && v[(m = (k - 1) >> 1)] > x; k = m) v[k] = v[m]; v[k] = x; },
    tirar() { const r = v[0], x = v[--t]; for (let k = 0, f; ; k = f) { f = 2 * k + 1; if (f + 1 < t && v[f + 1] < v[f]) f++; if (f >= t || v[f] >= x) { v[k] = x; break; } v[k] = v[f]; } return r; },
  };
}

// Reparte uma área em pedaços de tamanhos variados. Pedaço largado serve a quem pedir outro do mesmo tamanho, arredondado em `grao`.
export function criarPedacos(fim: number, grao: number) {
  const livres = new Map<number, number[]>(), cabe = (t: number) => Math.ceil(t / grao) * grao;
  return {
    get fim() { return fim; },
    pegar(t: number) { const c = cabe(t); if (!c) return 0; const l = livres.get(c); if (l?.length) return l.pop()!; fim += c; return fim - c; },
    largar(em: number, t: number) { const c = cabe(t); if (!c) return; const l = livres.get(c); if (l) l.push(em); else livres.set(c, [em]); },
  };
}

// ---- genomas ----
// Um genoma: quantos membros, quantas ligações, os números soltos, o perfil, os membros e as ligações.
const FIXO = 2 + ESCALARES.length + 6, M = DO_MEMBRO.length, LIDOS = 256;
const tamanho = (g: Genes) => FIXO + g.membros.length * M + g.cerebro.length * 3;
const tamanhoEm = (d: Float32Array, o: number) => FIXO + d[o] * M + d[o + 1] * 3;
export function escreverGenoma(g: Genes, d: Float32Array, o: number) {
  d[o++] = g.membros.length; d[o++] = g.cerebro.length;
  for (const c of ESCALARES) d[o++] = g[c];
  for (let k = 0; k < 6; k++) d[o++] = g.perfil[k];
  for (const e of g.membros) for (const c of DO_MEMBRO) d[o++] = e[c];
  for (const [de, para, peso] of g.cerebro) { d[o++] = de; d[o++] = para; d[o++] = peso; }
  return o;
}
const lido = (v: number) => Math.round(v * 1e6) / 1e6; // tira o resto do arredondamento: 1,2 volta 1,2, e gravar de novo dá o mesmo número
const MOLDE = MODELOS[0][1], MEMBRO = Object.fromEntries(DO_MEMBRO.map((c) => [c, 0])) as unknown as Membro;
export function lerGenoma(d: Float32Array, o: number): Genes {
  const m = d[o++], c = d[o++], g: Genes = { ...MOLDE, feitio: 3 };
  for (const q of ESCALARES) g[q] = lido(d[o++]);
  g.perfil = [0, 0, 0, 0, 0, 0]; for (let k = 0; k < 6; k++) g.perfil[k] = lido(d[o++]);
  g.membros = []; for (let k = 0; k < m; k++) { const e = { ...MEMBRO }; for (const q of DO_MEMBRO) e[q] = lido(d[o++]); g.membros.push(e); }
  g.cerebro = []; for (let k = 0; k < c; k++, o += 3) g.cerebro.push([d[o], d[o + 1], lido(d[o + 2])]);
  return g;
}
const rascunho = { d: new Float32Array(4096) };
// o genoma como ele fica depois de guardado
export function arredondar(g: Genes) { if (tamanho(g) > rascunho.d.length) rascunho.d = new Float32Array(tamanho(g) * 2); escreverGenoma(g, rascunho.d, 0); return lerGenoma(rascunho.d, 0); }
export const juntarGenomas = (l: Genes[]) => { const d = new Float32Array(l.reduce((s, g) => s + tamanho(g), 0)); let o = 0; for (const g of l) o = escreverGenoma(g, d, o); return d; };
export function separarGenomas(d: Float32Array) { const r: Genes[] = []; for (let o = 0; o < d.length; o += tamanhoEm(d, o)) r.push(lerGenoma(d, o)); return r; }

// Como um Map de número para genoma, com cada genoma em menos de 1 KB. `get` devolve o mesmo objeto enquanto ele estiver em uso recente.
export class Genomas {
  private onde = new Map<number, number>();
  private mem = area(1 << 20); private d = new Float32Array(this.mem);
  private pedacos = criarPedacos(0, 8);
  private lidos = new Map<number, Genes>();
  private presos: [number, number][] | null = null; // largados durante uma cópia: só voltam a servir depois dela
  get size() { return this.onde.size; }
  has(id: number) { return this.onde.has(id); }
  set(id: number, g: Genes) { this.por(id, tamanho(g), (o) => { escreverGenoma(g, this.d, o); }); }
  private por(id: number, t: number, escreve: (o: number) => void) {
    const o = this.pedacos.pegar(t);
    if (this.pedacos.fim * 4 > this.mem.byteLength) { const m = esticar(this.mem, Math.ceil(this.pedacos.fim * 4 / 2 ** 24 + 1) * 2 ** 24); if (m !== this.mem) this.d = new Float32Array(this.mem = m); }
    escreve(o); this.onde.set(id, o);
  }
  delete(id: number) {
    const o = this.onde.get(id);
    if (o === undefined) return;
    this.onde.delete(id); this.lidos.delete(id);
    const t = tamanhoEm(this.d, o);
    if (this.presos) this.presos.push([o, t]); else this.pedacos.largar(o, t);
  }
  ler(id: number) { return lerGenoma(this.d, this.onde.get(id)!); }
  get(id: number) {
    let g = this.lidos.get(id);
    if (!g && this.onde.has(id)) { this.lidos.set(id, g = this.ler(id)); if (this.lidos.size > LIDOS) this.lidos.delete(this.lidos.keys().next().value!); }
    return g;
  }
  *values() { for (const id of this.onde.keys()) yield this.ler(id); }
  // Cópia de todos como estão agora, feita aos poucos enquanto o mundo segue. `folga` deixa o resto do programa andar.
  async copiar(folga: () => Promise<unknown>): Promise<[ids: Int32Array, d: Float32Array[]]> {
    const ids = Int32Array.from(this.onde.keys()), onde = Int32Array.from(this.onde.values()), r: Float32Array[] = [];
    this.presos = [];
    try {
      for (let k = 0; k < ids.length;) {
        const parte = new Float32Array(1 << 17); let q = 0;
        for (; k < ids.length; k++) { const o = onde[k], t = tamanhoEm(this.d, o); if (q + t > parte.length) { if (q) break; r.push(this.d.slice(o, o + t)); continue; } for (let i = 0; i < t; i++) parte[q + i] = this.d[o + i]; q += t; }
        r.push(parte.subarray(0, q));
        await folga();
      }
    } finally { for (const [o, t] of this.presos) this.pedacos.largar(o, t); this.presos = null; }
    return [ids, r];
  }
  colar(ids: Int32Array, d: Float32Array) { let o = 0; for (const id of ids) { const t = tamanhoEm(d, o), de = o; this.por(id, t, (p) => { this.d.set(d.subarray(de, de + t), p); }); o += t; } }
  get bytes() { return this.mem.byteLength; }
}
