// A história de uma linhagem: um corpo só, que se transforma da primeira ancestral até a criatura escolhida.
import { F, type Genes, gravarCorpo, L, misturar, ORGAOS } from './corpo';
import { type Bichos, criarBichos, LADO } from './corpoGpu';
import { type Eco, orgaosDe } from './eco';
import { t } from './idioma';
import { criarPele, type Pele } from './peleGpu';
import { el, minutos, num } from './ui';

const DURA = 12000, POR_GERACAO = 1500; // ms: a história toda, ou por geração quando são poucas

export function criarReplay(placa: { device: GPUDevice; placa: string }) {
  const tela = el<HTMLCanvasElement>('canvas', { width: 560, height: 560 }), titulo = el('h1', {}), onde = el('p', { className: 'onde' }), mudou = el('p', { className: 'mudou' }), toque = el('button', { className: 'forte' });
  const barra = el<HTMLInputElement>('input', { type: 'range', min: '0', step: 'any' }), dlg = el<HTMLDialogElement>('dialog', { className: 'arvores historia' }, el('header', {}, titulo, el('button', { onclick: () => dlg.close() }, 'Fechar')), el('div', {}, tela, onde, mudou, el('div', { className: 'par' }, toque, barra)));
  dlg.setAttribute('aria-label', t('História da linhagem')); barra.setAttribute('aria-label', t('Lugar na história'));
  let eco: Eco, pele: Pele | null = null, b: Bichos | null = null, linha: number[] = [], marcas: { k: number; txt: string }[] = [], pos = 0, feito = -1, toca = false, antes = 0, vez = 0, lendo = false, cam = { x: 50, y: 50, esc: 60 };
  let par: { k: number; a: Genes; z: Genes } | null = null;
  const fim = () => linha.length - 1, genes = (k: number) => eco.historia.genomas.ler(linha[k]);
  const tocar = (v: boolean) => { if (v && pos >= fim()) pos = 0; toca = v && fim() > 0; toque.textContent = t(toca ? 'Parar' : 'Tocar'); };
  toque.onclick = () => tocar(!toca);
  barra.oninput = () => { tocar(false); pos = +barra.value; };

  // o que mudou de cada ancestral para a seguinte. Linhagem longa é lida aos poucos, sem parar a tela
  async function procurar(minha: number) {
    const h = eco.historia; let tinha = orgaosDe(genes(0));
    for (let k = 1; k <= fim(); k++) {
      if (k % 100 === 0) { await new Promise((r) => setTimeout(r)); if (minha !== vez) return; }
      const tem = orgaosDe(genes(k)), e = h.especie[linha[k]], txt = ORGAOS.flatMap(([q], i) => { const a = (tinha >> i) & 1, z = (tem >> i) & 1; return a === z ? [] : [`${z ? '+' : '−'} ${t(q)}`]; });
      if (e !== h.especie[linha[k - 1]]) txt.push(t('nova espécie: {0}', h.especies[e].nome));
      if (txt.length) { marcas.push({ k, txt: txt.join(', ') }); feito = -1; }
      tinha = tem;
    }
  }
  async function seguir(de: Bichos) {
    lendo = true;
    try { const { nos } = await de.ler(), m = Math.floor(de.corpos[0] / 2) * 4; if (de === b) { cam.x += (nos[m] - cam.x) * 0.2; cam.y += (nos[m + 1] - cam.y) * 0.2; } } catch { /* a janela fechou no meio da leitura */ }
    lendo = false;
  }
  function quadro(agora: number) {
    if (!b || !pele) return;
    const dt = Math.min(100, agora - antes); antes = agora;
    if (toca) { pos = Math.min(fim(), pos + (dt / Math.min(DURA, fim() * POR_GERACAO)) * fim()); if (pos >= fim()) tocar(false); }
    if (pos !== feito) {
      const k = Math.min(Math.floor(pos), Math.max(0, fim() - 1)), id = linha[Math.round(pos)], h = eco.historia, ultima = marcas.filter((m) => m.k <= Math.round(pos)).at(-1);
      if (par?.k !== k) par = { k, a: genes(k), z: genes(Math.min(k + 1, fim())) };
      gravarCorpo(b.corpos, 0, misturar(par.a, par.z, pos - k)); b.mudou(0);
      if (!toca || document.activeElement !== barra) barra.value = String(pos);
      onde.textContent = t('Geração {0}, {1}. Nasceu aos {2}.', num(h.geracao[id]), h.especies[h.especie[id]].nome, minutos(h.nasceu[id] / 60));
      mudou.textContent = ultima ? t('Geração {0}: {1}', num(h.geracao[linha[ultima.k]]), ultima.txt) : t(fim() ? 'Ainda igual à primeira.' : 'É uma das primeiras: não tem ancestral.');
      feito = pos;
    }
    b.passar(Math.max(1, Math.round(dt * 0.06)));
    if (!lendo) void seguir(b);
    cam.esc += (tela.width / (2.8 * Math.max(1, b.corpos[L.alcance])) - cam.esc) * 0.08;
    pele.desenhar(b, cam);
    requestAnimationFrame(quadro);
  }
  dlg.onclose = () => { vez++; if (linha.length) eco.historia.soltar(linha.at(-1)!); linha = []; b?.fechar(); b = null; par = null; };
  return {
    dlg, get pos() { return pos; }, get linha() { return linha; }, get marcas() { return marcas; },
    abrir(e: Eco, id: number) {
      eco = e;
      if (!e.historia.segurar(id)) return; // segura a criatura e, com ela, toda a linha direta
      linha = []; for (let k = id; k; k = e.historia.mae[k]) linha.unshift(k);
      marcas = []; pos = 0; feito = -1; par = null; cam = { x: 50, y: 50, esc: 60 };
      titulo.textContent = t('A história da criatura {0}', id);
      barra.max = String(fim()); toque.parentElement!.hidden = !fim();
      pele ??= criarPele(placa.device, tela);
      const d = new Float32Array(F); gravarCorpo(d, 0, genes(0)); b = criarBichos(placa, d, 32 * LADO, [[50, 50]]);
      dlg.showModal();
      tocar(!matchMedia('(prefers-reduced-motion: reduce)').matches);
      void procurar(++vez);
      requestAnimationFrame((agora) => { antes = agora; quadro(agora); });
    },
  };
}
