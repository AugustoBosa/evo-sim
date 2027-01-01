// Guarda o mundo no navegador (Cache Storage). Nome próprio: os mundos da primeira versão usam `evo_sim` e continuam lá. Duas vagas: a do mundo atual e a do que veio antes dele.
export type Vaga = 'atual' | 'anterior';
export interface Guardado { arq: Blob; n: number; passo: number; pop: number; semCopia?: number } // semCopia: quantas vezes foi guardado desde a última cópia em arquivo

const chave = (v: Vaga) => `/${v}.evo`;
const cofre = () => caches.open('evo_sim_v2');

export async function lerVaga(v: Vaga): Promise<Guardado | null> {
  const r = await (await cofre()).match(chave(v));
  return r ? { arq: await r.blob(), ...JSON.parse(r.headers.get('x-evo')!) } : null;
}
export async function gravarVaga(v: Vaga, { arq, ...resto }: Guardado) {
  await (await cofre()).put(chave(v), new Response(arq, { headers: { 'x-evo': JSON.stringify(resto) } }));
}

// Pede ao navegador para não apagar o que está guardado quando faltar espaço. Devolve se ele aceitou.
export const fixar = async () => { try { return (await navigator.storage.persisted()) || (await navigator.storage.persist()); } catch { return false; } };

// Fora da linha principal: um mundo grande leva segundos para comprimir
export const comprimir = (b: Blob) => new Promise<Blob>((certo, errado) => {
  const url = URL.createObjectURL(new Blob(["onmessage = async (e) => { try { postMessage(await new Response(e.data.stream().pipeThrough(new CompressionStream('gzip'))).blob()); } catch (erro) { postMessage(String(erro)); } };"])), w = new Worker(url), fim = () => { w.terminate(); URL.revokeObjectURL(url); };
  w.onmessage = ({ data }) => { fim(); if (data instanceof Blob) certo(data); else errado(new Error(data)); };
  w.onerror = (e) => { fim(); errado(new Error(e.message)); };
  w.postMessage(b);
});
export const abrirArquivo = (b: Blob) => new Response(b.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();

// Só uma aba por vez guarda o mundo. Chama `ganhou` quando for a vez desta; devolve como largar a vez.
export function pedirVez(ganhou: () => void): () => void {
  let largar = () => {};
  const ate = new Promise<void>((r) => { largar = r; });
  navigator.locks?.request('evo_sim_v2', () => { ganhou(); return ate; }).catch(() => {});
  return largar;
}
