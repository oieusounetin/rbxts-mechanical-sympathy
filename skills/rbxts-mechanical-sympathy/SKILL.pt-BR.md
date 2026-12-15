# roblox-ts mechanical sympathy (pt-BR)

Tradução da [SKILL.md](SKILL.md) para leitura. O agente carrega a SKILL.md em inglês; se as duas divergirem, vale a em inglês.

Esta skill é a camada roblox-ts sobre o [luau-mechanical-sympathy](https://github.com/YuriYves/luau-mechanical-sympathy), do Yuri Yves. O método, o modelo de custo e o preditor `lms` são dele; esta skill acrescenta o que muda quando o código é escrito em TypeScript: o que o `rbxtsc` gera e quanto isso custa, um wrapper que roda o `lms` em arquivos roblox-ts, as solutions portadas para TypeScript e medidas contra os originais em Luau, e o `Bench` para o Studio em TypeScript.

A regra por baixo de tudo: o jogo roda o Luau que o `rbxtsc` escreve, não o TypeScript. Duas linhas que parecem iguais em TS podem virar Luau bem diferente. Quando um caminho quente importa, leia o Luau gerado (`lms-ts emit`) e meça.

## Setup

Rode `bash tools/setup.sh` uma vez. Ele clona o luau-mechanical-sympathy no commit fixado em `tools/upstream`, compila o `lms` ali (git, CMake, Ninja e um compilador C++17), instala os pacotes npm e compila o `lms-ts`. Se faltar alguma ferramenta, instale e avise o usuário do que instalou. `LMS` e `LMS_UPSTREAM` apontam para um build que já existe.

## Como trabalhar

Siga os sete passos da skill original (`tools/upstream/skills/luau-mechanical-sympathy/SKILL.md`): descobrir se o código é quente, questionar o design, depois o trabalho, depois dados e alocação, depois chamadas à engine, e só então instruções; medir a decisão. As referências dela trazem o custo da API da engine, do layout de dados, da VM e da CPU, e valem sem mudança, porque código roblox-ts é Luau quando roda.

O que muda em roblox-ts é o passo 6 e parte do passo 4, as instruções e alocações que o compilador acrescenta. O [rbxts-codegen.pt-BR.md](references/rbxts-codegen.pt-BR.md) lista essas mudanças com medições. Em código quente (milhares de iterações por frame):

1. Indexe os arrays quentes como `LuaArray<T>` a partir de 1 (`src/types/lua-array.d.ts`). Um array TS paga `+ 1` em todo índice não constante; só isso deixou as portas de 2 a 29% mais lentas que o Luau.
2. Conte com `$range(first, last, step)`. Um `for (let ...)` que conta para baixo, de passo em passo, ou até uma variável local, um parâmetro ou um campo vira um `while true` com uma flag (1,65 vez o custo).
3. Quando o índice não é necessário, itere com `for (const v of arr)`. Nada de `forEach`, `map` ou `reduce`: eles chamam uma closure por elemento.
4. Compare números de forma explícita (`n !== 0`, `n ?? d`). `if (n)` e `n || d` geram três comparações.
5. Use `const enum`, não `enum`.
6. Para matemática de vetores, use `vector.dot`, `vector.magnitude` e o resto da biblioteca `vector` em `Vector3` (`src/types/vector3-library.d.ts`), não `.Dot()`, `.Magnitude` ou `.Unit`. `.add`, `.sub`, `.mul` e `.div` não custam nada.
7. Não faça spread (`{ ...s }`, `[...a]`) por elemento ou por frame; mute o objeto.
8. `x // y` é comentário em TS. Escreva `x.idiv(y)`.
9. Nunca indexe um array TS com chaves de `ipairs` ou `pairs`: elas começam em 1 e o roblox-ts soma 1 de novo.

Fora do caminho quente, escreva TypeScript strict normal e idiomático. Nenhuma dessas regras vale um código menos legível onde ele roda poucas vezes por segundo.

## Solutions

`src/solutions/` tem as portas em TypeScript de todas as solutions do original: listas de atividade, consultas espaciais, molas amortecidas, time slicing, filas de prioridade, distâncias com sinal, joints, batch de mesh, snapshots de rede e um chunk de grama interativa. Todas rodam dentro do erro do modelo em relação ao original em Luau no `lms`:

| Solution | Ciclos TS / Luau |
| :-- | --: |
| sparse-set | 1,00 |
| spatial-grid | 1,05 |
| spring-bank | 1,00 |
| update-queue | 1,05 |
| influence-field | 1,04 |
| sdf | 0,96 |
| joint-wave | 1,00 |
| snapshot-codec | 1,00 |
| grass-chunk | 1,03 |

Antes de escrever uma dessas estruturas na mão, procure:
```
lms-ts solutions list [PALAVRAS...]    tudo, ou o que bate com todas as palavras
lms-ts solutions get ID --doc          quando usar, quando não usar, quanto custa
lms-ts solutions get ID --code         o módulo
lms-ts solutions versus ID             lms compare contra o benchmark Luau do original
lms-ts solutions check                 valida cada solution, roda o teste e o benchmark
```
Leia o `--doc` antes do `--code`: o "When not to use" costuma ser a resposta. Para usar um módulo num projeto, copie-o junto com as solutions que ele importa e os dois arquivos de `src/types/`, ajuste os imports relativos e adapte os nomes ao projeto. Os índices nas solutions são índices `LuaArray` a partir de 1, como nos originais em Luau; as docs dizem onde.

## Medindo

```
lms-ts score FILE.ts [--per N]     custo do Luau gerado, linhas mais quentes, alertas
lms-ts compare A.ts B.ts           veredito com confiança; um dos lados pode ser .luau
lms-ts emit FILE.ts                o Luau que o lms roda para FILE.ts
lms-ts bytecode|remarks|trace FILE.ts
lms-ts lms ARGS...                 o lms do original direto (flags, build, anchors, update)
```
O arquivo precisa executar a carga de trabalho, como no `lms` ("Writing a file lms can score", em `references/tools.md` do original). O `lms-ts` compila `src/` com o `rbxtsc`, copia a saída para `build/lms`, troca `TS.import` por `require` relativo ao arquivo e carrega o RuntimeLib real do roblox-ts (sem Promise), então o código é medido como vai para o jogo. Coloque os arquivos a medir dentro de `src/`. As linhas do relatório apontam para o Luau gerado.

No Studio, `src/tools/Bench.ts` é o `Bench` do original em TypeScript: `Bench.report(Bench.compare({ a: (count) => ..., b: (count) => ... }))`. Use-o para decidir vereditos `PROBABLY_FASTER` e `TIE`, código que mexe na engine, dados que saem do cache da CPU e código nativo.

## Limites

- Tudo que o `lms` não modela, isto também não modela: código nativo (`--!native`), cache da CPU, física, replicação e renderização ("Limits", em `references/tools.md` do original).
- Medido com roblox-ts 3.0.0. Outra versão do compilador pode gerar Luau diferente para o mesmo TS; o `lms-ts emit` mostra, e `lms-ts solutions check` mais `versus` medem tudo de novo.
- Os helpers do RuntimeLib (`TS.try`, `TS.instanceof`, generators, async) rodam no `lms-ts` mas não foram medidos aqui; Promise não está disponível no `lms`.
- Imports de pacotes em `node_modules` não funcionam no `lms-ts`; mantenha o código quente livre de pacotes, ou meça o Luau do pacote direto.

## Referências

- [rbxts-codegen.pt-BR.md](references/rbxts-codegen.pt-BR.md): o que o `rbxtsc` gera para cada construção e quanto custa, com os casos em `src/cases/`.
- No original, em `tools/upstream/skills/luau-mechanical-sympathy/`: `SKILL.md` (o método e os resultados que dependem de contexto), `METHODOLOGY.md` (como o modelo foi medido e como fazer benchmark) e `references/` (time, data, roblox, vm, cpu, optimizing, simulation, spatial, numeric, encoding, costs, tools).
