# roblox-ts Mechanical Sympathy

[English](README.md)

Uma skill para agentes que escrevem roblox-ts. Ela ensina o agente a decidir quando vale a pena deixar um código roblox-ts mais rápido, qual mudança vai ajudar e quanta confiança ter no resultado, medindo o Luau que o `rbxtsc` gera.

É uma camada sobre o [luau-mechanical-sympathy](https://github.com/YuriYves/luau-mechanical-sympathy), do Yuri Yves, que fornece o método, o modelo de custo calibrado no Roblox Studio e o preditor `lms`. Este repositório acrescenta o que muda quando o código é TypeScript.

Os caminhos ficam dentro de `skills/rbxts-mechanical-sympathy/`.

| Caminho | O que é |
| :-- | :-- |
| `SKILL.md` | O ponto de entrada: o método do original mais as regras para código roblox-ts quente |
| `references/rbxts-codegen.md` | O que o `rbxtsc` gera para cada construção e quanto custa, cada afirmação medida |
| `src/solutions/` | Todas as solutions do original portadas para TypeScript strict, com testes, benchmarks e docs, cada uma dentro do erro do modelo em relação ao Luau original |
| `src/types/` | `LuaArray<T>` (arrays indexados a partir de 1, sem o `+ 1` do roblox-ts) e a biblioteca `vector` tipada para `Vector3` |
| `src/cases/` | Os pares de arquivos por trás de cada número em `rbxts-codegen.md` |
| `src/tools/Bench.ts` | O benchmark do original para o Studio, em TypeScript |
| `tools/lms-ts` | Roda o `lms` em arquivos roblox-ts: compila, reescreve os imports e carrega o RuntimeLib real |

## O que foi encontrado

Portadas do jeito ingênuo, com arrays TS, as solutions custaram de 2 a 29% a mais que os originais em Luau no `lms`. Quase tudo vinha de uma instrução: o roblox-ts escreve `arr[i + 1]` para cada `arr[i]`. Tipar os arrays quentes como index signature (`LuaArray<T>`) faz o roblox-ts indexar sem mexer no índice, e todas as portas passaram a ficar dentro do erro do modelo (0,96 a 1,05).

Outros resultados medidos, de `references/rbxts-codegen.md`:

- Loops `for (let ...)` que contam para baixo, de passo em passo, ou até uma variável local ou um campo viram um `while true` com uma flag: 1,65 vez o custo de `$range`.
- `if (n)` num número gera três comparações: `n !== 0` foi 1,43 vez mais rápido.
- `const enum` foi 1,37 vez mais rápido que `enum` num loop sobre estados.
- `vector.dot` e `vector.magnitude` foram 2,8 vezes mais rápidos que `.Dot()` e `.Magnitude`.
- `x // 1` é comentário em TypeScript e compila para `x` sem erro nenhum; `x.idiv(1)` é o `//` do Luau.
- No roblox-ts 3.0.0, as macros aritméticas do tipo `vector` compilam para chamadas de método que quebram em runtime.

## Instalação

Copie `skills/rbxts-mechanical-sympathy` para a pasta de skills do seu agente e rode `bash tools/setup.sh` dentro dela uma vez. O script clona o luau-mechanical-sympathy no commit contra o qual as portas foram medidas, compila o `lms` (git, CMake, Ninja e um compilador C++17) e instala os pacotes npm (Node.js 18+).

```
tools/lms-ts/lms-ts score src/solutions/spring-bank/bench.ts --per 60
tools/lms-ts/lms-ts compare A.ts B.ts
tools/lms-ts/lms-ts emit src/solutions/sdf/Sdf.ts
tools/lms-ts/lms-ts solutions list
tools/lms-ts/lms-ts solutions check
```

## Limites

Tudo que o modelo do original não cobre, este também não cobre: código nativo, cache da CPU, física, replicação. Os custos são previsões para a máquina de calibração do original; confirme as decisões apertadas no Studio com o `Bench.ts`. Medido com roblox-ts 3.0.0 e Luau 0.750.

## Créditos e licença

O método, o modelo de custo, o `lms`, o `Bench` e o design e os textos das solutions vêm do [luau-mechanical-sympathy](https://github.com/YuriYves/luau-mechanical-sympathy), © 2026 Yuri Yves, MIT. As seções "When to use" e "When not to use" e as medições de custo do original em cada `SOLUTION.md` são dele. As portas em TypeScript, o `lms-ts`, as declarações de tipo e o `rbxts-codegen.md` são deste repositório. MIT, veja [LICENSE](LICENSE).
