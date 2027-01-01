// Testes e medições num Chrome sem janela. Tudo aqui é independente: dá para rodar vários ao mesmo tempo.
//   node testar.mjs                      confere corpos e mundo (o que o GitHub roda antes de publicar)
//   node testar.mjs corpos [sem-desenho] confere os corpos (forma, física e locomoção)
//   node testar.mjs mundo [parte]        confere o mundo: energia, fome, bocas, sobrevivência, sentidos, ataque, registro, guardar, mexer (partes 0 a 8)
//   node testar.mjs tela [mundo|mexer]   usa a página com mouse e teclado de verdade: ficha, árvores, guardar, oficina, inglês; e as ferramentas de mexer no mundo, a coleção e salvar em arquivo
//   node testar.mjs corpos fotos pasta [zoom] [raioX]   um retrato de cada modelo
//   node testar.mjs corpos medir [n...] [integrada]     ms por quadro só dos corpos
//   node testar.mjs mundo olhos [dietas] [genes]   energia que cada grau de olho rende, por dieta; entre parênteses, já sem o custo
//   node testar.mjs mundo caca [presas] [genes]   quanto rende cada passo entre a célula comum e o caçador
//   node testar.mjs mundo medir [n...] [integrada] [complexas]   ms por quadro do mundo inteiro
//   node testar.mjs mundo escala n... [arquivo.json] [integrada] [sem-desenho]   tempo de cada etapa na placa e na CPU, em mundos enormes; o arquivo é o de `evoluir`
//   node testar.mjs mundo enorme n [arquivo.json]   energia, guardar e abrir num mundo de n lugares
//   node testar.mjs tela aguentar n seg [arquivo.json] [cheio] [narrar] [integrada]   o jogo inteiro num mundo enorme, com painel, ficha e gravação: quadros por segundo, pausas e memória
//   node testar.mjs mundo rodar [n] [seg]   conta a história de um mundo
//   node testar.mjs mundo evoluir [n] [seg] [mutação] [arquivo]   deixa evoluir, conta que órgãos surgiram e guarda os genomas das vivas no arquivo
//   node testar.mjs mundo falta arquivo [min] [Órgão,Órgão]   tira um órgão de metade das sobreviventes e vê quem fica
//   node testar.mjs mundo disputa min '{"nome":{"mand":0.4,"liga":[["Sempre","Atacar",1]]}}'   célula comum contra variantes
//   node testar.mjs foto saida.png [página] [seg] [js]   imagem da página; TELA=390x844 para celular
import { spawn } from 'node:child_process';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'vite';

const [modo = 'conferir', ...args] = process.argv.slice(2);
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const EXTRAS = process.env.CHROME_FLAGS?.split(' ') ?? []; // ex.: WebGPU por software, numa máquina sem placa
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

const perfil = await mkdtemp(join(tmpdir(), 'evo-aquario-'));
// cache próprio: não disputa o do `npm run dev` que estiver aberto
const vite = await createServer({
  root: import.meta.dirname, cacheDir: join(perfil, 'vite'), logLevel: 'error', server: { port: 0, host: '127.0.0.1', hmr: false, watch: null },
  plugins: [{ name: 'vazio', configureServer(s) { s.middlewares.use('/vazio', (_, r) => r.setHeader('content-type', 'text/html').end('<!doctype html><canvas width=1280 height=800></canvas>')); } }],
});
await vite.listen();
const base = process.env.SITE ?? `http://127.0.0.1:${vite.httpServer.address().port}`; // SITE=http://… usa outro servidor, como o do `npm run preview`
// o Edge entra sozinho com a conta do Windows, até em perfil novo, e traz as extensões dela: desligado
const chrome = spawn(CHROME, ['--headless=new', '--no-first-run', '--disable-extensions', '--disable-sync', '--disable-features=msImplicitSignin', '--remote-debugging-port=0', `--user-data-dir=${perfil}`,
  process.argv.includes('integrada') ? '--force_low_power_gpu' : '--force_high_performance_gpu', '--window-size=1440,900', ...EXTRAS, ...(['escala', 'aguentar'].some((a) => process.argv.includes(a)) ? ['--enable-webgpu-developer-features', '--enable-precise-memory-info'] : []), 'about:blank'], { stdio: 'ignore' });

// ---- dentro da página ----
async function conferirCorpos(comDesenho) {
  const [C, { abrirPlaca, criarBichos, tamanhoMundo, LADO }, { criarPele }] = await Promise.all(['corpo', 'corpoGpu', 'peleGpu'].map((m) => import(`/src/${m}.ts`)));
  const { F, L, NOS, NT, JUNTAS, PARES, MODELOS, misturar, mutar, sortear, gravarCorpo } = C;
  const saida = [], ok = (nome, v, info) => saida.push({ ok: !!v, nome, info }), placa = await abrirPlaca();
  const montar = (lista, W, casas) => { const d = new Float32Array(lista.length * F); lista.forEach((g, k) => gravarCorpo(d, k, g)); return criarBichos(placa, d, W, casas); };
  const nomes = MODELOS.map(([n]) => n), so = MODELOS.map(([, g]) => g), meias = so.flatMap((a, i) => so.slice(i + 1).map((b) => misturar(a, b, 0.5)));
  // confere juntas e ossos: devolve o pior esticamento da coluna e dos membros, em fração do comprimento certo
  const olhar = async (b) => {
    const { nos } = await b.ler(), dif = (v) => v - b.W * Math.round(v / b.W), c = b.corpos;
    let col = 0, mem = 0, ruim = 0, segs = 0, longos = 0, vel = 0;
    const p = (k, i) => nos.subarray((k * NT + i) * 4, (k * NT + i) * 4 + 4), dist = (x, y) => Math.hypot(dif(x[0] - y[0]), dif(x[1] - y[1]));
    for (let k = 0; k < b.n; k++) {
      const n = c[k * F], esp = c[k * F + L.esp];
      for (let i = 0; i < NT; i++) if (!p(k, i).every(Number.isFinite)) ruim++;
      for (let i = 1; i < n; i++) { const e = Math.abs(dist(p(k, i), p(k, i - 1)) - esp) / Math.max(esp, 0.3); col = Math.max(col, e); segs++; if (e > 0.35) longos++; vel = Math.max(vel, Math.hypot(p(k, i)[2], p(k, i)[3])); }
      for (let m = 0; m < PARES; m++) for (let l = 0; l < 2; l++) { const tam = c[k * F + L.membro + m * 10]; if (tam >= 0.1) for (let j = 1; j < JUNTAS; j++) mem = Math.max(mem, dist(p(k, NOS + (m * 2 + l) * JUNTAS + j), p(k, NOS + (m * 2 + l) * JUNTAS + j - 1)) / (tam / JUNTAS) - 1); }
    }
    return { longos: longos / Math.max(1, segs), col: +col.toFixed(3), mem: +mem.toFixed(3), vel: +vel.toFixed(1), ruim };
  };
  // 1. nada explode: modelos, meias transformações e sorteados, juntos e se empurrando
  {
    const filhas = []; for (let g = so[0], k = 0; k < 4000; k++) { g = mutar(k % 1000 ? g : so[0]); if (k % 10 === 9) filhas.push(g); }
    const lista = [...so, ...meias, ...filhas, ...Array.from({ length: 545 }, () => sortear())], b = montar(lista, tamanhoMundo(lista.length));
    const r = [];
    for (let k = 0; k < 5; k++) { b.passar(2000); r.push(await olhar(b)); }
    const pior = (c) => Math.max(...r.map((x) => x[c]));
    // um segmento apertado num encontro pode esticar por um instante; o que não pode é acontecer com mais de 1 em mil
    ok('mil corpos variados por 10 mil passos: nada explode nem estica', !pior('ruim') && pior('longos') < 0.001 && pior('col') < 1 && pior('mem') < 0.35 && pior('vel') < 30, { esticados: pior('longos'), coluna: pior('col'), membros: pior('mem'), velocidade: pior('vel') });
    ok('sem erro de GPU', !b.erros.length, b.erros[0]);
    ok('mutações acumuladas ficam dentro dos limites', filhas.every((g) => Object.entries(C.FAIXAS).every(([c, [x, y]]) => g[c] >= x && g[c] <= y) && g.membros.length <= PARES && g.membros.every((e) => Object.entries(C.FAIXAS_MEMBRO).every(([c, [x, y]]) => e[c] >= x && e[c] <= y))));
    b.fechar();
  }
  // 2. cada modelo e cada meio-termo anda sozinho, em linha reta, sem vizinhos
  {
    const lista = [...so, ...meias], lado = Math.ceil(Math.sqrt(lista.length)), P = 40 * LADO, casas = lista.map((_, k) => [((k % lado) + 0.5) * P, (Math.floor(k / lado) + 0.5) * P]), b = montar(lista, P * lado, casas);
    b.modo = 2; b.passar(120);
    const a = (await b.ler()).nos.slice(); b.passar(600);
    const z = (await b.ler()).nos, dif = (v) => v - b.W * Math.round(v / b.W), v = lista.map((_, k) => Math.hypot(dif(z[k * NT * 4] - a[k * NT * 4]), dif(z[k * NT * 4 + 1] - a[k * NT * 4 + 1])) / 10);
    ok('os dez modelos avançam', v.slice(0, 10).every((x) => x > 0.35), Object.fromEntries(nomes.map((n, k) => [n, +v[k].toFixed(2)])));
    const lentos = v.slice(10).filter((x) => x < 0.2).length;
    ok('meia transformação entre dois corpos ainda anda', lentos === 0, { lentos, de: meias.length, menor: +Math.min(...v.slice(10)).toFixed(2) });
    b.fechar();
  }
  // 3. solto e sem água, os músculos da coluna não empurram o corpo do nada
  {
    const lista = so.filter((g) => g.comp > 2), P = 20 * LADO, b = montar(lista, P * lista.length, lista.map((_, k) => [(k + 0.5) * P, P]));
    b.modo = 3; b.passar(300);
    const { nos } = await b.ler(), centro = lista.map((g, k) => { let x = 0, y = 0, m = 0; for (let i = 0; i < b.corpos[k * F]; i++) { const r = b.corpos[k * F + L.raio + i], w = r * r; x += w * nos[(k * NT + i) * 4 + 2]; y += w * nos[(k * NT + i) * 4 + 3]; m += w; } return Math.hypot(x, y) / m; });
    ok('forças internas somam zero', Math.max(...centro) < 0.02, { maiorVelocidade: +Math.max(...centro).toExponential(1) });
    b.fechar();
  }
  // 4. a pele de cada corpo é uma mancha só: desenha a silhueta e conta os pedaços. O Chrome sem placa do GitHub calcula, mas não desenha
  if (comDesenho) {
    // casas largas: o braço mais comprido não entra na foto da vizinha
    const CASA = 300, total = 4000, por = 100, tela = new OffscreenCanvas(CASA * 10, CASA * 10), pele = criarPele(placa.device, tela), P = 15 * LADO, W = P * 10;
    let partidos = 0, vazios = 0; const culpados = []; // os corpos que falharem saem inteiros no recado, para poder repetir
    for (let lote = 0; lote < total / por; lote++) {
      const quais = Array.from({ length: por }, () => sortear()), b = montar(quais, W, Array.from({ length: por }, (_, k) => [((k % 10) + 0.5) * P, (Math.floor(k / 10) + 0.5) * P]));
      b.passar(30);
      // recentra cada corpo na sua casa, para um não encostar no outro na foto
      const { nos } = await b.ler(), novo = nos.slice();
      const dif = (v) => v - W * Math.round(v / W);
      for (let k = 0; k < por; k++) { const m = (k * NT + Math.floor(b.corpos[k * F] / 2)) * 4, dx = dif(((k % 10) + 0.5) * P - nos[m]), dy = dif((Math.floor(k / 10) + 0.5) * P - nos[m + 1]); for (let i = 0; i < NT; i++) { novo[(k * NT + i) * 4] += dx; novo[(k * NT + i) * 4 + 1] += dy; } }
      placa.device.queue.writeBuffer(b.buf.nos, 0, novo);
      pele.desenhar(b, { x: W / 2, y: W / 2, esc: CASA * 10 / W }, { molde: true });
      const img = await createImageBitmap(tela), c2 = new OffscreenCanvas(CASA * 10, CASA * 10).getContext('2d', { willReadFrequently: true });
      c2.drawImage(img, 0, 0);
      const px = c2.getImageData(0, 0, CASA * 10, CASA * 10).data, visto = new Uint8Array(CASA * CASA);
      for (let k = 0; k < por; k++) {
        const x0 = (k % 10) * CASA, y0 = Math.floor(k / 10) * CASA, cheio = (x, y) => px[((y0 + y) * CASA * 10 + x0 + x) * 4] > 100;
        visto.fill(0);
        let pedacos = 0; const areas = []; // tamanho de cada pedaço e se encosta na borda da casa
        for (let i = 0; i < CASA * CASA; i++) {
          if (visto[i] || !cheio(i % CASA, (i / CASA) | 0)) continue;
          let tam = 0, borda = false; const pilha = [i]; visto[i] = 1;
          while (pilha.length) { const q = pilha.pop(), x = q % CASA, y = (q / CASA) | 0; tam++; borda ||= !x || !y || x === CASA - 1 || y === CASA - 1; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy, Q = Y * CASA + X; if (X >= 0 && Y >= 0 && X < CASA && Y < CASA && !visto[Q] && cheio(X, Y)) { visto[Q] = 1; pilha.push(Q); } } }
          if (tam > 3) { pedacos++; areas.push([tam, i % CASA, (i / CASA) | 0, borda]); } // até 3 pixels: ponta de espinho ou de antena fina demais para esta foto
        }
        if (!pedacos) vazios++; else if (pedacos > 1) { partidos++; culpados.push({ pedacos, areas, g: quais[k] }); }
      }
      b.fechar();
    }
    ok(`${total} corpos sorteados: pele inteira, sem pedaço solto`, !partidos && !vazios, { partidos, vazios, culpados });
  }
  return saida;
}
// ---- mundo da v2: roda e conta a história ----
async function rodarMundo(n, seg) {
  const [E, { abrirPlaca }, { F, L }] = await Promise.all(['eco', 'corpoGpu', 'corpo'].map((m) => import(`/src/${m}.ts`)));
  const eco = await E.criarEco(await abrirPlaca(), n), linhas = [], ini = eco.total(await eco.ler());
  for (let p = 0; p <= seg * 60; p += 30) {
    await eco.ciclo(); const l = await eco.ler();
    if (p % (Math.max(30, Math.ceil(seg / 12) * 60 * (seg < 12 ? 0.5 : 1))) === 0) {
      const c = eco.comida(l), vivos = eco.lugares.filter((s) => s && s.nasceu < l.passo), v = (q) => vivos.reduce((s, i) => s + l.vida[i.slot * E.V + q], 0) / vivos.length;
      linhas.push({ seg: p / 60, pop: vivos.length, nasc: eco.nascimentos, fome: eco.mortes.fome, velhice: eco.mortes.velhice, reserva: Math.round(v(0)), corpo: Math.round(v(1)), idade: Math.round(v(7) / 60), estomago: Math.round(v(2) + v(3) + v(4) + v(5) + v(6)), ganho: Math.round(v(9)), mordendo: Math.round(vivos.reduce((s, i) => s + l.est[i.slot * 8 + 3], 0) / vivos.length * 100), ger: Math.max(0, ...vivos.map((i) => i.geracao)), ms: Math.round(performance.now()), ...Object.fromEntries(E.COMIDAS.map((q, k) => [q, `${c.pedacos[k]}/${Math.round(c.energia[k] / 1000)}k`])), sobra: eco.total(l) + l.calor - l.luz });
    }
    eco.passar(30);
  }
  const erro = eco.b.erros[0], adulto = [];
  eco.fechar();
  return { linhas, erro, ini, adulto: [...adulto], F };
}
async function conferirMundo(parte) {
  const [E, { abrirPlaca }, C] = await Promise.all(['eco', 'corpoGpu', 'corpo'].map((m) => import(`/src/${m}.ts`)));
  const placa = await abrirPlaca(), saida = [], ok = (nome, v, info) => saida.push({ ok: !!v, nome, info }), cel = C.MODELOS[0][1], { V, FAIXA } = E;
  const rodar = async (eco, seg, cada) => { let l; for (let p = 0; p < seg * 2; p++) { eco.passar(30); await eco.ciclo(); if (cada || p >= seg * 2 - 1) { l = await eco.ler(); await cada?.(l); } } return l; };
  if (parte === 0) {
    // energia, contagem e sinais, conferidos a cada meio segundo, com muito nascimento e morte
    const eco = await E.criarEco(placa, 1000);
    let sobra = 0, negativo = 0, conta = 0;
    const l = await rodar(eco, 400, (l) => {
      sobra = Math.max(sobra, Math.abs(eco.total(l) + l.calor - l.luz));
      for (const e of l.ener) if (e < 0) negativo++;
      for (let k = 0; k < eco.n; k++) for (let q = 0; q < 7; q++) if (l.vida[k * V + q] < 0) negativo++;
      if (eco.pop !== eco.nascimentos - Object.values(eco.mortes).reduce((a, b) => a + b)) conta++;
    });
    ok('energia fecha com sobra 0', sobra === 0, { sobra, nascimentos: eco.nascimentos, mortes: eco.mortes });
    ok('nenhuma energia negativa', !negativo, { negativo });
    ok('vivas = nascidas - mortas', !conta && eco.mortes.fome > 50, { vivas: eco.pop });
    const folhas = [0, 0], algas = [0, 0];
    for (let i = 0; i < eco.n * FAIXA[2]; i++) if (l.ener[i] > 0) { const w = eco.em(l.com[i * 4], l.com[i * 4 + 1]), f = i >= eco.n * FAIXA[1] ? folhas : algas; f[1]++; if (f === folhas ? w[2] > 0.4 : w[3] < 0.6) f[0]++; }
    ok('folha vive na folhagem e alga fora do escuro', folhas[0] / folhas[1] > 0.7 && algas[0] / algas[1] > 0.8, { folhas: +(folhas[0] / folhas[1]).toFixed(2), algas: +(algas[0] / algas[1]).toFixed(2) });
    ok('sem erro de GPU', !eco.b.erros.length, eco.b.erros[0]);
    eco.fechar();
  } else if (parte === 1) {
    // sem comida, todas morrem de fome; com comida, a filhote vira adulta
    const eco = await E.criarEco(placa, 300);
    placa.device.queue.writeBuffer(eco.buf.ener, 0, new Int32Array(300 * FAIXA[5]));
    placa.device.queue.writeBuffer(eco.buf.com, 0, new Float32Array(300 * FAIXA[5] * 4));
    const nasc = eco.nascimentos; // sem planta nenhuma, só esporos soltos: pouco para todas
    await rodar(eco, 60);
    ok('sem comida, a maioria morre de fome', eco.mortes.fome > nasc * 0.7, { fome: eco.mortes.fome, de: nasc });
    eco.fechar();
    const e2 = await E.criarEco(placa, 300);
    let menor = 9, cresceu = 0;
    await rodar(e2, 120, async () => { const f = placa.device.createBuffer({ size: 1200, usage: 9 }), enc = placa.device.createCommandEncoder(); enc.copyBufferToBuffer(e2.buf.esc, 0, f, 0, 1200); placa.device.queue.submit([enc.finish()]); await f.mapAsync(1); const e = new Float32Array(f.getMappedRange()); for (const s of e2.lugares) if (s && e[s.slot] > 0) { menor = Math.min(menor, e[s.slot]); if (e[s.slot] === 1) cresceu++; } f.destroy(); });
    ok('nasce pequena e chega a adulta', menor < 0.55 && cresceu > 0, { menor: +menor.toFixed(2) });
    e2.fechar();
  } else if (parte === 2) {
    // boca e enzima certas aproveitam mais cada alimento; cada grupo começa ao lado do alimento
    const troca = { alga: { filtro: 0.8, digAlga: 0.9 }, folha: { mand: 0.8, digAlga: 0, digCarnica: 0, digFolha: 0.9, intestino: 0.8 }, fruto: { bico: 0.8, digAlga: 0, digCarnica: 0, digFruto: 0.9 }, carnica: { tromba: 0.8, digAlga: 0, digCarnica: 0.9 } }, r = {};
    for (const [q, g] of Object.entries(troca)) {
      const eco = await E.criarEco(placa, 600, { fundadores: 0 }), tipo = E.COMIDAS.indexOf(q) + 1;
      const l = await rodar(eco, 60), onde = [];
      for (let i = 0; i < l.ener.length; i++) if (l.ener[i] > 0 && l.com[i * 4 + 3] === tipo) onde.push([l.com[i * 4], l.com[i * 4 + 1]]);
      // os outros alimentos somem: só vale o que se testa
      const en = l.ener.slice(), ajuste = new Int32Array(en.length); for (let i = 0; i < en.length; i++) ajuste[i] = l.com[i * 4 + 3] === tipo ? en[i] : 0;
      placa.device.queue.writeBuffer(eco.buf.ener, 0, ajuste);
      const grupos = [cel, { ...structuredClone(cel), ...g }], seres = eco.parir(Array.from({ length: 200 }, (_, k) => { const p = onde[Math.floor(Math.random() * onde.length)]; return { g: grupos[k % 2], x: p[0], y: p[1] }; }));
      eco.passar(900);
      const f = await eco.ler(), v = [0, 1].map((k) => seres.filter((_, i) => i % 2 === k).reduce((s, i) => s + f.vida[i.slot * V + 9], 0) / 100);
      r[q] = { celula: Math.round(v[0]), especialista: Math.round(v[1]) };
      eco.fechar();
    }
    ok('cada boca com sua enzima ganha mais que a célula comum no seu alimento', Object.values(r).every((v) => v.especialista > v.celula * 1.1), r);
    const parado = (g) => C.gasto({ ...structuredClone(cel), ...g }).parado, base = parado({});
    const custo = Object.fromEntries([['olho', { olho: 4 }], ['mandibula', { mand: 1 }], ['carapaca', { carapaca: 1 }], ['cilios', { cilios: 1 }], ['enzimas', { digFolha: 1 }], ['intestino', { intestino: 1 }], ['flagelo', { flagelo: 4 }]].map(([q, g]) => [q, +(parado(g) - base).toFixed(2)]));
    // sem níveis: cada passo igual de qualquer habilidade custa mais que o passo anterior, para manter e para construir
    const passos = (g) => { const v = [0.25, 0.5, 0.75, 1].map((q) => C.gasto({ ...structuredClone(cel), ...g(q) })); return ['parado', 'construir'].every((k) => v[1][k] - v[0][k] > 0 && v[2][k] - v[1][k] > (v[1][k] - v[0][k]) * 1.05 && v[3][k] - v[2][k] > (v[2][k] - v[1][k]) * 1.05); };
    const lisas = ['olho', 'faro', 'ouvido', 'voz', 'fero', 'cilios', 'flagelo', 'boca', 'filtro', 'tromba', 'mand', 'bico', 'intestino', 'verde', 'couro', 'escama', 'carapaca', 'espinho', 'veneno', 'resist'].filter((c) => !passos((q) => ({ [c]: q * C.FAIXAS[c][1] })));
    ok('cada passo de desenvolvimento custa mais que o anterior', !lisas.length, { falham: lisas });
    {
      // cérebro sem limite: um enorme, conferido contra a mesma conta feita aqui, inclusive depois de mudar de lugar na placa
      const B = await import('/src/cerebro.ts'), H = 400, eco = await E.criarEco(placa, 300, { fundadores: 0, mutacao: 0 }), g = structuredClone(cel), al = (n) => Math.floor(Math.random() * n);
      g.cerebro = [[0, B.A('Virar'), 0.0001]]; for (let k = 0; k < 3000; k++) g.cerebro.push([k % 3 ? B.NN + al(H) : 0, k % 10 ? B.NN + (k % H) : B.NS + al(6), Math.random() * 2 - 1]);
      const s = eco.parir([{ g }])[0], dentro = B.internos(g.cerebro); let v = new Float32Array(B.NN + H), pior = 0, mudou = 0;
      for (let t = 0; t < 12; t++) {
        if (t === 5) { const b0 = eco.buf.neur; eco.parir(Array.from({ length: 200 }, () => ({ g: { ...structuredClone(cel), cerebro: g.cerebro.slice(0, 900) } }))); mudou += +(b0 !== eco.buf.neur); }
        eco.passar(1); v[0] = 1; const soma = new Float64Array(v.length); for (const [de, para, p] of g.cerebro) soma[para] += p * v[de]; for (let k = B.NS; k < v.length; k++) v[k] = Math.tanh(soma[k]);
        const l = (await eco.olhar(s.slot)).neur; for (const k of [...dentro, B.NS, B.NS + 1, B.NS + 5]) pior = Math.max(pior, Math.abs(l[k] - v[k]));
      }
      ok('cérebro de 3.000 ligações e centenas de neurônios pensa certo, mesmo mudando de área', pior < 0.02 && mudou === 1 && dentro.length > 300 && !eco.b.erros.length, { pior: +pior.toFixed(5), neuronios: dentro.length, mudou, erro: eco.b.erros[0] });
      eco.fechar();
      const ontem = C.completar({ ...structuredClone(cel), feitio: 2, cerebro: [[0, 47, 1.2], [4, 48, 0.6], [7, 48, 2.5], [35, 49, 1]] });
      ok('cérebro guardado quando havia limite abre com as mesmas ligações', JSON.stringify(ontem.cerebro) === JSON.stringify([...B.INSTINTO, [B.NN, B.A('Atacar'), 1]]) && ontem.feitio === 3);
      let maior = structuredClone(cel); for (let k = 0; k < 6000; k++) maior = C.mutar(maior, Math.random, 3);
      ok('mutação não para de crescer o cérebro; ele só custa, na proporção do tamanho', maior.cerebro.length > 150 && Math.abs(B.custoCerebro(g.cerebro) - 0.02 * 3001 - 0.06 * dentro.length) < 1e-6, { ligacoes: maior.cerebro.length, neuronios: B.internos(maior.cerebro).length, custo: +B.custoCerebro(maior.cerebro).toFixed(1) });
    }
    ok('todo órgão a mais gasta energia', Object.values(custo).every((v) => v > 0), custo);
  } else if (parte >= 60) {
    // régua das espécies: mundo com outro limiar, em centésimos (mundo 110 = 1,10)
    const eco = await E.criarEco(placa, 1000, { mutacao: 2 }), h = eco.historia;
    h.limiar = parte / 100;
    const t0 = performance.now(); let l = await eco.ler();
    while (performance.now() - t0 < 60000) l = await rodar(eco, 60);
    const v = h.especies.filter((e) => e.vivas).map((e) => e.vivas).sort((a, b) => b - a);
    ok('limiar ' + h.limiar, true, { min: Math.round(l.passo / 3600), pop: eco.pop, aoTodo: h.especies.length, vivas: v.length, maiores: v.slice(0, 10).join(' '), mostradas: h.arvore(30).length });
    eco.fechar();
  } else if (parte === 6) {
    // registro de quem nasceu de quem, conferido contra o mundo e contra uma conta independente
    const eco = await E.criarEco(placa, 1000, { mutacao: 2 }), h = eco.historia, visto = new Map();
    const l = await rodar(eco, 900, () => { for (const s of eco.lugares) if (s && !visto.has(s.id)) visto.set(s.id, s.mae); });
    const vivas = eco.lugares.filter(Boolean), guardar = new Set();
    for (const s of vivas) for (let k = s.id; k && !guardar.has(k); k = h.mae[k]) guardar.add(k);
    ok('todo indivíduo tem a mãe certa', [...visto].every(([id, m]) => h.mae[id] === m && (!m || h.geracao[id] === h.geracao[m] + 1)), { individuos: h.n - 1 });
    ok('vivas no registro = vivas no mundo', vivas.every((s) => h.viva(s.id)) && Array.from({ length: h.n - 1 }, (_, k) => +h.viva(k + 1)).reduce((a, b) => a + b, 0) === vivas.length && h.especies.reduce((s, e) => s + e.vivas, 0) === vivas.length);
    ok('guarda o genoma das vivas e das ancestrais delas, e de mais ninguém', guardar.size === h.genomas.size && [...guardar].every((k) => h.genomas.has(k)), { guardados: h.genomas.size });
    ok('filhas e mães batem', vivas.every((s) => !s.mae || h.filhas(s.mae).includes(s.id)));
    const a = h.arvore(30), linha = new Map(a.map((q, k) => [q.e.id, k]));
    ok('árvore mostra cada espécie abaixo da mãe', a.length > 1 && a.every((q, k) => q.mae < 0 || linha.get(q.mae) < k), { mostradas: a.length, especies: h.especies.length, vivas: h.especies.filter((e) => e.vivas).length, picos: a.map((q) => q.e.pico).sort((x, y) => y - x).slice(0, 8).join(' ') });
    const horas = l.passo / 216000, porHora = (h.n - 1) / horas, refs = new Set(h.especies.map((e) => e.ref)).size, pontos = h.especies.reduce((s, e) => s + e.hist.length, 0), kb = JSON.stringify([...h.genomas.values()].slice(0, 200)).length / Math.min(200, h.genomas.size) / 1024;
    ok('memória cabe: menos de 100 MB em 10 horas do mundo', (porHora * 10 * 33 * 2 + (h.genomas.size + (refs / horas) * 10) * kb * 1024 * 3 + (h.especies.length / horas) * 10 * 400 + (pontos / horas) * 10 * 60) / 1e6 < 100, { estimadoMB: Math.round((porHora * 10 * 33 * 2 + (h.genomas.size + (refs / horas) * 10) * kb * 1024 * 3 + (h.especies.length / horas) * 10 * 400 + (pontos / horas) * 10 * 60) / 1e6), modelos: refs, nascimentosPorHora: Math.round(porHora), kbPorGenoma: +kb.toFixed(1), registroMB: +(h.bytes / 1e6).toFixed(2) });
    eco.fechar();
  } else if (parte === 4 || parte === 5) {
    // sentidos, um por um: um estímulo de um lado conhecido, e o que chega ao cérebro. Depois ataque, defesa e veneno.
    const B = await import('/src/cerebro.ts'), { S, A, NN, SENTIDOS } = B, dev = placa.device, N = 64, quieto = [[S('Sempre'), A('Virar'), 0.0001]];
    const bicho = (g = {}) => ({ ...structuredClone(cel), faro: 0, cilios: 0, cerebro: quieto, ...g });
    // N pares numa grade espaçada: um sujeito e, ao lado, outro bicho ou uma comida
    const cenaDe = async (eu, outro, { dist = 3, frente = false, comida = 0, passos = 8 } = {}) => {
      const eco = await E.criarEco(placa, 1000, { fundadores: 0, mutacao: 0 }), col = 8, P = eco.W / col, lado = Array.from({ length: N }, (_, k) => (k % 2 ? 1 : -1)), com = new Float32Array(1000 * FAIXA[5] * 4), ener = new Int32Array(1000 * FAIXA[5]);
      const angs = Array.from({ length: N }, () => Math.random() * 6.28), pos = angs.map((a, k) => [((k % col) + 0.5) * P, (Math.floor(k / col) + 0.5) * P]);
      const alvo = pos.map(([x, y], k) => { const a = angs[k] + (frente ? 0 : lado[k] * 1.2); return [x + Math.cos(a) * dist, y + Math.sin(a) * dist]; });
      if (comida) alvo.forEach(([x, y], k) => { com.set([x, y, 0, comida], k * 4); ener[k] = 1200; });
      dev.queue.writeBuffer(eco.buf.com, 0, com); dev.queue.writeBuffer(eco.buf.ener, 0, ener);
      const seres = eco.parir([...pos.map(([x, y]) => ({ g: eu, x, y })), ...(outro ? alvo.map(([x, y]) => ({ g: outro, x, y })) : [])]);
      seres.slice(0, N).forEach((s, k) => dev.queue.writeBuffer(eco.b.buf.est, s.slot * 32, new Float32Array([angs[k]])));
      eco.passar(passos);
      const f = dev.createBuffer({ size: eco.buf.neur.size, usage: 9 }), enc = dev.createCommandEncoder();
      enc.copyBufferToBuffer(eco.buf.neur, 0, f, 0, f.size); dev.queue.submit([enc.finish()]); await f.mapAsync(1);
      const neur = new Float32Array(f.getMappedRange().slice(0)), l = await eco.ler(), erro = eco.b.erros[0];
      eco.fechar();
      const de = (s, q) => neur[s.slot * NN + S(q)], eus = seres.slice(0, N), vit = seres.slice(N), media = (v) => v.reduce((a, b) => a + b, 0) / v.length;
      return { erro, l, eus, vit, media, acerto: (q) => eus.filter((s, k) => de(s, q) * lado[k] > 0.1).length / N, forca: (q) => media(eus.map((s) => de(s, q))), zero: (qs) => eus.every((s) => qs.every((q) => de(s, q) === 0)), vida: (lista, q) => media(lista.map((s) => l.vida[s.slot * V + q])) };
    };
    const fixo = (n) => +n.toFixed(2);
    if (parte === 4) {
      const casos = [
        ['faro', { faro: 2 }, null, { comida: 1 }, 'Lado do cheiro de alga', 'Cheiro de alga'],
        ['visão da comida', { olho: 4, olhoLado: 0.7 }, null, { comida: 1 }, 'Lado do verde', 'Verde'],
        ['visão de bicho azul', { olho: 4, olhoLado: 0.7 }, { matiz: 0.72, cor: 0.2 }, {}, 'Lado do azul', 'Azul'],
        ['visão de movimento', { olho: 4, olhoLado: 0.7 }, { cilios: 1, cerebro: [[0, A('Avançar'), 3]] }, { passos: 12, dist: 2.5 }, 'Lado do movimento', 'Movimento'],
        ['ouvido, ruído', { ouvido: 2.5 }, { cerebro: [[0, A('Avançar'), 3]] }, { passos: 30 }, 'Lado do ruído', 'Ruído'],
        ['ouvido fraco, ruído', { ouvido: 0.3 }, { cerebro: [[0, A('Avançar'), 3]] }, { passos: 30 }, 'Lado do ruído', 'Ruído'],
        ['ouvido, voz', { ouvido: 2.5 }, { voz: 1, cerebro: [[0, A('Chamar'), 3]] }, {}, 'Lado da voz', 'Voz ouvida'],
        ['feromônio', { faro: 1 }, { fero: 1, feroTom: 0.5, cerebro: [[0, A('Soltar feromônio'), 3]] }, { passos: 200, dist: 4 }, 'Lado do feromônio 2', 'Feromônio 2'],
      ];
      for (const [nome, eu, outro, op, lado, quanto] of casos) {
        const r = await cenaDe(bicho(eu), outro && bicho(outro), op), nada = await cenaDe(bicho(), outro && bicho(outro), op);
        ok(`${nome}: acerta o lado, e sem o órgão não sente nada`, r.acerto(lado) > 0.85 && r.forca(quanto) > 0.05 && nada.zero([lado, quanto]) && !r.erro, { acerto: fixo(r.acerto(lado)), forca: fixo(r.forca(quanto)) });
      }
      // o órgão só transmite: cor, e não parentesco nem utilidade. A qualidade cresce aos poucos com o grau
      const cores = async (olho, matiz) => { const r = await cenaDe(bicho({ olho, olhoLado: 0.7 }), bicho({ matiz, cor: 0.2 })); return ['Vermelho', 'Verde', 'Azul'].map((q) => fixo(r.forca(q))); };
      const [rubro, verde, turvo] = [await cores(4, 0.08), await cores(4, 0.38), await cores(1.4, 0.08)], contraste = (v) => (v[0] - v[2]) / Math.max(...v);
      ok('olho separa as cores, e o olho fraco separa menos', rubro[0] > rubro[1] * 1.5 && verde[1] > verde[0] * 1.5 && contraste(turvo) < contraste(rubro) * 0.9, { rubro, verde, turvo });
      const enz = { digAlga: 0, digFolha: 0, digFruto: 0, digCarne: 0, digCarnica: 0 }, sinais = SENTIDOS.filter((q) => /cheiro|ermelho|erde|zul/i.test(q)), sente = async (g) => { const r = await cenaDe(bicho({ faro: 3, olho: 4, olhoLado: 0.7, ...enz, ...g }), null, { comida: 2 }); return sinais.filter((q) => !q.startsWith('Lado')).map((q) => fixo(r.forca(q))); };
      const [come, naoCome] = [await sente({ digFolha: 1 }), await sente({ digCarne: 1, cerebro: [[0, A('Atacar'), 3]] })];
      ok('nariz e olho sentem o mesmo, seja qual for a dieta e a vontade', come.some((v) => v > 0.1) && come.every((v, k) => Math.abs(v - naoCome[k]) < 0.03), { come, naoCome });
      const boca = async (peso) => { const r = await cenaDe(bicho({ cerebro: [[0, A('Fechar a boca'), peso]] }), null, { comida: 1, frente: true, dist: 0.95, passos: 40 }); return Math.round(r.vida(r.eus, 2) + r.vida(r.eus, 9)); }, [aberta, fechada] = [await boca(-1), await boca(3)];
      ok('o cérebro fecha a boca', aberta > 100 && fechada < aberta * 0.15, { aberta, fechada });
      // utilidade: no mesmo mundo, quem sente a comida come mais do que quem anda às cegas
      const eco = await E.criarEco(placa, 1000, { fundadores: 0, mutacao: 0 }), anda = B.INSTINTO.slice(0, 2);
      const grupos = [{ faro: 0, cerebro: anda }, { faro: 1 }, { faro: 3 }, { faro: 0, olho: 3, olhoLado: 0.7, cerebro: [...anda, [S('Lado do verde'), A('Virar'), 2.5]] }].map((g) => ({ ...structuredClone(cel), ...g }));
      const seres = eco.parir(Array.from({ length: 480 }, (_, k) => ({ g: grupos[k % 4] })));
      eco.passar(1500);
      const l = await eco.ler(), m = grupos.map((_, k) => Math.round(seres.filter((_, i) => i % 4 === k).reduce((s, i) => s + l.vida[i.slot * V + 9], 0) / 120));
      ok('faro e visão ajudam a comer', m[1] > m[0] * 1.15 && m[2] > m[0] * 1.15 && m[3] > m[0] * 1.15, { cega: m[0], faro1: m[1], faro3: m[2], visao3: m[3] });
      eco.fechar();
    } else {
      const caca = { mand: 0.9, digCarne: 0.8, cerebro: [[0, A('Atacar'), 4]] }, perto = { frente: true, dist: 0.95, passos: 60 }, q = {};
      for (const [nome, v] of Object.entries({ pelada: {}, couro: { couro: 1 }, escama: { escama: 1 }, carapaca: { carapaca: 1 }, espinho: { espinho: 1 }, venenosa: { veneno: 1 } })) { const r = await cenaDe(bicho(caca), bicho(v), perto); q[nome] = { carne: Math.round(r.vida(r.eus, 13)), corpoDoCacador: Math.round(r.vida(r.eus, 1)), veneno: Math.round(r.vida(r.eus, 11)) }; }
      ok('quem ataca arranca carne', q.pelada.carne > 200, q);
      ok('couro, escama e carapaça protegem, nessa ordem', q.pelada.carne > q.couro.carne && q.couro.carne > q.escama.carne && q.escama.carne > q.carapaca.carne);
      ok('espinho fere e pele venenosa envenena quem morde', q.espinho.corpoDoCacador < q.pelada.corpoDoCacador - 100 && q.venenosa.veneno > 100 && q.pelada.veneno === 0);
      const sem = await cenaDe(bicho({ ...caca, cerebro: quieto }), bicho(), perto), fraca = await cenaDe(bicho({ cerebro: caca.cerebro }), bicho(), perto);
      ok('sem querer não ataca; sem mandíbula machuca bem menos', sem.vida(sem.eus, 13) === 0 && fraca.vida(fraca.eus, 13) < q.pelada.carne * 0.25, { fraca: Math.round(fraca.vida(fraca.eus, 13)) });
      const morde = { ...caca, veneno: 1 }, v = [await cenaDe(bicho(morde), bicho(), perto), await cenaDe(bicho(morde), bicho({ resist: 1 }), perto)].map((r) => Math.round(r.vida(r.vit, 11)));
      ok('resistência corta o veneno', v[0] > 200 && v[1] < v[0] * 0.3, { semResistencia: v[0], comResistencia: v[1] });
      const morte = await cenaDe(bicho(caca), bicho(), { ...perto, passos: 400 }), mortas = morte.vit.filter((s) => morte.l.vida[s.slot * V + 8] === 3).length;
      ok('a caça mata e a carne fica no lugar', mortas > N * 0.4, { mortas, de: N });
      // tudo ao mesmo tempo, com corpos e cérebros quaisquer: a conta ainda fecha
      const louco = () => { let g = C.sortear(); for (let k = 0; k < 40; k++) g = C.mutar(g); g.cerebro.push([0, A('Atacar'), 2]); return g; };
      const eco = await E.criarEco(placa, 1000, { fundadores: 0, mutacao: 3 }); eco.parir(Array.from({ length: 900 }, () => ({ g: louco(), x: 50 + 60 * Math.random(), y: 50 + 60 * Math.random() })));
      let sobra = 0, ruim = 0; await rodar(eco, 60, (l) => { sobra = Math.max(sobra, Math.abs(eco.total(l) + l.calor - l.luz)); if (l.vida.some((x) => x < 0) || l.est.some((x) => !Number.isFinite(x))) ruim++; });
      ok('energia fecha com sobra 0 entre 900 corpos quaisquer se atacando', sobra === 0 && !ruim && eco.mortes.caca + eco.mortes.veneno > 10 && !eco.b.erros.length, { sobra, ruim, vivas: eco.pop, ...eco.mortes });
      eco.fechar();
    }
  } else if (parte === 7) {
    // guardar e abrir: o mundo volta igual e segue vivendo
    const { abrirArquivo, comprimir } = await import('/src/guarda.ts'), eco = await E.criarEco(placa, 1000, { mutacao: 3 }); await rodar(eco, 240);
    const alguem = eco.lugares.find((s) => s && s.mae); eco.historia.segurar(alguem.id); // ficha aberta na hora de guardar: não pode prender o genoma no mundo aberto
    eco.passar(7); eco.mutacao = 0; await eco.ciclo(); // quem morreu já saiu da conta: a foto com mortes a caminho é conferida abaixo
    const pendente = eco.ciclo(), t0 = performance.now(), foto = eco.retrato(), ms = performance.now() - t0, antes = { pop: eco.pop, nasc: eco.nascimentos, passo: eco.b.passo, vivas: JSON.stringify(eco.lugares), serie: JSON.stringify(eco.serie) };
    const h = eco.historia, resumo = (h) => JSON.stringify([h.n, h.especies, [...h.mae.subarray(0, h.n)], [...h.motivo.subarray(0, h.n)], [...h.geracao.subarray(0, h.n)], [...h.morreu.subarray(0, h.n)], [...h.especie.subarray(0, h.n)]]), hist = resumo(h), filhas = JSON.stringify(h.filhas(alguem.mae));
    const l0p = eco.ler(), bruto = await foto; await pendente; const l0 = await l0p, arq = await comprimir(bruto);
    const e2 = await E.criarEco(placa, 1000, { volta: E.lerRetrato(await abrirArquivo(arq)) }), l1 = await e2.ler(), igual = (a, b) => a.length === b.length && a.every((x, k) => Object.is(x, b[k]) || x === b[k]);
    ok('mundo aberto é igual ao guardado', e2.pop === antes.pop && e2.nascimentos === antes.nasc && e2.b.passo === antes.passo && JSON.stringify(e2.lugares) === antes.vivas && ['est', 'vida', 'com', 'ener'].every((q) => igual(l0[q], l1[q])) && l0.luz === l1.luz && l0.calor === l1.calor, { vivas: e2.pop, passo: e2.b.passo, MB: +(arq.size / 1e6).toFixed(2), msParado: Math.round(ms) });
    {
      const B = await import('/src/cerebro.ts'), e4 = await E.criarEco(placa, 300, { mutacao: 0 }), g = { ...structuredClone(cel), cerebro: [...cel.cerebro, [0, B.NN, 0.3], [B.NN, B.NN, 1.2], [B.NN, B.NN + 7, 2]] }, s = e4.parir([{ g }])[0];
      e4.passar(40); const v4 = await e4.retrato(), a = (await e4.olhar(s.slot)).neur, e5 = await E.criarEco(placa, 300, { volta: E.lerRetrato(await abrirArquivo(await comprimir(v4))) }), b = (await e5.olhar(s.slot)).neur;
      ok('a memória do cérebro volta com o mundo', a[B.NN] > 0.5 && a.length === B.NN + 8 && igual(a, b), { memoria: +a[B.NN].toFixed(3) }); e4.fechar(); e5.fechar();
    }
    ok('histórias, espécies e famílias também', resumo(e2.historia) === hist && JSON.stringify(e2.historia.filhas(alguem.mae)) === filhas, { nascidas: e2.historia.n, especies: e2.historia.especies.length });
    let sobra = 0; const vivasAntes = e2.nascimentos; await rodar(e2, 120, (l) => { sobra = Math.max(sobra, Math.abs(e2.total(l) + l.calor - l.luz)); });
    const g = new Set(); for (const s of e2.lugares) if (s) for (let k = s.id; k && !g.has(k); k = e2.historia.mae[k]) g.add(k);
    ok('segue vivendo: energia fecha, nascem filhas e só fica o genoma de quem tem descendente', sobra === 0 && e2.nascimentos > vivasAntes + 20 && e2.pop > 50 && g.size === e2.historia.genomas.size && !e2.b.erros.length, { sobra, nasceram: e2.nascimentos - vivasAntes, vivas: e2.pop, genomas: g.size, erro: e2.b.erros[0] });
    const s7 = E.lerRetrato(await bruto.arrayBuffer()), e8 = await E.criarEco(placa, 1000, { volta: s7 }), veio = JSON.stringify(e8.serie), u8 = e8.serie.at(-1); e8.fechar();
    ok('os números dos gráficos voltam com o mundo', veio === antes.serie && e8.serie.length > 20 && u8.length === 7 + C.ORGAOS.length && e8.serie.every((q, k) => !k || q[0] > e8.serie[k - 1][0]), { amostras: e8.serie.length });
    e2.serie = Array.from({ length: 240 }, (_, k) => [k, ...u8.slice(1)]); await rodar(e2, 12); ok('gráfico longo perde metade dos pontos e guarda o último', e2.serie.length > 100 && e2.serie.length < 140 && e2.serie.at(-1)[0] > 14000, { pontos: e2.serie.length });
    const recusa = (d) => { try { E.lerRetrato(d); return false; } catch { return true; } }, inteiro = await new Response(bruto).arrayBuffer();
    ok('recusa arquivo estragado ou cortado', recusa(new ArrayBuffer(4)) && recusa(new ArrayBuffer(400)) && recusa(inteiro.slice(0, inteiro.byteLength - 8)));
    {
      // foto tirada quando a placa já avisou das mortes e a CPU ainda não soube: ninguém pode voltar como fantasma
      eco.extinguir(0.5); eco.passar(1); const antes = eco.pop, aviso = eco.ciclo(), v6 = await eco.retrato(); await aviso;
      const e6 = await E.criarEco(placa, 1000, { volta: E.lerRetrato(await v6.arrayBuffer()) }), l6 = await e6.ler(), h6 = e6.historia, nos = (l, s) => l.est[s.slot * 8 + 6];
      const mortas = antes - e6.pop, fantasmas = e6.lugares.filter((s) => s && nos(l6, s) < 0.5).length, contadas = Object.values(e6.mortes).reduce((a, b) => a + b, 0), porEspecie = h6.especies.reduce((q, e) => q + e.vivas, 0);
      ok('mundo guardado no meio das mortes abre sem fantasmas', mortas > 20 && !fantasmas && e6.nascimentos - contadas === e6.pop && porEspecie === e6.pop && e6.total(l6) + l6.calor === l6.luz, { mortas, fantasmas, vivas: e6.pop, porEspecie, contadas });
      await rodar(e6, 20); const l7 = await e6.ler(); let reais = 0; for (let k = 0; k < 1000; k++) if (l7.est[k * 8 + 6] > 0.5) reais++;
      ok('e continua com a conta certa', Math.abs(e6.pop - reais) <= 3 && !e6.b.erros.length, { painel: e6.pop, reais, erro: e6.b.erros[0] }); e6.fechar();
    }
    eco.fechar(); e2.fechar();
  } else if (parte === 8) {
    {
      // cores: a dieta mostrada é a que os genes permitem, e a espécie grande não troca de cor
      const { comeMais, criarCores, dieta } = await import('/src/cores.ts'), so = (o) => comeMais({ ...structuredClone(cel), digAlga: 0, digFolha: 0, digFruto: 0, digCarne: 0, digCarnica: 0, ...o });
      const r = [so({ digAlga: 1, filtro: 1 }), so({ digFolha: 1, mand: 1, intestino: 1 }), so({ digFruto: 1, bico: 1 }), so({ digCarne: 1, mand: 1 }), so({ digCarnica: 1, tromba: 1 }), so({ digAlga: 0.3, digFolha: 0.3, digFruto: 0.3, digCarne: 0.3, digCarnica: 0.3 })];
      ok('cada especialista tem a dieta certa; quem digere tudo, "de tudo"', r.join() === '0,1,2,3,4,5', { r, celula: dieta(cel).map((v) => +v.toFixed(2)) });
      const eco = await E.criarEco(placa, 300, { fundadores: 0 }), junto = (nome, m, q) => eco.parir(Array.from({ length: q }, () => ({ g: structuredClone(C.MODELOS[m][1]), especie: nome, x: Math.random() * eco.W, y: Math.random() * eco.W })));
      const pinta = criarCores(['a', 'b', 'c', 'd', 'e'], 'f', 'outras'), cor = (l, nome) => l.find((i) => i.nome === nome)?.cor.join();
      const so1 = junto('Uma', 3, 10); junto('Duas', 6, 6); const a = pinta(eco, 'especie').legenda; junto('Duas', 6, 9); const b = pinta(eco, 'especie'), alvo = b.legenda.find((i) => i.nome === 'Uma').cor;
      ok('espécie mantém a cor quando outra passa à frente, e cada bicho tem a cor da sua', a[0].nome === 'Uma' && b.legenda[0].nome === 'Duas' && cor(a, 'Uma') === cor(b.legenda, 'Uma') && cor(a, 'Duas') === cor(b.legenda, 'Duas') && cor(a, 'Uma') !== cor(a, 'Duas') && so1.every((s) => alvo.every((v, k) => Math.abs(b.tintas[s.slot * 4 + k] - v) < 1e-6)) && b.legenda.reduce((q, i) => q + i.vivas, 0) === eco.pop, { a: a.map((i) => [i.nome, i.vivas]), b: b.legenda.map((i) => [i.nome, i.vivas]) });
      eco.fechar();
    }
    {
      // cor por idade e energia: a que a placa pinta é a da conta feita aqui, com os dados de cada criatura
      const { criarPintor, ESCALA } = await import('/src/cores.ts'), eco = await E.criarEco(placa, 1000, { mutacao: 3 }); for (let k = 0; k < 120; k++) { eco.passar(30); await eco.ciclo(); }
      const d = placa.device, pinta = criarPintor(d), U = GPUBufferUsage, r = [];
      for (const m of ['idade', 'energia']) {
        const alvo = d.createBuffer({ size: 1000 * 16, usage: U.STORAGE | U.COPY_SRC }), fora = d.createBuffer({ size: 1000 * 16, usage: U.COPY_DST | U.MAP_READ }), enc = d.createCommandEncoder(), p = enc.beginComputePass();
        pinta(eco, m)(alvo, p); p.end(); enc.copyBufferToBuffer(alvo, 0, fora, 0, 1000 * 16); d.queue.submit([enc.finish()]); await fora.mapAsync(GPUMapMode.READ); const t = new Float32Array(fora.getMappedRange()), [a, z] = ESCALA[m], vs = []; let pior = 0;
        for (const s of eco.lugares) if (s) { const { vida, est, corpo } = await eco.olhar(s.slot); if (est[6] < 0.5) continue; /* recém-criada: só existe na placa depois do próximo passo */ const v = Math.min(1, m === 'idade' ? vida[7] / (3600 * (2 + 2 * Math.sqrt(corpo[C.L.adulto] / C.ENERGIA_CORPO)) * (0.8 + 0.4 * est[7])) : vida[0] / (vida[1] * (0.9 + 0.8 * corpo[C.L.gordura]))); vs.push(v); for (let k = 0; k < 3; k++) pior = Math.max(pior, Math.abs(t[s.slot * 4 + k] - (a[k] + (z[k] - a[k]) * v))); if (t[s.slot * 4 + 3] !== 1) pior = 9; }
        r.push({ m, pior, menor: +Math.min(...vs).toFixed(2), maior: +Math.max(...vs).toFixed(2), vivas: vs.length });
      }
      ok('cor por idade e por energia bate com a vida de cada uma', r.every((q) => q.pior < 0.002 && q.maior - q.menor > 0.2 && q.vivas > 20) && !eco.b.erros.length, r); eco.fechar();
    }
    // mexer no mundo: plantar, luz, pedra, extinção, soltar
    const B8 = await import('/src/cerebro.ts');
    const conta = async (eco) => { const l = await eco.ler(); return eco.total(l) + l.calor - l.luz; }, vazio = () => E.criarEco(placa, 300, { fundadores: 0 }), passar = async (eco, p) => { for (let k = 0; k < p; k += 30) { eco.passar(30); await eco.ciclo(); } return eco.ler(); };
      {
        // corpo comprido e parado, com alga só junto da cauda, longe da boca: a pele mole absorve, a carapaça não
        const cauda = async (carapaca) => {
          const eco = await vazio(), g = { ...structuredClone(cel), comp: 10, cilios: 0, flagelo: 0, amp: 0, carapaca, membros: [], cerebro: [] }; eco.pintar(65, 65, 30); eco.passar(400); eco.pintar(65, 65, 30, true);
          const s = eco.parir([{ g, x: 65, y: 65 }])[0]; eco.passar(1); const nos = (await eco.b.ler()).nos, q = 4 * (C.contaNos(10) - 2), o = s.slot * C.NT * 4; await eco.ler();
          eco.plantar(nos[o + q], nos[o + q + 1], 0.5, 1, 12); eco.passar(44); const l = await eco.ler(), r = l.vida[s.slot * E.V + 2] + l.vida[s.slot * E.V + 9]; const certo = !eco.b.erros.length && (await conta(eco)) === 0; eco.fechar(); return certo ? r : NaN;
        }, mole = await cauda(0), dura = await cauda(1);
        ok('pele mole de corpo comprido absorve; carapaça não deixa', mole > 100 && mole > dura * 5, { mole, dura });
        const { dieta } = await import('/src/cores.ts'), curta = dieta({ ...structuredClone(cel), digFolha: 0.7 }), longa = dieta({ ...structuredClone(cel), digFolha: 0.7, comp: 6 }); ok('corpo comprido aproveita mais folha', longa[1] > curta[1] * 1.2, { curta: curta[1], longa: longa[1] });
      }
    {
      const eco = await vazio(); await eco.ler(); eco.pintar(20, 20, 6); const feitos = [1, 2, 3, 4, 5].map((t) => eco.plantar(60, 60, 3, t, 10)), naPedra = eco.plantar(20, 20, 2, 1, 20), l = await eco.ler();
      const perto = (t) => { let q = 0; for (let i = 0; i < 300 * FAIXA[5]; i++) if (l.ener[i] > 0 && l.com[i * 4 + 3] === t && Math.hypot(l.com[i * 4] - 60, l.com[i * 4 + 1] - 60) <= 3.01) q++; return q; };
      ok('plantar põe os cinco alimentos no lugar pedido, e nada em cima de pedra', feitos.every((f) => f === 10) && [1, 2, 3, 4, 5].every((t) => perto(t) >= 10) && naPedra === 0, { achados: [1, 2, 3, 4, 5].map(perto), feitos, naPedra });
      for (let k = 0; k < 40; k++) eco.plantar(100, 60, 8, 1, 200); // muito mais do que cabe
      const s1 = await conta(eco); await passar(eco, 600); const s2 = await conta(eco);
      ok('energia fecha mesmo plantando além do que cabe', s1 === 0 && s2 === 0 && !eco.b.erros.length, { s1, s2, erro: eco.b.erros[0] });
      eco.fechar();
    }
    {
      const alga = async (sol) => { const eco = await vazio(); eco.b.sol = sol; const antes = (await eco.ler()).luz; const l = await passar(eco, 1800); eco.fechar(); return Math.round((l.luz - antes) / 1000); }, r = [await alga(0), await alga(1), await alga(2)];
      ok('mais sol, mais planta (sem sol, só esporos e restos que caem)', r[0] < r[1] * 0.35 && r[2] > r[1] * 1.15, { milDeEnergia: r });
    }
    {
      // anel de pedra: quem nasce dentro não sai; corpos de todo tipo
      const eco = await vazio(); for (let a = 0; a < 6.28; a += 0.04) eco.pintar(65 + 16 * Math.cos(a), 65 + 16 * Math.sin(a), 2.5);
      const nada = (g) => { const q = structuredClone(g); q.cerebro = [[0, B8.A('Avançar'), 3]]; return q; }, s = eco.parir(C.MODELOS.flatMap(([, g]) => Array.from({ length: 6 }, () => ({ g: nada(g), x: 65 + 8 * (Math.random() - 0.5), y: 65 + 8 * (Math.random() - 0.5) }))));
      let fora = 0, fundo = 0, medidos = 0, anda = 0;
      for (let k = 0; k < 40; k++) { eco.passar(20); const { nos, est } = await eco.b.ler(); for (const x of s) if (est[x.slot * 8 + 6] > 0.5) { const [X, Y] = [nos[x.slot * C.NT * 4], nos[x.slot * C.NT * 4 + 1]]; medidos++; if (Math.hypot(X - 65, Y - 65) > 17) fora++; if (eco.rocha(X, Y) < -0.3) fundo++; anda = Math.max(anda, Math.hypot(X - 65, Y - 65)); if (!Number.isFinite(X)) fora++; } }
      ok('pedra segura todos os tipos de corpo', !fora && fundo < medidos * 0.01 && anda > 10 && medidos > 500, { fora, fundo, medidos, maisLonge: +anda.toFixed(1), erro: eco.b.erros[0] });
      eco.pintar(65, 65, 30, true); ok('tirar pedra limpa', eco.rocha(65 + 16, 65) > 3 && eco.rocha(65, 65 - 16) > 3);
      eco.fechar();
    }
    {
      // vista: a mesma comida, com e sem pedra no meio. O cheiro não alcança.
      const ver = async (comPedra) => { const eco = await vazio(), g = structuredClone(cel); Object.assign(g, { olho: 4, olhoLado: 0, olhoTam: 0.6, faro: 0, cerebro: [[0, B8.A('Chamar'), 0.001]] }); eco.pintar(65, 65, 30); eco.passar(400); /* a comida soterrada some */ eco.pintar(65, 65, 30, true); const [x, y] = [65, 65]; const s = eco.parir([{ g, x, y }])[0]; eco.passar(1); const a = (await eco.b.ler()).est[s.slot * 8]; if (comPedra) eco.pintar(x + 3.6 * Math.cos(a), y + 3.6 * Math.sin(a), 1); for (let k = 0; k < 6; k++) eco.plantar(x + 6 * Math.cos(a), y + 6 * Math.sin(a), 0.3, 1, 5); eco.passar(4); const v = (await eco.olhar(s.slot)).neur[C_S('Verde')]; eco.fechar(); return +v.toFixed(3); };
      const { S: C_S } = await import('/src/cerebro.ts'); let r = []; for (let k = 0; k < 6; k++) r.push([await ver(false), await ver(true)]);
      const media = (i) => r.reduce((q, x) => q + x[i], 0) / r.length; ok('pedra tapa a vista', media(0) > 0.05 && media(1) < media(0) * 0.7, { livre: +media(0).toFixed(3), tapado: +media(1).toFixed(3) });
    }
    {
      const eco = await E.criarEco(placa, 1000); await rodar(eco, 30); const antes = eco.pop, marcadas = eco.extinguir(0.9); eco.passar(1); await eco.ciclo(); const carne = eco.comida(await eco.ler()).energia[3];
      ok('extinção mata nove em cada dez, vira carne e a conta fecha', eco.mortes.desastre === marcadas && Math.abs(marcadas / antes - 0.9) < 0.1 && carne > 0 && (await conta(eco)) === 0, { antes, marcadas, vivas: eco.pop });
      const [n0] = [eco.historia.especies.length], solta = eco.parir(Array.from({ length: 5 }, () => ({ g: structuredClone(C.MODELOS[7][1]), especie: 'Fulana', x: 50, y: 50 })));
      const esp = eco.historia.especies.at(-1); await rodar(eco, 5);
      {
        // solta com a leitura do mundo a caminho e o tempo parado: não pode ser dada como morta
        const lendo = eco.ciclo(), nova = eco.parir([{ g: structuredClone(C.MODELOS[7][1]), x: 50, y: 50 }])[0]; await lendo; await eco.ciclo();
        ok('criatura solta durante a leitura continua no mundo', eco.lugares[nova.slot] === nova);
      }
      ok('criatura solta vira espécie com o nome dela', solta.length === 5 && eco.historia.especies.length >= n0 + 1 && esp.nome === 'Fulana' && esp.total >= 5 && (await conta(eco)) === 0);
      eco.b.sol = 0.4; eco.pintar(30, 30, 5); const { abrirArquivo, comprimir } = await import('/src/guarda.ts'), bruto = await eco.retrato(), volta = E.lerRetrato(await abrirArquivo(await comprimir(bruto))), e2 = await E.criarEco(placa, 1000, { volta });
      ok('pedra e luz voltam com o mundo guardado', Math.abs(e2.b.sol - 0.4) < 1e-6 && e2.rocha(30, 30) < -3 && e2.pedra.every((v, k) => v === eco.pedra[k]));
      const antigo = async () => E.lerRetrato(await abrirArquivo(await (await fetch('/testes/mundo-antigo.evo')).blob())), v1 = await antigo(), e1 = await E.criarEco(placa, 1000, { volta: v1 }), l1 = await e1.ler(), iguais = (a, d, T) => { const b = new T(d); return a.every((x, k) => x === b[k]); };
      const falta1 = (await conta(e1)); for (let k = 0; k < 40; k++) { e1.passar(30); await e1.ciclo(); }
      ok('mundo guardado no formato de texto abre igual e segue vivendo', iguais(l1.est, v1.partes[7], Float32Array) && iguais(l1.vida, v1.partes[10], Int32Array) && iguais(l1.ener, v1.partes[9], Int32Array) && e1.rocha(30, 30) < -3 && falta1 === 0 && (await conta(e1)) === 0 && e1.nascimentos > v1.cab.nascimentos && !e1.b.erros.length, { vivas: [v1.cab.vivas.length, e1.pop], falta1, erro: e1.b.erros[0] }); e1.fechar();
      const volta0 = await antigo(); { const volta = volta0;
      volta.partes.pop(); volta.partes[12] = volta.partes[12].slice(0, 1000 * 38 * 4); for (const v of volta.cab.vivas) v.length = 4; delete volta.cab.sol; delete volta.cab.mortes.desastre; for (const g of [...volta.cab.historia.genomas.map((x) => x[1]), ...volta.cab.historia.especies.map((x) => x.ref)]) { for (const k of ['roda', 'bracos', 'gomo', 'olhar', 'verde', 'feitio']) delete g[k]; g.cerebro = [[0, 33, 1.2], [4, 34, 0.6], [7, 34, 2.5], [14, 33, 1], [25, 35, 1]]; for (const m of g.membros) for (const k of ['galho', 'cone', 'conta']) delete m[k]; } const e3 = await E.criarEco(placa, 1000, { volta });
      const pop3 = e3.pop; await rodar(e3, 5);
      ok('mundo guardado antes das pedras e das formas novas ainda abre e anda', e3.pop > 0 && [...e3.historia.genomas.values()].filter((g) => JSON.stringify(g.cerebro) === JSON.stringify([...B8.INSTINTO, [B8.NN, B8.A('Atacar'), 1]])).length >= e3.historia.genomas.size * 0.6 && [...e3.historia.genomas.values()].every((g) => Number.isFinite(C.massa(g)) && Number.isFinite(C.deLuz(g))) && (await conta(e3)) === 0 && pop3 === volta.cab.vivas.length && e3.b.sol === 1 && e3.rocha(30, 30) > 3 && e3.mortes.desastre === 0 && !e3.b.erros.length, { pop: [volta.cab.vivas.length, pop3, e3.pop], genomas: e3.historia.genomas.size, sobra: await conta(e3), sol: e3.b.sol, erro: e3.b.erros[0] }); e3.fechar(); }
      eco.fechar(); e2.fechar();
    }
  } else {
    // o mundo se sustenta sozinho por 15 minutos
    const eco = await E.criarEco(placa, 1000);
    let menor = 1e9, t = 0;
    await rodar(eco, 900, () => { if (++t > 240) menor = Math.min(menor, eco.pop); });
    ok('o mundo se sustenta por 15 minutos', menor > 100, { menorPopulacao: menor, fim: eco.pop, ...eco.mortes });
    eco.fechar();
  }
  return saida;
}
async function evoluirMundo(n, seg, mutacao) {
  // roda por `seg` segundos de relógio e conta o que surgiu
  const [E, { abrirPlaca }, C, B] = await Promise.all(['eco', 'corpoGpu', 'corpo', 'cerebro'].map((m) => import(`/src/${m}.ts`))), eco = await E.criarEco(await abrirPlaca(), n, { mutacao }), fim = performance.now() + seg * 1000, linhas = [];
  let prox = 0, conta = 0;
  const firmou = {}; // minuto em que cada órgão passou de 10% das vivas
  while (performance.now() < fim) {
    eco.passar(30); await eco.ciclo(); if (conta++ % 40 && performance.now() <= prox) continue; const l = await eco.ler();
    if (true) { const v = eco.lugares.filter(Boolean); for (const [q, f] of C.ORGAOS) if (!(q in firmou) && v.filter((s) => f(s.g)).length > v.length * 0.1) firmou[q] = Math.round(l.passo / 3600); }
    if (performance.now() > prox) {
      prox = performance.now() + seg * 125;
      const v = eco.lugares.filter((s) => s && s.nasceu < l.passo), m = (f) => +(v.reduce((s, i) => s + f(i.g), 0) / v.length).toFixed(2), est = [0, 1, 2, 3, 4].map((k) => v.reduce((s, i) => s + l.vida[i.slot * E.V + 2 + k], 0)), te = est.reduce((a, b) => a + b, 1);
      linhas.push({ min: +(l.passo / 3600).toFixed(1), pop: v.length, ger: Math.max(0, ...v.map((s) => s.geracao)), massa: m(C.massa), nos: m((g) => C.contaNos(g.comp)), gasto: m((g) => C.gasto(g).parado), ligacoes: m((g) => g.cerebro.length), estomago: est.map((x) => Math.round((100 * x) / te)).join('/'), 'de caça %': +(100 * v.reduce((s, i) => s + l.vida[i.slot * E.V + 13], 0) / Math.max(1, v.reduce((s, i) => s + l.vida[i.slot * E.V + 9], 0))).toFixed(1), caca: eco.mortes.caca, veneno: eco.mortes.veneno, fome: eco.mortes.fome, velhice: eco.mortes.velhice, orgaos: C.ORGAOS.map(([q, f]) => [q, Math.round((100 * v.filter((s) => f(s.g)).length) / v.length)]).filter((x) => x[1] > 4).map((x) => x.join(' ')).join(', ') });
    }
  }
  const erro = eco.b.erros[0], vivas = eco.lugares.filter(Boolean).map((s) => s.g), h = eco.historia, nomes = (g) => C.ORGAOS.filter(([, f]) => f(g)).map(([q]) => q).join(', ');
  const especies = h.especies.filter((e) => e.vivas).sort((a, b) => b.vivas - a.vivas).slice(0, 8).map((e) => `${e.vivas} ${e.nome}: ${nomes(e.ref)}`);
  eco.fechar();
  return { linhas, erro, firmou, vivas, especies };
}
// quantas vivas descendem de cada lado. Conta pela linhagem: o genoma lido é uma cópia, então comparar objetos não serve
function porLado(eco, fundadoras) {
  const lado = new Map(fundadoras.map((s, k) => [s.id, k % 2])), r = [0, 0];
  for (const s of eco.lugares) { let k = s?.id; while (k && !lado.has(k)) k = eco.historia.mae[k]; if (k) r[lado.get(k)]++; }
  return r;
}
// Tira um órgão de metade das sobreviventes de um mundo e vê quem fica. Mesmos genomas dos dois lados, sem mutação.
async function faltar(vivas, min, so) {
  const [E, { abrirPlaca }, C, B] = await Promise.all(['eco', 'corpoGpu', 'corpo', 'cerebro'].map((m) => import(`/src/${m}.ts`))), placa = await abrirPlaca(), r = [];
  const zera = (...c) => (g) => { for (const k of c) g[k] = 0; }, corta = (...s) => (g) => { g.cerebro = g.cerebro.filter(([de]) => !s.includes(de)); };
  const TIRA = { Olhos: ['Olhos que veem formas', (g) => { g.olho = Math.min(g.olho, 1); }], Faro: ['Faro forte', (g) => { g.faro = 1; }], Ouvido: ['Ouvido', zera('ouvido')], Flagelo: ['Flagelo', zera('flagelo')], Membros: ['Membros', (g) => { g.membros = []; }], Segmentos: ['Corpo em segmentos', zera('comp')],
    Espinhos: ['Espinhos', zera('espinho')], 'Pele dura': ['Pele dura', zera('couro', 'escama', 'carapaca')], Veneno: ['Veneno', zera('veneno')], Boca: ['Mandíbula', zera('mand')], Bico: ['Bico', zera('bico')], Filtro: ['Filtro', zera('filtro')], Voz: ['Voz', zera('voz')], 'Feromônio': ['Feromônio', zera('fero')],
    '+Olho': [true, (g) => { g.olho = 2.2; g.olhoTam = 0.35; g.olhoLado = 0.6; g.cerebro.push([B.S('Lado do verde'), B.A('Virar'), 2]); }], // ao contrário: põe, em vez de tirar
    '+Complexo': [true, (g) => { g.olho = 3; }, (g) => g.olho > 0.3], // quem já tem olho simples ganha um complexo, com o mesmo cérebro
    '-Complexo': [null, (g) => { g.olho = 0.6; }, (g) => g.olho > 1.8],
    'Neurônios internos': ['Neurônios internos', (g) => { g.cerebro = g.cerebro.filter(([de, para]) => de < B.NN && para < B.NN); }], Atacar: [null, (g) => { g.cerebro = g.cerebro.filter(([, p]) => p !== B.A('Atacar')); }] };
  for (const [nome, [orgao, tira, quem]] of Object.entries(TIRA)) {
    if (so && !so.includes(nome)) continue;
    const tem = quem ?? (orgao === true ? (g) => g.olho < 1.1 : orgao ? C.ORGAOS.find(([q]) => q === orgao)[1] : (g) => g.cerebro.some(([, p]) => p === B.A('Atacar'))), com = vivas.filter(tem);
    if (com.length < Math.max(10, vivas.length * 0.05)) continue;
    const eco = await E.criarEco(placa, 1000, { fundadores: 0, mutacao: 0 });
    eco.historia.limiar = Infinity;
    const fundadoras = eco.parir(Array.from({ length: 300 }, (_, k) => { const g = structuredClone(com[(k >> 1) % com.length]); if (k % 2) tira(g); return { g }; }));
    for (let p = 0; p < min * 120; p++) { eco.passar(30); await eco.ciclo(); }
    const [inteiras, mudadas] = porLado(eco, fundadoras), [a, b] = orgao === true ? [mudadas, inteiras] : [inteiras, mudadas];
    r.push({ orgao: nome, portadoras: `${Math.round((100 * com.length) / vivas.length)}%`, com: a, sem: b, 'vantagem de ter': +((a + 1) / (b + 1)).toFixed(2) }); eco.fechar();
  }
  return r;
}
async function disputar(n, min, variantes) {
  // sem mutação, metade célula comum e metade variante: quem sobra depois de `min` minutos do mundo? `onde`: região (0 a 3) em que os dois lados nascem
  const [E, { abrirPlaca }, C, B] = await Promise.all(['eco', 'corpoGpu', 'corpo', 'cerebro'].map((m) => import(`/src/${m}.ts`))), placa = await abrirPlaca(), cel = C.MODELOS[0][1], r = [];
  for (const [nome, { liga = [], onde, ...v }] of Object.entries(variantes)) {
    const eco = await E.criarEco(placa, n, { fundadores: 0, mutacao: 0 }), g = { ...structuredClone(cel), ...v }, linha = { nome };
    g.cerebro = [...B.INSTINTO, ...liga.map(([a, b, p]) => [B.S(a), B.A(b), p])];
    if (v.perfil === undefined) g.perfil = cel.perfil;
    const fundadoras = eco.parir(Array.from({ length: n * 0.3 }, (_, k) => { let x, y, t = 0; do { x = Math.random() * eco.W; y = Math.random() * eco.W; } while (onde !== undefined && eco.em(x, y)[onde] < 0.6 && ++t < 500); return { g: k % 2 ? g : cel, x, y }; }));
    for (let p = 0; p <= min * 120; p++) { eco.passar(30); await eco.ciclo(); if (p && p % (min * 30) === 0) linha[`${p / 120} min`] = porLado(eco, fundadoras).join(' x '); }
    r.push(linha); eco.fechar();
  }
  return r;
}
// quanto cada grau de olho rende: energia colhida em 25 s menos o que o olho gasta, com o cérebro já ligado do jeito certo. Mesmo mundo para todos os graus.
async function medirOlhos(so, extra) {
  const [E, { abrirPlaca }, C, B] = await Promise.all(['eco', 'corpoGpu', 'corpo', 'cerebro'].map((m) => import(`/src/${m}.ts`))), placa = await abrirPlaca(), cel = C.MODELOS[0][1], { S, A } = B, V = A('Virar'), GRAUS = [0, 0.4, 1, 2, 3, 4], r = [];
  const nada = { digAlga: 0 }, anda = B.INSTINTO.slice(0, 2), DIETAS = {
    alga: [{}, 'verde', 'alga'], folha: [{ ...nada, mand: 0.7, digFolha: 0.9, intestino: 0.6 }, 'ciano', 'folha'], fruto: [{ ...nada, bico: 0.7, digFruto: 0.9 }, 'amarelo', 'fruto'], carnica: [{ ...nada, tromba: 0.7, digCarnica: 0.9 }, 'vermelho', 'carniça'], caca: [{ ...nada, mand: 0.8, digCarne: 0.9 }, 'movimento', 'carne'],
  };
  for (const [nome, [corpo, cor, cheiro]] of Object.entries(DIETAS)) for (const faro of [0, 1]) {
    if (so && !so.split(',').includes(nome)) continue;
    const grupos = GRAUS.map((olho) => ({ ...structuredClone(cel), olhoLado: 0.4, olhoTam: 0.35, cilios: 0.8, ...corpo, ...extra, faro, olho, cerebro: [...anda, ...(faro ? [[S('Lado do cheiro de ' + cheiro), V, 2]] : []), ...(olho ? [[S('Lado do ' + ({ ciano: 'verde', amarelo: 'vermelho' }[cor] ?? cor)), V, 2.5 * (cor === 'ciano' || cor === 'amarelo' ? 1 - olho / 4 : 1)], ...(cor === 'ciano' || cor === 'amarelo' ? [[S('Lado do ' + cor), V, 2.5 * olho / 4]] : [])] : []), ...(nome === 'caca' ? [[0, A('Atacar'), 3]] : [])] })), soma = GRAUS.map(() => 0), conta = 600, VOLTAS = 4;
    for (let v = 0; v < VOLTAS; v++) {
      const eco = await E.criarEco(placa, 1000, { fundadores: 0, mutacao: 0 }); eco.historia.limiar = Infinity;
      const seres = eco.parir([...Array.from({ length: conta }, (_, k) => ({ g: grupos[k % GRAUS.length] })), ...Array.from({ length: nome === 'caca' ? 400 : 0 }, () => ({ g: cel }))]).slice(0, conta);
      eco.passar(1500); const l = await eco.ler(); seres.forEach((s, k) => { soma[k % GRAUS.length] += l.vida[s.slot * E.V + 9] / (conta / GRAUS.length) / VOLTAS; }); eco.fechar();
    }
    const gasta = (g) => (C.gasto(g).parado - C.gasto(grupos[0]).parado) * 0.45 * 1500; // filhote gasta perto de 45% do adulto
    r.push({ dieta: nome, faro, ...Object.fromEntries(GRAUS.map((g, k) => [`olho ${g}`, `${Math.round(soma[k])} (${Math.round(soma[k] - gasta(grupos[k]))})`])) });
  }
  return r;
}
// quanto rende cada passo entre a célula comum e o caçador: energia ganha em 40 s menos o gasto a mais, numa população como a dos mundos evoluídos
async function medirCaca(presas, extra) {
  const [E, { abrirPlaca }, C, B] = await Promise.all(['eco', 'corpoGpu', 'corpo', 'cerebro'].map((m) => import(`/src/${m}.ts`))), placa = await abrirPlaca(), cel = C.MODELOS[0][1], { S, A } = B, V = A('Virar'), at = [0, A('Atacar'), 3], ve = [S('Lado do movimento'), V, 2], fareja = [S('Lado do cheiro de carne'), V, 2], T = 2400;
  const PASSOS = { celula: {}, ataca: { liga: [at] }, 'ataca, digere .3': { digCarne: 0.3, liga: [at] }, 'mais mand .3': { digCarne: 0.3, mand: 0.3, liga: [at] }, 'mais fareja': { digCarne: 0.3, mand: 0.3, liga: [at, fareja] }, 'meio cacador': { digAlga: 0.4, digCarne: 0.6, mand: 0.5, liga: [at, fareja] }, 'meio com olho 1': { digAlga: 0.4, digCarne: 0.6, mand: 0.5, olho: 1, liga: [at, fareja, ve] }, 'cacador': { digAlga: 0, digCarne: 0.9, mand: 0.8, liga: [at, fareja] }, 'cacador olho 2.5': { digAlga: 0, digCarne: 0.9, mand: 0.8, olho: 2.5, olhoTam: 0.35, liga: [at, fareja, ve] }, 'cacador veloz': { digAlga: 0, digCarne: 0.9, mand: 0.8, olho: 2.5, olhoTam: 0.35, flagelo: 2, liga: [at, fareja, ve] } };
  const nomes = Object.keys(PASSOS), gs = nomes.map((k) => { const { liga = [], ...v } = PASSOS[k]; return { ...structuredClone(cel), ...v, ...extra, cerebro: [...cel.cerebro, ...liga] }; }), r = nomes.map(() => [0, 0, 0, 0]), cada = 8, VOLTAS = 10;
  for (let q = 0; q < VOLTAS; q++) {
    const eco = await E.criarEco(placa, 1000, { fundadores: 0, mutacao: 0 }); eco.historia.limiar = Infinity;
    const seres = eco.parir([...Array.from({ length: cada * gs.length }, (_, k) => ({ g: gs[k % gs.length] })), ...Array.from({ length: presas }, () => ({ g: cel }))]).slice(0, cada * gs.length);
    eco.passar(T); const l = await eco.ler(); seres.forEach((s, k) => { const v = s.slot * E.V, t = r[k % gs.length]; t[0] += l.vida[v + 9]; t[1] += l.vida[v + 13]; t[2] += +(l.est[s.slot * 8 + 6] > 0.5); t[3] += l.vida[v + 1] + l.vida[v]; }); eco.fechar();
  }
  const m = cada * VOLTAS, gasta = (g) => (C.gasto(g).parado - C.gasto(gs[0]).parado) * 0.5 * T;
  return nomes.map((nome, k) => ({ nome, ganha: Math.round(r[k][0] / m), 'sem o custo': Math.round(r[k][0] / m - gasta(gs[k])), arrancou: Math.round(r[k][1] / m), vivas: `${Math.round((100 * r[k][2]) / m)}%`, 'corpo+reserva': Math.round(r[k][3] / m) }));
}
async function medirMundo(tamanhos, complexas) {
  const [E, { abrirPlaca }, { criarPele }, { criarCena }, { sortear }] = await Promise.all(['eco', 'corpoGpu', 'peleGpu', 'cenaGpu', 'corpo'].map((m) => import(`/src/${m}.ts`)));
  const placa = await abrirPlaca(), tela = document.querySelector('canvas'), pele = criarPele(placa.device, tela), cena = criarCena(placa.device, pele), r = [], fim = () => placa.device.queue.onSubmittedWorkDone();
  tela.width = 1920; tela.height = 1080;
  for (const n of tamanhos) {
    const eco = await E.criarEco(placa, n, { fundadores: complexas ? 0 : Math.round(n * 0.6) });
    if (complexas) eco.historia.limiar = Infinity; // milhares de sorteadas sem mãe: não separar em espécies
    // corpos sorteados morrem depressa: repõe antes de cada medida
    const repor = async () => { if (!complexas) return; await eco.ciclo(); eco.parir(Array.from({ length: Math.max(0, Math.round(n * 0.9) - eco.pop) }, () => ({ g: sortear(), x: Math.random() * eco.W, y: Math.random() * eco.W }))); eco.passar(1); await eco.ciclo(); vivas.push(eco.pop); }, vivas = [];
    for (let k = 0; k < (complexas ? 1 : 60); k++) { eco.passar(30); await eco.ciclo(); }
    const mede = async (f) => { await repor(); const t = []; for (let k = 0; k < 60; k++) { const a = performance.now(); f(); await fim(); t.push(performance.now() - a); await new Promise((r) => setTimeout(r)); } t.sort((x, y) => x - y); return +t[30].toFixed(1); };
    const m = eco.W / 2, quadro = (esc) => () => { eco.passar(1); pele.desenhar(eco.b, { x: m, y: m, esc }, { cenario: cena(eco) }); }, t0 = performance.now();
    for (let k = 0; k < 10; k++) await eco.ciclo();
    const ciclo = +((performance.now() - t0) / 10).toFixed(1);
    r.push({ placa: placa.placa, n, passo: await mede(() => eco.passar(1)), mundoInteiro: await mede(quadro(1080 / eco.W)), zoomMedio: await mede(quadro(30)), dePerto: await mede(quadro(90)), ciclo, vivas: complexas ? vivas.join(' ') : eco.pop, fim: (await eco.ciclo(), eco.pop), erros: eco.b.erros.length });
    eco.fechar();
  }
  return r;
}
// Tempo de cada etapa na placa e na CPU, por tamanho de mundo. Mede de fora, sem o jogo saber: serve igual para outra versão do código.
async function medirEscala(tamanhos, genomas, desenhar) {
  const nomes = new WeakMap(), medindo = { on: false, passes: [] }, D = GPUDevice.prototype, X = GPUCommandEncoder.prototype, pipe = D.createComputePipeline, pass = X.beginComputePass, pede = GPUAdapter.prototype.requestDevice;
  GPUAdapter.prototype.requestDevice = function (d = {}) { const l = this.limits; return pede.call(this, { ...d, requiredFeatures: ['timestamp-query'], requiredLimits: { maxStorageBufferBindingSize: l.maxStorageBufferBindingSize, maxBufferSize: l.maxBufferSize, maxTextureDimension2D: l.maxTextureDimension2D, ...d.requiredLimits } }); };
  D.createComputePipeline = function (d) { const p = pipe.call(this, d); nomes.set(p, d.compute.entryPoint); return p; };
  X.beginComputePass = function (d) {
    if (!medindo.on) return pass.call(this, d);
    let p, nome; const grupos = [], enc = this, um = (f) => { const k = medindo.passes.length * 2; medindo.passes.push(nome); const q = pass.call(enc, { timestampWrites: { querySet: medindo.set, beginningOfPassWriteIndex: k, endOfPassWriteIndex: k + 1 } }); q.setPipeline(p); grupos.forEach((g, i) => q.setBindGroup(i, g)); f(q); q.end(); };
    return { setPipeline(x) { p = x; nome = nomes.get(x); }, setBindGroup(i, g) { grupos[i] = g; }, dispatchWorkgroups(...a) { um((q) => q.dispatchWorkgroups(...a)); }, dispatchWorkgroupsIndirect(...a) { um((q) => q.dispatchWorkgroupsIndirect(...a)); }, end() {} };
  };
  const [E, { abrirPlaca }, { criarPele }, { criarCena }, C] = await Promise.all(['eco', 'corpoGpu', 'peleGpu', 'cenaGpu', 'corpo'].map((m) => import(`/src/${m}.ts`))), r = [], etapas = [], placa = await abrirPlaca(), dev = placa.device, fim = () => dev.queue.onSubmittedWorkDone(), tela = document.querySelector('canvas');
  tela.width = 1920; tela.height = 1080;
  const pele = criarPele(dev, tela), cena = criarCena(dev, pele);
  let maior = 0, ant = performance.now(); const c = new MessageChannel(); c.port1.onmessage = () => { const a = performance.now(); maior = Math.max(maior, a - ant); ant = a; c.port2.postMessage(0); }; c.port2.postMessage(0);
  for (const n of tamanhos) {
    const l = { n }, t0 = performance.now(), T = async (nome, f) => { const a = performance.now(); maior = 0; const v = await f(); l[nome] = +(performance.now() - a).toFixed(1); return v; };
    try {
      dev.pushErrorScope('out-of-memory'); dev.pushErrorScope('validation');
      const eco = await E.criarEco(placa, n, { fundadores: 0, mutacao: 1 }); if (genomas.length) eco.historia.limiar = 3;
      const g = genomas.length ? genomas.map((q) => C.completar(q)) : [C.MODELOS[0][1]];
      for (let falta = Math.round(n * 0.35), k = 0; falta > 0; falta -= 5000) { eco.parir(Array.from({ length: Math.min(5000, falta) }, () => ({ g: g[k++ % g.length] }))); await fim(); }
      await eco.ler(); await fim(); l.criar = Math.round(performance.now() - t0);
      for (let k = 0; k < 8; k++) { eco.passar(20); await eco.ciclo(); } await fim();
      await T('p20', async () => { eco.passar(20); await fim(); }); l.passo = +(l.p20 / 20).toFixed(2); delete l.p20;
      await T('ciclo', async () => { for (let k = 0; k < 5; k++) { eco.passar(1); await eco.ciclo(); } }); l.ciclo = +(l.ciclo / 5).toFixed(1); l.pausa = Math.round(maior); l.vivas = eco.pop;
      if (desenhar) for (const [nome, esc] of [['longe', 1080 / eco.W], ['medio', 30], ['perto', 90]]) { const cam = { x: eco.W / 2, y: eco.W / 2, esc }, q = () => pele.desenhar(eco.b, cam, { cenario: cena(eco) }); q(); await fim(); const t = []; for (let k = 0; k < 15; k++) { const a = performance.now(); q(); await fim(); t.push(performance.now() - a); } l[nome] = +t.sort((x, y) => x - y)[7].toFixed(1); }
      medindo.set = dev.createQuerySet({ type: 'timestamp', count: 1024 }); medindo.passes = []; medindo.on = true; eco.passar(8); medindo.on = false;
      const q = medindo.passes, res = dev.createBuffer({ size: q.length * 16, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC }), fora = dev.createBuffer({ size: q.length * 16, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ }), enc = dev.createCommandEncoder();
      enc.resolveQuerySet(medindo.set, 0, q.length * 2, res, 0); enc.copyBufferToBuffer(res, 0, fora, 0, q.length * 16); dev.queue.submit([enc.finish()]); await fora.mapAsync(GPUMapMode.READ);
      const ts = new BigInt64Array(fora.getMappedRange()), e = { n }; q.forEach((nome, k) => { e[nome] = (e[nome] ?? 0) + Number(ts[k * 2 + 1] - ts[k * 2]) / 8e6; }); for (const k in e) if (k !== 'n') e[k] = +e[k].toFixed(3); etapas.push(e);
      l.memoria = Math.round(performance.memory.usedJSHeapSize / 1e6); const [v, m] = [await dev.popErrorScope(), await dev.popErrorScope()]; l.erro = (v ?? m)?.message.slice(0, 90) ?? eco.b.erros[0]?.slice(0, 90) ?? '';
      eco.fechar(); await fim();
    } catch (x) { l.erro = String(x).slice(0, 160); medindo.on = false; }
    r.push(l);
  }
  return { placa: placa.placa, r, etapas };
}
// Mundo enorme: a energia fecha, e guardar e abrir devolve tudo igual, sem parar a tela.
async function conferirEnorme(n, genomas) {
  const [E, { abrirPlaca }, C, { comprimir, abrirArquivo }] = await Promise.all(['eco', 'corpoGpu', 'corpo', 'guarda'].map((m) => import(`/src/${m}.ts`)));
  const placa = await abrirPlaca(), eco = await E.criarEco(placa, n, { fundadores: 0 }), g = genomas.map((x) => C.completar(x)), quer = Math.round(n * 0.3), saida = [], ok = (nome, v, info) => saida.push({ ok: !!v, nome, info });
  const conta = async (e) => { const l = await e.ler(); return { l, sobra: e.total(l) + l.calor - l.luz }; };
  while (eco.pop < quer) eco.parir(Array.from({ length: Math.min(1000, quer - eco.pop) }, () => ({ g: g.length ? g[Math.floor(Math.random() * g.length)] : C.MODELOS[0][1] })));
  for (let k = 0; k < 60; k++) { eco.passar(30); await eco.ciclo(); }
  // muitas espécies: cada filhote bem diferente começa outra
  eco.mutacao = 0; eco.parir(Array.from({ length: Math.min(3000, n / 10) }, () => ({ g: C.sortear() })));
  const a = await conta(eco), nasc = eco.nascimentos, mortes = Object.values(eco.mortes).reduce((x, y) => x + y);
  ok('energia fecha com sobra 0', a.sobra === 0, { sobra: a.sobra, vivas: eco.pop, nascimentos: nasc, mortes });
  ok('vivas = nascidas - mortas', eco.pop === nasc - mortes);
  let maior = 0, ant = performance.now(), vai = true; const canal = new MessageChannel(); canal.port1.onmessage = () => { const t = performance.now(); maior = Math.max(maior, t - ant); ant = t; if (vai) canal.port2.postMessage(0); }; canal.port2.postMessage(0);
  const t0 = performance.now(), bruto = await eco.retrato(), t1 = performance.now(), arq = await comprimir(bruto), t2 = performance.now(); vai = false;
  ok('guardar não para a tela por mais de 100 ms', maior < 100, { maiorPausa: Math.round(maior), montar: Math.round(t1 - t0), comprimir: Math.round(t2 - t1), brutoMB: Math.round(bruto.size / 1e6), arquivoMB: Math.round(arq.size / 1e6) });
  const t3 = performance.now(), e2 = await E.criarEco(placa, n, { volta: E.lerRetrato(await abrirArquivo(arq)) }), t4 = performance.now(), b = await conta(e2);
  const igual = (x, y) => x.length === y.length && x.every((v, k) => v === y[k]), vivos = (e) => e.lugares.map((s) => (s ? s.id : 0));
  // dos lugares vagos só importa que continuam vagos
  const V = E.V, T = eco.b.topo;
  ok('volta igual: corpos, vida, comida, energia e genomas', igual(a.l.est.subarray(0, T * 8), b.l.est.subarray(0, T * 8)) && igual(a.l.vida.subarray(0, T * V), b.l.vida.subarray(0, T * V)) && igual(a.l.ener, b.l.ener) && igual(a.l.com, b.l.com) && igual(vivos(eco), vivos(e2)) && b.sobra === 0 && eco.historia.genomas.size === e2.historia.genomas.size && JSON.stringify(eco.historia.especies) === JSON.stringify(e2.historia.especies) && e2.lugares.every((s, k) => !s || k % 50 || JSON.stringify(s.g) === JSON.stringify(eco.lugares[k].g)), { especies: e2.historia.especies.length, abrir: Math.round(t4 - t3), sobra: b.sobra, vivas: e2.pop });
  for (let k = 0; k < 20; k++) { e2.passar(30); await e2.ciclo(); }
  ok('segue vivendo depois de aberto, e a energia fecha', (await conta(e2)).sobra === 0 && !e2.b.erros.length && !eco.b.erros.length, { vivas: e2.pop, erro: e2.b.erros[0] ?? eco.b.erros[0] });
  return saida;
}
async function medirCorpos(tamanhos) {
  const [C, { abrirPlaca, criarBichos, tamanhoMundo }, { criarPele }] = await Promise.all(['corpo', 'corpoGpu', 'peleGpu'].map((m) => import(`/src/${m}.ts`)));
  const placa = await abrirPlaca(), tela = document.querySelector('canvas'), pele = criarPele(placa.device, tela), r = [];
  tela.width = 1920; tela.height = 1080;
  for (const n of tamanhos) {
    const d = new Float32Array(n * C.F), M = C.MODELOS, a = Math.random;
    for (let k = 0; k < n; k++) C.gravarCorpo(d, k, k % 2 ? C.sortear() : C.misturar(M[Math.floor(a() * 10)][1], M[Math.floor(a() * 10)][1], a()));
    const b = criarBichos(placa, d, tamanhoMundo(n)), fim = () => placa.device.queue.onSubmittedWorkDone();
    b.passar(200); await fim();
    const mede = async (f) => { const t = []; for (let k = 0; k < 90; k++) { const a = performance.now(); f(); await fim(); t.push(performance.now() - a); await new Promise((r) => setTimeout(r)); } t.sort((x, y) => x - y); return [+t[45].toFixed(1), +t[85].toFixed(1)]; };
    const m = b.W / 2, longe = { x: m, y: m, esc: 1080 / b.W }, quadro = (cam) => () => { b.passar(1); pele.desenhar(b, cam); };
    const [fis] = await mede(() => b.passar(1)), [q, p95] = await mede(quadro(longe)), [medio] = await mede(quadro({ x: m, y: m, esc: 30 })), [perto] = await mede(quadro({ x: m, y: m, esc: 90 }));
    r.push({ placa: b.placa, n, fisica: fis, mundoInteiro: q, p95, zoomMedio: medio, dePerto: perto, erros: b.erros.length });
    b.fechar();
  }
  return r;
}

try {
  let porta;
  for (let k = 0; k < 600 && !porta && chrome.exitCode === null; k++) { await espera(100); porta = await readFile(join(perfil, 'DevToolsActivePort'), 'utf8').then((t) => t.split('\n')[0], () => null); }
  if (!porta) throw new Error(`o Chrome não abriu a porta de testes (saída: ${chrome.exitCode ?? chrome.signalCode ?? 'ainda aberto'})`);
  const url = modo === 'tela' || (modo === 'corpos' && args[0] === 'fotos') ? `${base}/` : modo === 'foto' ? `${base}/${args[1] ?? ''}` : `${base}/vazio`;
  const alvo = await (await fetch(`http://127.0.0.1:${porta}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(alvo.webSocketDebuggerUrl);
  await new Promise((r) => { ws.onopen = r; });
  let id = 0;
  const pend = new Map(), consola = [];
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id) { pend.get(d.id)?.(d); pend.delete(d.id); }
    if (d.method === 'Runtime.exceptionThrown') consola.push(d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text);
    if (d.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(d.params.type)) consola.push(d.params.args.map((a) => a.value ?? a.description).join(' '));
  };
  const cdp = (method, params = {}) => new Promise((r, x) => { pend.set(++id, (d) => (d.error ? x(new Error(d.error.message)) : r(d.result))); ws.send(JSON.stringify({ id, method, params })); });
  const naPagina = async (expression) => {
    const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  const chamar = (f, ...a) => naPagina(`(() => { ${porLado}; return (${f})(...${JSON.stringify(a)}); })()`);
  await cdp('Runtime.enable');
  await cdp('Page.enable');
  const [largura, altura] = (process.env.TELA ?? '1440x900').split('x').map(Number);
  await cdp('Emulation.setDeviceMetricsOverride', { width: largura, height: altura, deviceScaleFactor: 1, mobile: false });
  await cdp('Page.addScriptToEvaluateOnNewDocument', { source: "try { localStorage['evo-sim:lingua'] ??= 'pt'; } catch {} if (globalThis.StorageManager) { StorageManager.prototype.persisted = async () => false; StorageManager.prototype.persist = () => new Promise(() => {}); }" + (modo === 'tela' && args[0] !== 'aguentar' ? ' delete Navigator.prototype.userAgentData;' : '') }); // os testes procuram os botões em português; e, como no Firefox, a pergunta sobre guardar dados pode ficar sem resposta e a memória reservada é pouca (memoria.ts)
  await cdp('Page.navigate', { url });
  await espera(1500);

  if (modo === 'mundo' && args[0] === 'escala') {
    const arq = args.find((a) => a.endsWith('.json')), v = await chamar(medirEscala, args.map(Number).filter(Boolean), arq ? JSON.parse(await readFile(arq, 'utf8')) : [], !args.includes('sem-desenho'));
    console.log(v.placa); console.table(v.r); const cols = [...new Set(v.etapas.flatMap(Object.keys))].filter((k) => k !== 'n'); console.table(Object.fromEntries(cols.map((c) => [c, Object.fromEntries(v.etapas.map((e) => [e.n, e[c]]))])));
  } else if (modo === 'corpos' && args[0] === 'medir') console.table(await chamar(medirCorpos, args.some((a) => +a) ? args.map(Number).filter(Boolean) : [1, 300, 1000, 3000]));
  else if (modo === 'corpos' && args[0] === 'fotos') {
    for (const [k, m] of ['Inéditas', 'Inéditas', 'Linhagem', 'Linhagem'].entries()) {
      await naPagina(`(async () => { while (!window.app) await new Promise((r) => setTimeout(r, 100)); app.ir('${m}'); app.zoom(1.25); app.raioX(${+(args[3] ?? 0)}); })()`); await espera(2500);
      await writeFile(join(args[1], `grade${k}.png`), Buffer.from((await cdp('Page.captureScreenshot')).data, 'base64'));
    }
    if (args[2] === 'grade') throw 0;
    await naPagina(`(async () => { while (!window.app) await new Promise((r) => setTimeout(r, 100)); app.ir('Oficina'); app.zoom(${+(args[2] ?? 1)}); app.raioX(${+(args[3] ?? 0)}); })()`);
    for (let k = 0; k < 10; k++) {
      await naPagina(`app.transformar(${k}, ${k}, 0)`); await espera(1800);
      await writeFile(join(args[1], `corpo${k}.png`), Buffer.from((await cdp('Page.captureScreenshot')).data, 'base64'));
    }
  } else if (modo === 'mundo' && args[0] === 'enorme') { const arq = args.find((a) => a.endsWith('.json')); for (const x of await chamar(conferirEnorme, args.map(Number).find(Boolean) ?? 30000, arq ? JSON.parse(await readFile(arq, 'utf8')) : [])) { console.log(x.ok ? 'ok   ' : 'FALHA', x.nome, x.info ? JSON.stringify(x.info) : ''); if (!x.ok) process.exitCode = 1; }
  } else if (modo === 'mundo' && args[0] === 'medir') console.table(await chamar(medirMundo, args.some((a) => +a) ? args.map(Number).filter(Boolean) : [300, 1000, 3000], args.includes('complexas')));
  else if (modo === 'conferir' || modo === 'corpos' || (modo === 'mundo' && !['rodar', 'evoluir', 'disputa', 'falta', 'olhos', 'caca'].includes(args[0]))) {
    const diz = (l) => { for (const t of l) { console.log(t.ok ? 'ok   ' : 'FALHA', t.nome, t.info ? JSON.stringify(t.info) : ''); if (!t.ok) process.exitCode = 1; } };
    if (modo !== 'mundo') diz(await chamar(conferirCorpos, !args.includes('sem-desenho')));
    if (modo !== 'corpos') for (const p of args[0] ? [+args[0]] : [0, 1, 2, 3, 4, 5, 6, 7, 8]) diz(await chamar(conferirMundo, p));
  } else if (modo === 'tela' && args[0] === 'aguentar') {
    // o jogo inteiro num mundo enorme, com painel, cores, ficha e gravação: quadros desenhados por segundo, maior pausa e memória, por trecho
    const [n, seg] = args.map(Number).filter(Boolean), arq = args.find((a) => a.endsWith('.json')), trecho = Math.max(5, seg / 12), r = [];
    await cdp('Performance.enable'); for (let k = 0; k < 100 && !(await naPagina('!!window.app?.eco').catch(() => false)); k++) await espera(200);
    await naPagina(`window.genomas = ${arq ? await readFile(arq, 'utf8') : '[]'}; 0`);
    await naPagina(`(async () => { app.lugares(${n}); await app.trocarMundo(null); const C = await import('/src/corpo.ts'), e = app.eco, g = genomas.map((x) => C.completar(x)), quer = Math.round(${n} * ${args.includes('cheio') ? 0.9 : 0.3});
      for (let k = 0; g.length && e.pop < quer; k++) { e.parir(Array.from({ length: Math.min(1000, quer - e.pop) }, () => ({ g: g[Math.floor(Math.random() * g.length)] }))); await new Promise((r) => setTimeout(r, 30)); }
      window.m = { q: [], longas: [], ant: 0 }; const laco = (t) => { const d = app.medidas.desenhados; if (d !== m.d) { if (m.ant) m.q.push(t - m.ant); m.ant = t; m.d = d; } requestAnimationFrame(laco); }; requestAnimationFrame(laco);
      new PerformanceObserver((l) => { for (const x of l.getEntries()) m.longas.push(Math.round(x.duration)); }).observe({ entryTypes: ['longtask'] }); })()`);
    const cenas = [['tudo', '{ x: app.eco.W / 2, y: app.eco.W / 2, esc: 900 / app.eco.W }', 'natural'], ['médio', '{ esc: 4 }', 'dieta'], ['perto', '{ esc: 40 }', 'natural'], ['ficha', '{ esc: 60 }', 'especie']];
    for (let k = 0; k * trecho < seg; k++) {
      const [nome, cam, cor] = cenas[k % cenas.length];
      await naPagina(`(() => { app.selecionar(${nome === 'ficha' ? 'app.eco.lugares.find((x) => x)' : 'null'}); app.camera(${cam}); const c = [...document.querySelectorAll('select')].find((x) => [...x.options].some((o) => o.value === 'dieta')); c.value = '${cor}'; c.onchange(); m.q = []; m.longas = []; m.p = app.eco.b.passo; m.t = performance.now(); m.n = app.eco.nascimentos; ${args.includes('guardar') ? 'void app.guardar();' : ''} })()`);
      // `manter`: repõe de tempos em tempos as que morreram, para medir com a população cheia o tempo todo
      for (let q = 0; q < trecho; q += 2) { if (args.includes('manter')) await naPagina(`(async () => { const e = app.eco, C = await import('/src/corpo.ts'); window.prontos ??= genomas.map((x) => C.completar(x)); const f = Math.min(6000, ${Math.round(n * 0.3)} - e.pop); if (f > 0) for (let k = 0; k < f; k += 100) { e.parir(Array.from({ length: Math.min(100, f - k) }, () => ({ g: prontos[Math.floor(Math.random() * prontos.length)] }))); await new Promise((r) => setTimeout(r, 20)); } })()`); await espera(q + 2 > trecho ? (trecho - q) * 1000 : 2000); }
      r.push({ cena: nome, ...(await naPagina(`(() => { const q = [...m.q].sort((a, b) => a - b), s = (performance.now() - m.t) / 1000, k = app.medidas; return { fps: +(q.length / s).toFixed(0), p99: Math.round(q[Math.floor(q.length * 0.99)]), pausa: Math.round(q.at(-1)), longa: Math.max(0, ...m.longas), vezes100: q.filter((x) => x > 100).length, velocidade: +((app.eco.b.passo - m.p) / 60 / s).toFixed(2), vivas: app.eco.pop, nascidas: app.eco.nascimentos - m.n, genomas: app.eco.historia.genomas.size, especies: app.eco.historia.especies.length, MB: Math.round(performance.memory.usedJSHeapSize / 1e6), 'ms passo': +k.msPasso.toFixed(1), 'ms desenho': +k.msDesenho.toFixed(1), nitidez: +k.nitidez.toFixed(2), 'guarda a cada': k.cada, erro: app.eco.b.erros[0]?.slice(0, 60) ?? '' }; })()`)) });
      if (args.includes('narrar')) console.log(JSON.stringify(r.at(-1)));
    }
    console.table(r); console.log(await naPagina("document.querySelector('.recado').textContent + ' | ' + document.querySelector('.fps').textContent"));
    if (args.includes('foto')) await foto(args.find((a) => a.endsWith('.png')));
  } else if (modo === 'tela') {
    const ok = (nome, v, info = '') => { console.log(v ? 'ok   ' : 'FALHA', nome, info); if (!v) process.exitCode = 1; };
    const mouse = (type, x, y, extra = {}) => cdp('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, buttons: 1, ...extra });
    const clique = async (x, y) => { await mouse('mousePressed', x, y); await mouse('mouseReleased', x, y); await espera(600); };
    const botao = async (nome, onde = 'body') => { const r = await naPagina(`(() => { const b = [...document.querySelectorAll(${JSON.stringify(onde)} + ' button')].find((b) => b.textContent.trim().startsWith(${JSON.stringify(nome)}) && b.offsetParent); if (!b) return null; b.scrollIntoView({ block: 'nearest' }); const r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`); if (!r) throw new Error('sem botão ' + nome); await clique(...r); };
    const tecla = async (key, code) => { for (const type of ['keyDown', 'keyUp']) await cdp('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode: code }); await espera(400); };
    const ficha = () => naPagina("!document.querySelector('.ficha').hidden"), arvore = () => naPagina("document.querySelector('dialog').open"), titulo = () => naPagina("document.querySelector('dialog h1').textContent");
    for (let k = 0; k < 100 && !(await naPagina('!!window.app?.eco').catch(() => false)); k++) await espera(200);
    setInterval(() => void cdp('Page.bringToFront').catch(() => {}), 1000).unref(); // o Edge abre uma aba dele na frente, a qualquer momento, e aba escondida não anima
    if (args[0] !== 'mexer') {
    await naPagina('app.ritmo(20)'); await espera(15000); await naPagina('app.ritmo(0)'); await espera(500);
    await naPagina('app.selecionar(app.eco.lugares.find((s) => s && s.geracao > 1))'); await espera(500);
    // a câmera anda a cada leitura da placa: com a máquina ocupada, demora mais. Espera chegar, até 15 s
    const chegou = await naPagina(`(async () => { const t0 = performance.now(), s = app.escolhida, [cx, cy] = [362 + (innerWidth - 362 - 300) / 2, innerHeight / 2]; let d = Infinity; while (performance.now() - t0 < 15000) { const [x, y] = await app.eco.onde(s.slot), p = app.naTela(x, y); d = Math.hypot(p[0] - cx, p[1] - cy); if (d < 5) break; await new Promise((r) => setTimeout(r, 50)); } return { falta: +d.toFixed(1), ms: Math.round(performance.now() - t0) + 500 }; })()`);
    ok('a câmera chega à criatura escolhida', chegou.falta < 5, JSON.stringify(chegou));
    const id = await naPagina('app.escolhida.id'), meio = [362 + (1440 - 362 - 300) / 2, 450];
    await botao('Fechar', '.ficha');
    ok('fechar a ficha', !(await ficha()));
    await naPagina('new Promise((r) => setTimeout(r, 300))');
    const p = await naPagina(`(async () => { const e = app.eco, s = e.lugares.find((x) => x?.id === ${id}), [x, y] = await e.onde(s.slot); return app.naTela(x, y); })()`);
    await clique(...p);
    ok('clicar na criatura abre a ficha dela', (await ficha()) && (await naPagina('app.escolhida?.id')) === id, JSON.stringify({ p, id, abriu: await naPagina('app.escolhida?.id ?? null'), em: await naPagina('document.elementFromPoint(' + p + ')?.outerHTML.slice(0, 60)') }));
    await mouse('mousePressed', ...meio); await mouse('mouseMoved', meio[0] + 60, meio[1] + 40); await mouse('mouseMoved', meio[0] + 160, meio[1] + 80); await mouse('mouseReleased', meio[0] + 160, meio[1] + 80); await espera(400);
    ok('arrastar o mapa mantém a ficha aberta', await ficha());
    await naPagina('app.ritmo(1)'); await espera(1500);
    ok('cérebro acende', await naPagina("[...document.querySelectorAll('.neuronio')].some((n) => { const c = getComputedStyle(n); return +c.fillOpacity > 0.3 && /rgb\\((165|224)/.test(c.fill); })"));
    await botao('Família', '.ficha');
    ok('abre a família', (await arvore()) && (await titulo()).includes(String(id)) && (await naPagina("document.querySelectorAll('.pessoa').length")) > 2);
    const desenhou = () => naPagina("[...document.querySelectorAll('.pessoa canvas')].some((c) => c.getContext('2d').getImageData(40, 40, 80, 80).data.some((v, k) => k % 4 === 0 && v > 90))"); let retratos = false; for (let k = 0; k < 60 && !(retratos = await desenhou()); k++) await espera(250);
    ok('retratos desenhados', retratos);
    await botao('Ir à primeira', 'dialog');
    ok('vai à primeira ancestral', !(await titulo()).includes(String(id)));
    await tecla('Escape', 27);
    ok('Esc fecha a árvore', !(await arvore()));
    await botao('Árvore das espécies');
    ok('abre as espécies', (await arvore()) && (await naPagina("document.querySelectorAll('.especie').length")) > 0);
    await botao('Acompanhar uma viva', 'dialog');
    ok('acompanhar leva ao mundo', !(await arvore()) && (await ficha()));
    await naPagina("app.selecionar(null)"); await naPagina('app.ritmo(0)'); await espera(800);
    const listas = process.env.SITE ? null : await naPagina(`(async () => { const { Historia } = await import('/src/historia.ts'), { MODELOS } = await import('/src/corpo.ts'), h = new Historia(), g = MODELOS[1][1], n = 20000; for (let k = 0; k < n; k++) h.nascer(g, k, k * 2); let certas = 0; for (let k = 1; k <= n; k++) if (h.mae[k] === k - 1 && h.nasceu[k] === (k - 1) * 2 && h.geracao[k] === k - 1 && h.genomas.has(k)) certas++; const reserva = h.areas.reduce((s, a) => s + a.maxByteLength, h.genomas.mem.maxByteLength), uso = h.areas.reduce((s, a) => s + a.byteLength, h.genomas.mem.byteLength); return { certas, igual: JSON.stringify(h.genomas.ler(n)) === JSON.stringify(h.genomas.ler(1)), reservaMB: Math.round(reserva / 2 ** 20), usoMB: Math.round(uso / 2 ** 20), dobro: reserva <= uso * 2 }; })()`);
    if (listas) ok('fora do Chrome, as listas crescem sem perder nada e sem reservar demais', listas.certas === 20000 && listas.igual && listas.dobro, JSON.stringify(listas));
    ok('nada fica preso na memória ao fechar', await naPagina(`(() => { const h = app.eco.historia, g = new Set(); for (const s of app.eco.lugares) if (s) for (let k = s.id; k && !g.has(k); k = h.mae[k]) g.add(k); return g.size === h.genomas.size; })()`));
    // guardar sozinho e voltar
    const quem = 'JSON.stringify([app.eco.b.passo, app.eco.pop, app.eco.nascimentos, app.eco.historia.especies.map((e) => e.nome)])', pronto = async () => { for (let k = 0; k < 100 && !(await naPagina('!!window.app?.eco').catch(() => false)); k++) await espera(200); await naPagina('app.ritmo(0)'); await espera(500); };
    const recarrega = async () => { await cdp('Page.navigate', { url: 'about:blank' }); await cdp('Page.navigate', { url }); await espera(1000); await pronto(); }, recado = () => naPagina("document.querySelector('.recado').textContent"), nomes = (q) => JSON.stringify(JSON.parse(q)[3]);
    const q0 = await naPagina(quem);
    ok('guarda', await naPagina('app.guardar()') && (await recado()).startsWith('Guardado neste navegador'), await recado());
    await recarrega(); const q1 = await naPagina(quem);
    // até a pausa o mundo anda um pouco, e pode nascer espécie: as de antes têm de estar todas lá, na mesma ordem, e as novas só no fim
    const [a0, a1] = [q0, q1].map((q) => JSON.parse(q)), novas = a1[3].slice(a0[3].length);
    ok('recarregar volta ao mesmo mundo', JSON.stringify(a1[3].slice(0, a0[3].length)) === nomes(q0) && a1[0] >= a0[0] && a1[0] < a0[0] + 600, JSON.stringify({ andou: a1[0] - a0[0], especies: a0[3].length, novas }));
    await botao('Outro mundo'); await espera(2500);
    ok('outro mundo começa do zero', (await naPagina('app.eco.historia.especies.length')) === 1);
    ok('mundo novo não apaga o guardado antes da hora', (await naPagina("caches.open('evo_sim_v2').then((c) => c.match('/atual.evo')).then((r) => JSON.parse(r.headers.get('x-evo')).passo)")) >= JSON.parse(q0)[0]);
    const q2 = await naPagina(quem); await naPagina('app.guardar()'); await espera(300);
    await botao('Mundo anterior'); await espera(2500);
    const q3 = await naPagina(quem); ok('volta ao mundo anterior', JSON.stringify(JSON.parse(q3)[3].slice(0, a1[3].length)) === nomes(q1) && JSON.parse(q3)[0] >= a1[0] && JSON.parse(q3)[0] < a1[0] + 600, JSON.stringify({ andou: JSON.parse(q3)[0] - a1[0], novas: JSON.parse(q3)[3].slice(a1[3].length) }));
    await botao('Mundo anterior'); await espera(2500);
    ok('e destroca', nomes(await naPagina(quem)) === nomes(q2));
    // oficina: o mundo espera
    await naPagina('app.ritmo(1)'); const passo = await naPagina('app.eco.b.passo'), nome = nomes(await naPagina(quem));
    await naPagina("[...document.querySelectorAll('summary')].find((s) => s.textContent === 'Oficina de corpos').click()"); await botao('Inéditas'); await espera(1500);
    ok('oficina mostra dez corpos', (await naPagina("document.querySelectorAll('.rotulos button').length")) === 10 && !(await naPagina('!!app.eco')));
    await botao('Multidão'); await espera(800); await botao('Voltar ao mundo'); await espera(1500);
    const depois = await naPagina('app.eco.b.passo');
    ok('o mundo esperou e continua', nomes(await naPagina(quem)) === nome && depois > passo && depois < passo + 900 && (await naPagina("document.querySelectorAll('.rotulos button').length")) === 0, JSON.stringify({ passo, depois }));
    // outra aba com o mesmo mundo não grava por cima
    await naPagina('app.guardar()');
    const aba = await naPagina(`(async () => { const f = document.createElement('iframe'); f.src = '/'; document.body.append(f); for (let k = 0; k < 150 && !f.contentWindow.app?.eco; k++) await new Promise((r) => setTimeout(r, 100)); const a = f.contentWindow.app, r = { abriu: !!a.eco, gravou: await a.guardar(), diz: f.contentDocument.querySelector('.recado').textContent }; f.remove(); return r; })()`);
    ok('segunda aba avisa e não grava', aba.abriu && !aba.gravou && aba.diz.startsWith('Outra aba'), JSON.stringify(aba));
    // inglês: nada em português sobra na tela
    await naPagina('app.selecionar(app.eco.lugares.find((s) => s))'); await espera(800); await botao('English'); await naPagina("document.querySelectorAll('aside details').forEach((d) => { d.open = true; })"); await espera(1500);
    const pt = () => naPagina(`[...document.querySelectorAll('aside, dialog[open], .rotulos, .guia')].flatMap((a) => a.innerText.split('\\n').concat([...a.querySelectorAll('svg text, option')].map((x) => x.textContent))).filter((l) => /[ãõçáéíóúâêô]|\\b(de|do|da|com|para|vivas|mais|uma|que|ela|os|velocidade|tamanho|comida|fome|tempo|mostrar|sortear|corpo|olho|cor|raso|folha|fruto|carne)\\b/i.test(l) && l !== 'Português')`);
    const sobras = await pt(); await botao('Species', '.ficha'); await espera(400); sobras.push(...await pt()); await botao('Family', 'dialog'); await espera(400); sobras.push(...await pt()); await tecla('Escape', 27);
    for (const b of ['See its story', 'Charts', 'How it works']) { await botao(b); await espera(700); await naPagina("document.querySelectorAll('dialog[open] details').forEach((d) => { d.open = true; })"); await espera(200); sobras.push(...await pt()); await tecla('Escape', 27); }
    await naPagina("app.ir('Oficina'); [...document.querySelectorAll('details')].forEach((d) => { d.open = true; })"); await espera(400); sobras.push(...await pt()); for (const m of ['Inéditas', 'Linhagem', 'Multidão']) { await naPagina(`app.ir('${m}')`); await espera(300); sobras.push(...(await pt()).filter((l) => !/^[A-Z][a-z]+$/.test(l))); }
    ok('em inglês, nada sobra em português', !sobras.length, sobras.slice(0, 12).join(' | '));
    await botao('Português'); await botao('Voltar ao mundo'); await espera(500);
    ok('sem erro no console', !consola.length, consola.slice(0, 3).join(' | '));
    // o navegador recusa gravar: trocar de mundo avisa antes; repetir troca mesmo assim
    const avisoDe = () => naPagina("document.querySelector('p[role=status]').textContent"), vagas = () => naPagina("caches.open('evo_sim_v2').then((c) => Promise.all(['/atual.evo', '/anterior.evo'].map(async (v) => { const r = await c.match(v); return r ? r.headers.get('x-evo') + (await r.blob()).size : ''; })))");
    await naPagina("app.ritmo(0); app.guardar().then(() => { window.era = app.eco; window.pode = Cache.prototype.put; Cache.prototype.put = () => Promise.reject(new Error('sem espaço')); })"); await botao('Outro mundo'); await espera(1500);
    const ficou = await naPagina('app.eco === era'), disse = await avisoDe(); await botao('Outro mundo'); await espera(2500);
    ok('sem conseguir guardar, trocar de mundo avisa e só troca na segunda vez', ficou && disse.startsWith('Este mundo não pôde') && (await naPagina('app.eco !== era')), JSON.stringify([ficou, disse]));
    await naPagina('Cache.prototype.put = pode; 0');
    const outra = await naPagina(`(async () => { const f = document.createElement('iframe'); f.src = '/'; document.body.append(f); for (let k = 0; k < 150 && !f.contentWindow.app?.eco; k++) await new Promise((r) => setTimeout(r, 100)); const a = f.contentWindow.app; a.ritmo(0); a.eco.passar(7300); const e = a.eco; await a.trocarMundo(null); const ficou = a.eco === e, diz = f.contentDocument.querySelector('p[role=status]').textContent; await a.trocarMundo(null); const trocou = a.eco !== e; f.remove(); return { ficou, diz, trocou }; })()`);
    ok('na segunda aba, também', outra.ficou && outra.diz.startsWith('Este mundo não pôde') && outra.trocou, JSON.stringify(outra));
    // falta memória na placa só na hora de abrir: as duas vagas ficam como estão
    await naPagina('app.guardar()'); const v0 = await vagas(), falta = 'const f = GPUDevice.prototype.popErrorScope; GPUDevice.prototype.popErrorScope = async function () { await f.call(this); GPUDevice.prototype.popErrorScope = f; return {}; };';
    const { identifier } = await cdp('Page.addScriptToEvaluateOnNewDocument', { source: falta }); await recarrega(); await cdp('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    const naoGuardou = !(await naPagina('app.guardar()')), v1 = await vagas();
    ok('sem memória para abrir: avisa e não grava por cima', naoGuardou && v0.every(Boolean) && v1.join() === v0.join() && (await recado()).startsWith('O mundo guardado não abriu'), JSON.stringify([v0, v1, await recado()]));
    await recarrega(); await naPagina('app.guardar()'); const v2 = await vagas(); await naPagina(`window.era = app.eco; {${falta}} 0`); await botao('Mundo anterior'); await espera(2500);
    ok('anterior que não abre: o mundo de agora continua e o anterior também', (await naPagina('app.eco === era')) && (await vagas())[1] === v2[1] && (await recado()).startsWith('A placa de vídeo não tem memória'), JSON.stringify([v2, await vagas(), await recado()]));
    // mundo guardado estragado: avisa, abre um novo e não trava
    await naPagina("caches.open('evo_sim_v2').then((c) => c.put('/atual.evo', new Response('lixo', { headers: { 'x-evo': '{\"n\":500,\"passo\":1,\"pop\":1}' } })))");
    await cdp('Page.navigate', { url: `${base}/vazio` }); await naPagina("caches.open('evo_sim_v2').then((c) => c.put('/atual.evo', new Response('lixo', { headers: { 'x-evo': '{}' } })))"); await cdp('Page.navigate', { url }); await espera(1000); await pronto();
    ok('mundo guardado estragado: avisa e abre um novo', (await naPagina('app.eco.pop')) > 0 && (await recado()).startsWith('Não consegui abrir'), await recado());
    await naPagina('app.guardar()'); const v3 = await vagas(); ok('o estragado dá lugar ao novo, sem apagar o anterior', v3[1] === v2[1] && Number(v3[0].split('}')[1]) > 1000, JSON.stringify([v2, v3]));
    consola.length = 0; // o aviso acima é esperado
    }
    if (args[0] !== 'mundo') {
    // link: leva a configuração; com mundo guardado, só oferece a troca
    {
      const abre = async (h) => { await cdp('Page.navigate', { url: 'about:blank' }); await cdp('Page.navigate', { url: url + h }); await espera(1000); for (let k = 0; k < 100 && !(await naPagina('!!window.app?.eco').catch(() => false)); k++) await espera(200); await espera(300); }, qual = () => naPagina("({ n: app.eco.n, m: app.eco.mutacao, sol: app.eco.b.sol, convite: !!document.querySelector('.convite'), hash: location.hash })");
      const limpa = async () => { await cdp('Page.navigate', { url: `${base}/vazio` }); await espera(500); await naPagina("caches.delete('evo_sim_v2')"); };
      await limpa(); await abre('#n=700&m=1.5&sol=0.5'); const l1 = await qual();
      ok('link sem mundo guardado começa por ele', l1.n === 700 && l1.m === 1.5 && l1.sol === 0.5 && !l1.convite && !l1.hash, JSON.stringify(l1));
      await naPagina("app.guardar().then(() => { window.colado = ''; navigator.clipboard.writeText = (v) => { colado = v; return Promise.resolve(); }; })"); await botao('Copiar link'); const colado = await naPagina('colado'); ok('copiar link', colado.endsWith('#n=700&m=1.5&sol=0.5'), colado);
      await abre('#n=1000&m=2'); const l2 = await qual(); await botao('Começar o do link'); await espera(2500); const l3 = await qual();
      ok('com mundo guardado, o link só troca quando a pessoa manda', l2.n === 700 && l2.convite && l3.n === 1000 && l3.sol === 1 && !l3.convite, JSON.stringify([l2, l3]));
      await limpa(); await abre('#n=-5&m=1e9&sol=%3Cb%3E'); const l4 = await qual(); await limpa(); await abre('#n=abc'); const l5 = await qual();
      ok('link com valores absurdos fica dentro dos limites', l4.n === 300 && l4.m === 3 && l4.sol === 1 && l5.n === 1000 && !l5.convite, JSON.stringify([l4, l5]));
    }
    // mexer no mundo, com o mouse
    await naPagina("app.selecionar(null); app.ritmo(0); document.querySelectorAll('aside:not(.ficha) summary').forEach((s) => { if (s.textContent !== 'Oficina de corpos' && !s.parentElement.open) s.click(); })"); await espera(300);
    const pedra = () => naPagina('app.eco.pedra.reduce((q, v) => q + (v < 191), 0)'), arrasta = async (tipo) => { await mouse('mousePressed', 400, 300, { button: tipo, buttons: tipo === 'left' ? 1 : 2 }); for (let k = 1; k <= 6; k++) { await mouse('mouseMoved', 400 + k * 50, 300 + k * 20, { button: tipo, buttons: tipo === 'left' ? 1 : 2 }); await espera(100); } await mouse('mouseReleased', 700, 420, { button: tipo, buttons: tipo === 'left' ? 1 : 2 }); await espera(500); };
    const [mx, my] = await naPagina('app.noMundo(400, 300)'), desvio = () => naPagina(`(() => { const [x, y] = app.naTela(${mx}, ${my}); return [x - 400, y - 300]; })()`), p0 = await pedra(); await botao('Pôr pedra'); await arrasta('left'); const p1 = await pedra();
    ok('arrastar põe pedra e não move o mapa', p1 > p0 + 20 && Math.hypot(...(await desvio())) < 3 && (await naPagina("!document.querySelector('.faixa').hidden")), JSON.stringify([p0, p1]));
    await arrasta('right'); ok('com o botão direito, move o mapa', Math.hypot(...(await desvio())) > 100 && (await pedra()) === p1);
    await botao('Tirar pedra'); for (let v = -2; v <= 2; v++) { const [dx, dy] = await desvio(); await mouse('mousePressed', 400 + dx, 300 + dy + v * 15); for (let k = 1; k <= 6; k++) await mouse('mouseMoved', 400 + dx + k * 50, 300 + dy + k * 20 + v * 15); await mouse('mouseReleased', 700 + dx, 420 + dy + v * 15); } await espera(300);
    ok('tirar pedra', (await pedra()) < p0 + (p1 - p0) * 0.4, String(await pedra()));
    // no toque: um dedo pinta, dois movem o mapa
    const toque = (type, ...pts) => cdp('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
    await cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 }); await botao('Pôr pedra'); const t0 = await pedra(), d0 = await desvio();
    await toque('touchStart', [500, 500]); await toque('touchStart', [500, 500], [600, 500]); for (let k = 1; k <= 5; k++) await toque('touchMove', [500 + 20 * k, 500], [600 + 20 * k, 500]); await toque('touchEnd'); await espera(200);
    const t1 = await pedra(), d1 = await desvio(); await toque('touchStart', [500, 600]); for (let k = 1; k <= 5; k++) await toque('touchMove', [500 + 25 * k, 600]); await toque('touchEnd'); await espera(200);
    ok('no toque, dois dedos movem o mapa e um dedo pinta', t1 === t0 && Math.abs(d1[0] - d0[0] - 100) < 30 && (await pedra()) > t1, JSON.stringify([t0, t1, await pedra(), d0, d1]));
    await cdp('Emulation.setTouchEmulationEnabled', { enabled: false });
    const comida = () => naPagina('app.eco.ler().then((l) => l.luz)'), c0 = await comida(); await botao('Plantar'); await arrasta('left'); ok('plantar pelo mapa', (await comida()) > c0);
    await tecla('Escape', 27); ok('Esc volta a só observar', (await naPagina('app.ferramenta')) === 'ver' && (await naPagina("document.querySelector('.faixa').hidden")));
    // cores
    const cores = (v) => naPagina(`(() => { const s = [...document.querySelectorAll('aside label')].find((l) => l.textContent.startsWith('Cor das criaturas')).querySelector('select'); s.value = '${v}'; s.onchange(); })()`), somaLegenda = () => naPagina("[...document.querySelectorAll('aside li[style] span')].reduce((q, s) => q + Number(s.textContent.replace(/\\D/g, '')), 0)");
    await cores('especie'); const s1 = await somaLegenda(); await cores('dieta'); const s2 = await somaLegenda(), vivas = await naPagina('app.eco.pop'); await espera(300);
    ok('cor por espécie e por dieta: a legenda conta todas as vivas', s1 === vivas && s2 === vivas && (await naPagina('!!app.tintas')), JSON.stringify([s1, s2, vivas]));
    await cores('natural'); ok('volta à cor natural', (await somaLegenda()) === 0 && !(await naPagina('!!app.tintas'))); await cores('especie');
    for (const [v, ponta] of [['idade', 'recém-nascida'], ['energia', 'faminta']]) { await cores(v); await espera(500); ok('cor por ' + v + ': legenda em faixa', await naPagina(`typeof app.tintas === 'function' && document.querySelector('.escala').innerText.includes('${ponta}') && !app.eco.b.erros.length`)); }
    await cores('especie');
    // guia, pausa, gráficos e história
    {
    const guia = () => naPagina("!document.querySelector('.guia').hidden"); const g0 = await guia(); await botao('Entendi'); const g1 = await guia(); await botao('Como funciona'); const g2 = await guia(); await botao('Entendi');
    ok('guia aparece na primeira visita, fecha e reabre', g0 && !g1 && g2 && !(await guia()));
    const andou = async () => { const a = await naPagina('app.eco.b.passo'); await espera(700); return (await naPagina('app.eco.b.passo')) - a; };
    await naPagina('app.ritmo(1)'); const a0 = await andou(); await botao('Pausar'); await espera(200); const a1 = await andou(); await naPagina('document.activeElement.blur()'); await tecla(' ', 32); const a2 = await andou(); await tecla(' ', 32); await espera(200); const a3 = await andou(); await tecla(' ', 32);
    ok('pausa pelo botão e pela barra de espaço', a0 > 5 && a1 === 0 && a2 > 5 && a3 === 0 && !(await naPagina('app.pausa')), JSON.stringify([a0, a1, a2, a3]));
    await naPagina('app.ritmo(20)'); for (let k = 0; k < 100 && (await naPagina('app.eco.serie.length')) < 5; k++) await espera(300); await naPagina('app.ritmo(0)'); await espera(400);
    await botao('Gráficos'); const linhas = await naPagina("document.querySelectorAll('.graficos .linha').length"), alvo = await naPagina("(() => { const r = document.querySelector('.grafico').getBoundingClientRect(); return [r.right - 12, r.y + 80]; })()"); await mouse('mouseMoved', ...alvo, { buttons: 0 }); await espera(200);
    const leu = await naPagina("document.querySelector('.leitura b').textContent"), certo = await naPagina('app.eco.serie.at(-1)[1].toLocaleString("pt-BR")'); await naPagina("document.querySelector('.graficos summary').click()"); await espera(200);
    ok('gráficos: linhas, leitura sob o mouse e tabela', linhas >= 1 && leu === certo && (await naPagina("document.querySelectorAll('.graficos td').length")) >= 6, JSON.stringify({ linhas, leu, certo })); await tecla('Escape', 27);
    await naPagina('app.selecionar(app.eco.lugares.reduce((m, s) => (s && (!m || s.geracao > m.geracao) ? s : m), null))'); await espera(500); const presos = await naPagina('app.eco.historia.genomas.size'); await botao('Ver a história', '.ficha'); await espera(1000);
    const p1 = await naPagina('app.replay.pos'); await espera(12500); const h1 = await naPagina("({ pos: app.replay.pos, n: app.replay.linha.length, diz: document.querySelector('.onde').textContent, g: app.escolhida.geracao, mudou: document.querySelector('.mudou').textContent, botao: document.querySelector('.historia .par button').textContent })");
    ok('a história vai da primeira ancestral até ela', h1.n === h1.g + 1 && h1.n > 1 && p1 > 0 && h1.pos === h1.n - 1 && h1.diz.startsWith('Geração ' + h1.g) && h1.botao === 'Tocar', JSON.stringify([p1, h1]));
    await tecla('Escape', 27); ok('fechar a história não prende memória', (await naPagina('app.eco.historia.genomas.size')) === presos && !(await naPagina("!!document.querySelector('.historia').open"))); await botao('Fechar', '.ficha');
    }
    // coleção
    await naPagina('app.selecionar(app.eco.lugares.find((s) => s))'); await espera(700); await botao('Guardar criatura', '.ficha');
    ok('guardar criatura', (await naPagina('app.colecao().length')) === 1); await botao('Fechar', '.ficha'); await espera(1500);
    ok('retrato na coleção', await naPagina("document.querySelector('.colecao canvas').getContext('2d').getImageData(40, 40, 80, 80).data.some((v, k) => k % 4 === 0 && v > 60)"));
    const nasc = await naPagina('app.eco.nascimentos'); await naPagina("document.querySelector('.criatura').click()"); await clique(650, 450);
    ok('soltar cinco num toque', (await naPagina('app.eco.nascimentos')) === nasc + 5, String(await naPagina('app.eco.nascimentos') - nasc));
    await botao('Parar', '.faixa'); await botao('Outro mundo'); await espera(2500); await naPagina('app.ritmo(0)');
    ok('a coleção vale no mundo novo', (await naPagina("document.querySelectorAll('.criatura').length")) === 1);
    const v0 = await naPagina('app.eco.pop'); await botao('Extinção em massa'); const armou = (await naPagina("document.querySelector('.perigo').textContent")).startsWith('Confirmar') && (await naPagina('app.eco.pop')) === v0; await naPagina("document.querySelector('.perigo').click(); app.ritmo(1)"); await espera(1500);
    ok('extinção pede confirmação e acontece', armou && (await naPagina('app.eco.mortes.desastre')) > v0 * 0.7, JSON.stringify([v0, await naPagina('app.eco.mortes.desastre')]));
    await naPagina("document.querySelector('.colecao li > button:last-child').click()"); ok('esquecer', (await naPagina('app.colecao().length')) === 0);
    // arquivo: salva de verdade no disco, troca de mundo e abre de volta
    const quem = "JSON.stringify([app.eco.b.passo, app.eco.pop, app.eco.nascimentos, app.eco.b.sol, app.eco.pedra.reduce((q, v) => q + v, 0), app.eco.lugares.filter((x) => x).map((x) => [x.id, app.eco.historia.especies[app.eco.historia.especie[x.id]].nome])])";
    const aviso = () => naPagina("document.querySelector('p[role=status]').textContent"), ate = async (inicio) => { for (let k = 0; k < 100 && !(await aviso()).startsWith(inicio); k++) await espera(100); return aviso(); };
    const escolhe = async (caminho) => { await naPagina("document.querySelector('p[role=status]').textContent = ''"); const { result } = await cdp('Runtime.evaluate', { expression: "document.querySelector('input[type=file]')" }); await cdp('DOM.setFileInputFiles', { files: [caminho], objectId: result.objectId }); };
    const pasta = join(perfil, 'baixados'); await cdp('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: pasta });
    await naPagina('app.ritmo(0); app.eco.pintar(30, 30, 5); app.eco.b.sol = 0.7'); await espera(800); const m0 = await naPagina(quem); await botao('Salvar mundo'); await ate('Arquivo');
    let arqs = []; for (let k = 0; k < 50 && !arqs.some((a) => a.endsWith('.evo')); k++) { await espera(100); arqs = (await readdir(pasta).catch(() => [])).filter((a) => a.endsWith('.evo')); }
    ok('salva o mundo num arquivo com data e idade', /^evo-sim-\d{4}-\d\d-\d\d-\d+min\.evo$/.test(arqs[0]), arqs.join());
    const salvo = join(pasta, arqs[0]); await botao('Outro mundo'); await espera(2500); await naPagina('app.ritmo(0)'); await espera(500); const m1 = await naPagina(quem);
    await escolhe(salvo); await ate('Mundo aberto'); const m2 = await naPagina(quem);
    ok('abre o arquivo e o mundo volta igual', m2 === m0 && m1 !== m0, `${await aviso()} ${m0.slice(0, 60)} ${m2.slice(0, 60)}`);
    const erros = consola.slice(), bytes = await readFile(salvo), ruins = [bytes.subarray(0, bytes.length >> 1), Buffer.from('isto não é um mundo'), Buffer.alloc(0)], ditos = [];
    for (const [k, b] of ruins.entries()) { const c = join(pasta, `ruim${k}`); await writeFile(c, b); await escolhe(c); ditos.push((await ate('Este arquivo')).startsWith('Este arquivo')); }
    ok('arquivo cortado, errado ou vazio: avisa e mantém o mundo', ditos.every(Boolean) && (await naPagina(quem)) === m2, JSON.stringify(ditos));
    consola.splice(0, consola.length, ...erros); // os avisos dos arquivos ruins são esperados
    await botao('Mundo anterior'); await espera(2500); ok('o mundo de antes do arquivo ficou como anterior', JSON.parse(await naPagina(quem))[5].map((x) => x[1]).join() === JSON.parse(m1)[5].map((x) => x[1]).join());
    // lembrete de cópia: aparece depois de muitas guardadas, some ao salvar, e a conta volta com o mundo
    const lembra = () => naPagina("!document.querySelector('.lembrete').hidden"), conta = () => naPagina("caches.open('evo_sim_v2').then((c) => c.match('/atual.evo')).then((r) => JSON.parse(r.headers.get('x-evo')).semCopia)");
    const cedo = await lembra(); await naPagina('(async () => { for (let k = 0; k < 41; k++) { app.eco.passar(1); await app.guardar(); } })()'); const tarde = await lembra(), n1 = await conta(); await botao('Salvar mundo', '.lembrete'); await espera(1500);
    ok('lembra de copiar o mundo para um arquivo, e para de lembrar depois da cópia', !cedo && tarde && n1 >= 40 && !(await lembra()) && (await conta()) === 0, JSON.stringify([cedo, tarde, n1, await conta()]));
    ok('sem erro no console', !consola.length, consola.slice(0, 3).join(' | '));
    }
  } else if (modo === 'mundo' && args[0] === 'evoluir') {
    const r = await chamar(evoluirMundo, +(args[1] ?? 1000), +(args[2] ?? 60), +(args[3] ?? 1));
    for (const { orgaos, ...l } of r.linhas) console.log(Object.entries(l).map((x) => x.join(' ')).join(' | '), '\n     ', orgaos);
    console.log('firmou (minuto):', JSON.stringify(r.firmou)); console.log(r.especies.join('\n')); console.log(r.erro ?? 'sem erro de GPU');
    if (args[4]) await writeFile(args[4], JSON.stringify(r.vivas));
  } else if (modo === 'mundo' && args[0] === 'falta') {
    const r = await chamar(faltar, JSON.parse(await readFile(args[1], "utf8")), +(args[2] ?? 6), args[3] ? args[3].split(',') : null); console.table(r);
  } else if (modo === 'mundo' && args[0] === 'olhos') console.table(await chamar(medirOlhos, args[1] ?? '', JSON.parse(args[2] ?? '{}')));
  else if (modo === 'mundo' && args[0] === 'caca') console.table(await chamar(medirCaca, +(args[1] ?? 250), JSON.parse(args[2] ?? '{}')));
  else if (modo === 'mundo' && args[0] === 'disputa') console.table(await chamar(disputar, 1000, +(args[1] ?? 8), JSON.parse(args[2])));
  else if (modo === 'mundo') {
    const r = await chamar(rodarMundo, +(args[1] ?? 1000), +(args[2] ?? 120));
    console.table(r.linhas); console.log(r.erro ?? 'sem erro de GPU', r.adulto);
  } else {
    await espera(+(args[2] ?? 5) * 1000);
    if (args[3]) { console.log(await naPagina(args[3])); await espera(1500); }
    await writeFile(args[0], Buffer.from((await cdp('Page.captureScreenshot')).data, 'base64'));
  }
  if (consola.length) console.log('console:', [...new Set(consola)].slice(0, 8).join('\n'));
} catch (e) { if (e) { console.error(e); process.exitCode = 1; } } finally {
  chrome.kill();
  await vite.close();
  await espera(500);
  await rm(perfil, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }).catch(() => {});
  process.exit(process.exitCode ?? 0);
}
