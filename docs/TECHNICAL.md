# evo-sim: technical documentation
[![en](https://img.shields.io/badge/lang-en-red.svg)](TECHNICAL.md) [![pt-br](https://img.shields.io/badge/lang-pt--br-green.svg)](TECHNICAL.pt-br.md)

[Back to README](../README.md)

## Requirements

- Node 22 or newer.
- Chrome, for the tests. Set `CHROME` if it is not in the default Windows folder.
- A browser with WebGPU. There is no fallback engine.

## Run, test and build

```bash
npm install
npm run dev
npm test         # bodies and world, in headless Chrome (a few minutes)
npm run build    # writes dist/
```

Other checks, none of which opens a window. They are independent: you can run several at once.

| Command | What it does |
|---|---|
| `node testar.mjs tela` | Uses the page with mouse and keyboard: creature card, trees, saving, workshop, English, tools, collection and file |
| `node testar.mjs mundo 7` | A single part of the world rules, 0 to 8 |
| `node testar.mjs mundo medir 1000` | Milliseconds per frame; add `integrada` for the integrated card |
| `node testar.mjs mundo escala 300000` | Time of each GPU stage, of the CPU and of drawing in a large world |
| `node testar.mjs mundo enorme 300000` | Energy, saving and opening in a large world |
| `node testar.mjs tela aguentar 300000 60` | The whole game in a large world: frame rate, pauses, speed and memory |
| `node testar.mjs mundo evoluir` | Lets a world evolve and counts which organs appeared |
| `node testar.mjs mundo falta file` | Removes an organ from half the survivors and checks whether it is missed |

## Structure

Code and comments are in Portuguese.

| File | What is in it |
|---|---|
| `src/app.ts` | The page: loop, camera, panel, creature card, saving, workshop |
| `src/corpo.ts`, `src/corpoGpu.ts` | Genes, mutation and energy use; body physics (WGSL) |
| `src/eco.ts` | The world: food, senses, digestion, attack, birth and death (WGSL and CPU), snapshot for saving |
| `src/memoria.ts` | Genomes in binary blocks, free slots, areas that grow |
| `src/cerebro.ts` | Senses, actions, mutation of links |
| `src/historia.ts` | Record of every individual and of the species |
| `src/peleGpu.ts`, `src/cenaGpu.ts`, `src/retrato.ts` | Drawing of bodies, scenery and portraits |
| `src/arvores.ts`, `src/ficha.ts`, `src/ui.ts` | Trees, brain diagram, interface parts |
| `src/cores.ts` | Color by species, diet, age or energy (the last two computed on the GPU), and its legend |
| `src/graficos.ts`, `src/replay.ts` | Charts over time; the story of a lineage, in one body that transforms |
| `src/guarda.ts`, `src/colecao.ts` | World and creatures saved in the browser |
| `src/guia.ts` | On-screen guide and support, with costs read from the code itself |
| `src/idioma.ts` | Portuguese and English |
| `testar.mjs` | All tests and measurements |

## How it works

- **Who does what:** the GPU handles physics, senses, brain, food, hunting, growth and death. Every 20 steps or more the CPU receives only the news (who died, who can give birth and the food totals) and handles births, mutation and species.
- **Body:** a spine of 1 to 12 nodes and up to 4 pairs of limbs. The same limb becomes a leg, leaf, tentacle or claw, depending on the genes. Genes also change the body plan: 2 to 8 arms in a ring (`roda`), a limb that grows from another limb (`galho`) and a spine that closes into a hoop (`enrola`). Plan changes are rare.
- **Arms and green skin:** the tip of each arm also gathers food. Green skin takes energy from light, less so in the shade of neighbors and while the creature swims.
- **Long body:** it glides better in water, digests faster, gets more out of leaves and absorbs food through the soft skin of each segment. Scales and shell prevent absorption.
- **Organs transmit, the brain interprets:** an eye reports up to six colors and motion, each with a side; a nose reports one smell per food; an ear reports noise and voice. No organ knows what is edible, kin or dangerous. A simple eye blurs everything into an average with three broad colors; a complex one sees farther, separates objects and adds yellow, cyan and magenta.
- **Brain:** 41 senses, 6 actions and as many inner neurons and links as evolution grows. There is no size limit, only a cost proportional to size. All brains share one area in the GPU, which grows when it fills up; the only ceiling is the card's memory. It starts with 3 links.
- **Cost of organs:** development is a continuous scale, with no levels. Each step costs more than the one before, both to keep and to build.
- **Energy:** always an integer. It enters only as light and leaves only as heat, so the balance can be checked with zero error.
- **Hunting:** a bite takes flesh and the share of stored energy that was in it. Anyone can bite, but weakly; jaws and beak make it up to ten times stronger, and thick skin divides it. A wounded creature slows down until the wound closes. A wounded creature that runs out of energy counts as killed by hunting.
- **Species:** a creature starts a new one when its genetic distance to its species reference exceeds 1.1.
- **Large world:** up to 300,000 slots from the panel; the world grows with them, at the same density. Every creature gets the full simulation, on or off screen. If the card cannot keep up with the requested speed, the world runs slower instead of freezing, and the speed shows on screen. A creature reaching less than 3 pixels on screen is drawn through a shorter path; up to 16,384 full drawings fit at once.
- **Charts:** every 10 seconds of world time a sample keeps the living, deaths by cause and organs. At most 240 samples, stored with the saved world; past that, half are dropped.
- **Link:** `#n=…&m=…&sol=…` carries size, mutations and light, not the story. Whoever already has a saved world only gets an offer to switch.
- **Saving:** every 30 seconds (in a large world, 20 times as long as saving takes: 2 to 4 minutes with 300,000 slots), when the tab is hidden and before changing worlds. There are two slots, current and previous, in Cache Storage. Only one tab writes at a time. If the world on screen cannot be saved, changing worlds warns first and only happens if the person repeats it. An unreadable saved world gives way to the new one without erasing the previous one; if it merely failed to open at that moment, for lack of memory, the world shown instead is not saved over it. Creatures the GPU already counted as dead when the world was saved have their death recorded on opening. The world comes back identical, but its future may differ. The `.evo` file holds the same content, compressed with gzip, without the creature collection; if it is damaged, the current world stays open. The page asks the browser for persistent storage, which it may refuse, and after about 20 minutes of running without a file copy it reminds you to save one.
- **Rock:** a distance field over the world, of 256 × 256 points or more depending on its size. It pushes bodies out, blocks sight and dissolves buried food; sound and smell pass.
- **Interventions:** planted food and released creatures enter the balance as light. In an extinction, bodies become meat.
- **Slow card:** the page draws fewer pixels until it passes 30 frames per second.

## Validation

`npm test` checks, among others: energy balances with zero error, even among 900 arbitrary bodies attacking each other; no body explodes in 10,000 steps; the world sustains itself for 15 minutes; and a saved world opens identical.

Frame time with the whole map on screen and about a thousand living creatures: 3 to 4 ms on the NVIDIA test card and 7 to 9 ms on an integrated Intel, with up to 3,000 slots.

With 300,000 slots and about 88,000 complex creatures alive, on a laptop RTX 3050, for 10 minutes with panel, creature card and saving on: 36 to 39 frames per second, longest pause of 83 ms and the world at 0.42 to 0.64 of normal speed. On the integrated Intel, one step of that world takes 63 ms, against 18 ms on the RTX 3050.

The whole game on the integrated Intel, for one minute: 27 to 37 frames per second with 100,000 slots (30,000 alive, world at 0.14 to 0.6 of normal speed), and 9 to 29 with 300,000 (90,000 alive, 0.03 to 0.1). Above the panel's limit, 600,000 slots with about 179,000 alive ran for 5 minutes on the RTX 3050 at 31 to 36 frames per second, longest pause of 200 ms and the world at 0.11 to 0.34.

The page tests pass in Chrome and Edge, on Windows. They also passed in Firefox 162, headless, with the `dom.webgpu.allow-in-parent` setting; in a normal window, with no setting, the game ran at 60 frames per second with 8,000 alive (20,000 slots) and at 36 to 40 with 26,000 (100,000 slots). Not tested: Safari, Linux and real phones.

## Publishing

Every push to `main` checks the physics of the bodies, builds and publishes to GitHub Pages (`.github/workflows/deploy.yml`). GitHub has no graphics card: drawing does not work and the world test is too slow there, so run `npm test` on your machine before pushing.

## Dependency licenses

No library ships with the site. The packages are build tools only.
