# evo-sim: documentação técnica
[![en](https://img.shields.io/badge/lang-en-red.svg)](TECHNICAL.md) [![pt-br](https://img.shields.io/badge/lang-pt--br-green.svg)](TECHNICAL.pt-br.md)

[Voltar ao README](../README.pt-br.md)

## Requisitos

- Node 22 ou mais novo.
- Chrome, para os testes. Defina `CHROME` se ele não estiver na pasta padrão do Windows.
- Navegador com WebGPU. Não há motor reserva.

## Rodar, testar e compilar

```bash
npm install
npm run dev
npm test         # corpos e mundo, em Chrome sem janela (alguns minutos)
npm run build    # gera dist/
```

Outras conferências, todas sem abrir janela. São independentes: dá para rodar várias ao mesmo tempo.

| Comando | O que faz |
|---|---|
| `node testar.mjs tela` | Usa a página com mouse e teclado: ficha, árvores, guardar, oficina, inglês, ferramentas, coleção e arquivo |
| `node testar.mjs mundo 7` | Uma parte só das regras do mundo, de 0 a 8 |
| `node testar.mjs mundo medir 1000` | Milissegundos por quadro; some `integrada` para a placa integrada |
| `node testar.mjs mundo escala 300000` | Tempo de cada etapa na placa, da CPU e do desenho num mundo grande |
| `node testar.mjs mundo enorme 300000` | Energia, guardar e abrir num mundo grande |
| `node testar.mjs tela aguentar 300000 60` | O jogo inteiro num mundo grande: quadros por segundo, pausas, velocidade e memória |
| `node testar.mjs mundo evoluir` | Deixa evoluir e conta que órgãos surgiram |
| `node testar.mjs mundo falta arquivo` | Tira um órgão de metade das sobreviventes e vê se faz falta |

## Estrutura

O código e os comentários estão em português.

| Arquivo | O que tem |
|---|---|
| `src/app.ts` | A página: laço, câmera, painel, ficha, guardar, oficina |
| `src/corpo.ts`, `src/corpoGpu.ts` | Genes, mutação e gasto; física dos corpos (WGSL) |
| `src/eco.ts` | O mundo: comida, sentidos, digestão, ataque, nascimento e morte (WGSL e CPU), retrato para guardar |
| `src/memoria.ts` | Genomas em blocos binários, lugares vagos, áreas que crescem |
| `src/cerebro.ts` | Sentidos, ações, mutação das ligações |
| `src/historia.ts` | Registro de todos os indivíduos e das espécies |
| `src/peleGpu.ts`, `src/cenaGpu.ts`, `src/retrato.ts` | Desenho dos corpos, do cenário e dos retratos |
| `src/arvores.ts`, `src/ficha.ts`, `src/ui.ts` | Árvores, diagrama do cérebro, peças da interface |
| `src/cores.ts` | Cor por espécie, dieta, idade ou energia (as duas últimas calculadas na placa), e a legenda |
| `src/graficos.ts`, `src/replay.ts` | Gráficos no tempo; história de uma linhagem, num corpo que se transforma |
| `src/guarda.ts`, `src/colecao.ts` | Mundo e criaturas guardados no navegador |
| `src/guia.ts` | Guia e suporte na tela, com os custos lidos do próprio código |
| `src/idioma.ts` | Português e inglês |
| `testar.mjs` | Todos os testes e medições |

## Como funciona

- **Quem faz o quê:** a GPU cuida de física, sentidos, cérebro, comida, caça, crescimento e morte. A cada 20 passos ou mais a CPU recebe só as novidades (quem morreu, quem pode parir e os totais de comida) e faz nascimentos, mutação e espécies.
- **Corpo:** coluna de 1 a 12 nós e até 4 pares de membros. O mesmo membro vira perna, folha, tentáculo ou pinça, conforme os genes. Eles também mudam o plano do corpo: de 2 a 8 braços em volta (`roda`), membro que nasce de outro membro (`galho`) e coluna que se fecha em aro (`enrola`). Mudança de plano é rara.
- **Braços e pele verde:** a ponta de cada braço também colhe comida. A pele verde tira energia da luz, menos na sombra das vizinhas e enquanto a criatura nada.
- **Corpo comprido:** desliza melhor na água, digere mais depressa, aproveita mais folha e absorve comida pela pele mole de cada segmento. Escama e carapaça impedem a absorção.
- **O órgão transmite, o cérebro interpreta:** o olho informa até seis cores e o movimento, cada um com o lado; o nariz, um cheiro por alimento; o ouvido, ruído e voz. Nenhum órgão sabe o que é comida, parente ou perigo. Olho simples borra tudo numa média com três cores largas; o complexo vê mais longe, separa os objetos e acrescenta amarelo, ciano e magenta.
- **Cérebro:** 41 sentidos, 6 ações e quantos neurônios internos e ligações a evolução criar. Não há limite de tamanho, só um custo proporcional a ele. Todos os cérebros dividem uma área na placa, que cresce quando enche; o único teto é a memória da placa. Começa com 3 ligações.
- **Custo dos órgãos:** o desenvolvimento é uma escala contínua, sem níveis. Cada passo custa mais que o anterior, para manter e para construir.
- **Energia:** sempre inteira. Entra só pela luz e sai só como calor, então a conta pode ser conferida com erro zero.
- **Caça:** a mordida leva carne e a parte da energia guardada que estava nela. Qualquer uma morde, mas fraco; mandíbula e bico deixam a mordida até dez vezes mais forte, e pele grossa a divide. Quem está ferida fica lenta até a ferida fechar. Ferida que fica sem energia conta como morta por caça.
- **Espécie:** uma criatura começa outra quando a distância genética até a referência da sua espécie passa de 1,1.
- **Mundo grande:** até 300 mil lugares pelo painel; o mundo cresce junto, com a mesma densidade. Todas as criaturas têm a simulação completa, dentro ou fora da tela. Se a placa não dá conta da velocidade pedida, o mundo anda mais devagar, em vez de travar, e a velocidade aparece na tela. Criatura com menos de 3 pontos de alcance na tela é desenhada por um caminho mais curto; há até 16.384 desenhos completos ao mesmo tempo.
- **Gráficos:** a cada 10 segundos de mundo fica uma amostra com vivas, mortes por causa e órgãos. São no máximo 240 amostras, que vão junto com o mundo guardado; passou disso, metade sai.
- **Link:** `#n=…&m=…&sol=…` leva tamanho, mutações e luz, não a história. Quem já tem um mundo guardado só recebe a oferta de trocar.
- **Guardar:** a cada 30 segundos (em mundo grande, 20 vezes o tempo que a gravação leva: 2 a 4 minutos com 300 mil lugares), ao esconder a aba e antes de trocar de mundo. São duas vagas, atual e anterior, no Cache Storage. Só uma aba por vez grava. Se não der para guardar o mundo da tela, trocar de mundo avisa e só acontece se a pessoa repetir. Um mundo guardado ilegível dá lugar ao novo sem apagar o anterior; se ele só não abriu naquela hora, por falta de memória, o mundo que fica na tela não é gravado por cima. Quem a placa já deu por morta quando o mundo foi guardado tem a morte registrada ao abrir. O mundo volta igual, mas o futuro pode ser diferente. O arquivo `.evo` tem o mesmo conteúdo, comprimido com gzip, sem a coleção de criaturas; se estiver estragado, o mundo atual continua aberto. A página pede ao navegador armazenamento permanente, que ele pode negar, e depois de uns 20 minutos rodando sem cópia em arquivo lembra de salvar uma.
- **Pedra:** um campo de distância sobre o mundo, de 256 × 256 pontos ou mais, conforme o tamanho. Empurra os corpos para fora, tapa a vista e apaga a comida soterrada; som e cheiro passam.
- **Intervenções:** comida plantada e criatura solta entram na conta como luz. Na extinção, os corpos viram carne.
- **Placa lenta:** a página desenha com menos pontos até passar de 30 quadros por segundo.

## Validação

`npm test` confere, entre outros: a energia fecha com sobra zero, mesmo entre 900 corpos quaisquer se atacando; nenhum corpo explode em 10 mil passos; o mundo se sustenta por 15 minutos; e um mundo guardado abre igual.

Tempo por quadro com o mapa inteiro na tela e cerca de mil criaturas vivas: 3 a 4 ms na placa NVIDIA de teste e 7 a 9 ms numa Intel integrada, com até 3 mil lugares.

Com 300 mil lugares e cerca de 88 mil criaturas complexas vivas, numa RTX 3050 de notebook, por 10 minutos com painel, ficha e gravação: 36 a 39 quadros por segundo, maior pausa de 83 ms e mundo entre 0,42 e 0,64 da velocidade normal. Na Intel integrada, um passo desse mundo leva 63 ms, contra 18 ms na RTX 3050.

O jogo inteiro na Intel integrada, por um minuto: 27 a 37 quadros por segundo com 100 mil lugares (30 mil vivas, mundo entre 0,14 e 0,6 da velocidade normal) e 9 a 29 com 300 mil (90 mil vivas, 0,03 a 0,1). Acima do limite do painel, 600 mil lugares com cerca de 179 mil vivas rodaram 5 minutos na RTX 3050 a 31 a 36 quadros por segundo, maior pausa de 200 ms e mundo entre 0,11 e 0,34.

Os testes da página passam no Chrome e no Edge, no Windows. Passaram também no Firefox 162, sem janela, com o ajuste `dom.webgpu.allow-in-parent`; em janela normal, sem ajuste, o jogo rodou a 60 quadros por segundo com 8 mil vivas (20 mil lugares) e a 36 a 40 com 26 mil (100 mil lugares). Não testado: Safari, Linux e celular real.

## Publicar

Cada envio para `main` confere a física dos corpos, compila e publica no GitHub Pages (`.github/workflows/deploy.yml`). O GitHub não tem placa de vídeo: lá o desenho não funciona e o teste do mundo é lento demais. Por isso, rode `npm test` na sua máquina antes de enviar.

## Licenças de dependências

Nenhuma biblioteca vai para o site. Os pacotes são só ferramentas de build.
