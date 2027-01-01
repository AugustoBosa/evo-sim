// Retrato parado de qualquer genoma, desenhado pela mesma física e pela mesma pele do mundo. Um de cada vez, em fila.
import { F, type Genes, gravarCorpo, L } from './corpo';
import { criarBichos, LADO } from './corpoGpu';
import { criarPele } from './peleGpu';

export function criarRetratista(placa: { device: GPUDevice; placa: string }, lado = 160) {
  const tela = document.createElement('canvas'), prontos = new WeakMap<Genes, HTMLCanvasElement>();
  tela.width = tela.height = lado;
  const pele = criarPele(placa.device, tela);
  let fila: Promise<unknown> = Promise.resolve();
  async function fazer(g: Genes, fora: HTMLCanvasElement) {
    if (!fora.isConnected) { prontos.delete(g); return; } // a janela fechou antes da vez dele
    const d = new Float32Array(F);
    gravarCorpo(d, 0, g);
    const b = criarBichos(placa, d, 32 * LADO, [[50, 50]]);
    b.passar(50);
    const { nos } = await b.ler(), k = Math.floor(d[0] / 2) * 4;
    pele.desenhar(b, { x: nos[k], y: nos[k + 1], esc: lado / (2.8 * Math.max(1, d[L.alcance])) });
    fora.getContext('2d')!.drawImage(tela, 0, 0);
    fora.dataset.pronto = '1';
    b.fechar();
  }
  return (g: Genes) => {
    let c = prontos.get(g);
    if (!c) {
      c = document.createElement('canvas'); c.width = c.height = lado; c.className = 'retrato';
      prontos.set(g, c);
      const fora = c;
      fila = fila.then(() => new Promise((r) => setTimeout(r))).then(() => fazer(g, fora)).catch(() => prontos.delete(g));
      return c;
    }
    if (!c.isConnected) return c;
    const copia = document.createElement('canvas'); copia.width = copia.height = lado; copia.className = 'retrato';
    const de = c; fila = fila.then(() => copia.getContext('2d')!.drawImage(de, 0, 0));
    return copia;
  };
}
