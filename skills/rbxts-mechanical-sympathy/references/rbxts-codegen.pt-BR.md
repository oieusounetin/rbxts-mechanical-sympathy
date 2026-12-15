# O que o roblox-ts gera, e quanto custa

Tradução de [rbxts-codegen.md](rbxts-codegen.md). Se as duas divergirem, vale a em inglês.

O `lms` mede bytecode Luau, então para código roblox-ts a pergunta é sempre: que Luau o `rbxtsc` escreve para esta linha? O `lms-ts emit FILE.ts` mostra. Este arquivo lista as construções cuja saída muda o custo em código quente, com uma medição para cada uma.

Todos os números vêm do `lms-ts compare` nos pares de arquivos em `src/cases/` (roblox-ts 3.0.0, Luau 0.750, interpretador, a máquina de calibração do original). "B/A" é a razão de ciclos da segunda versão pela primeira; abaixo de 1, a segunda é mais rápida. As medições da API da engine vêm da skill original. Para rodar de novo:
```
lms-ts compare src/cases/loop/range.ts src/cases/loop/forOf.ts
```

## Resumo

| Construção em código quente | Luau gerado | Use no lugar | B/A |
| :-- | :-- | :-- | --: |
| `arr[i]` num array TS | `arr[i + 1]` | `LuaArray<T>` indexado a partir de 1 | 0,83 |
| `for (let ...)` para baixo, de passo em passo, ou até uma local, parâmetro ou campo | `while true` com uma flag | `for (const i of $range(a, b, step))` | 0,60 |
| Loop `$range` que só lê `arr[i]` | loop numérico + `arr[i + 1]` | `for (const v of arr)` | 0,62 |
| `arr.forEach(fn)` | uma chamada de closure por elemento | `for (const v of arr)` | 0,78 |
| `if (n)`, `n \|\| d` num número | `n ~= 0 and n == n and n` | `n !== 0`, `n ?? d` | 0,70 |
| `enum` | uma leitura de tabela por uso | `const enum` (um literal) | 0,73 |
| `{ ...state, x }` por atualização | `table.clone` + `setmetatable` | mutar o campo | 0,05 |
| `v.Dot(w)`, `v.Magnitude` | chamada de método pelo metatable do vetor | aritmética com `X`/`Y`/`Z` | 0,73 |
| Aritmética com `X`/`Y`/`Z` | 3 leituras de campo por vetor | `vector.dot`, `vector.magnitude` (builtins) | 0,49 |
| `arr.push(v)` | `table.insert(arr, v)` | tanto faz | 0,97 (empate) |
| `arr.map(fn)` | loop com chamada de closure, tabela nova | loop para um `table.create` | 1,04 (empate) |
| `class` com `new` e métodos | metatable, `new(...)` + `constructor` | tanto faz | 0,85 (empate, ruído do GC ±55 a 114%) |

Não medido aqui, e vale checar com `lms-ts compare` antes de usar num loop quente: `try`/`catch` (`TS.try`), `instanceof` em classes (`TS.instanceof`), generators, `async` e Promise.

## Indexação de array: o +1

Arrays TS começam em 0 e tabelas Luau em 1, então o roblox-ts escreve `arr[i + 1]` para todo `arr[i]` cujo índice não é constante. É um `ADDK` por acesso, cerca de 1 ciclo, e isso soma: as solutions desta skill, portadas com arrays TS, custaram de 2 a 29% a mais que os originais em Luau (spring-bank 20%, update-queue 24%, influence-field 29%), quase tudo nessas somas.

Um tipo com index signature não é array, então o roblox-ts indexa sem mexer:
```ts
// src/types/lua-array.d.ts
type LuaArray<T> = { [index: number]: T };
type ReadonlyLuaArray<T> = { readonly [index: number]: T };

const speed: LuaArray<number> = table.create(n, 0); // qualquer T[] é atribuível; nada de cast
for (const i of $range(1, n)) speed[i] *= 0.9;      // gera: speed[i] *= 0.9
```
Com ele, todas as solutions aqui rodam dentro do erro do modelo em relação ao original em Luau (veja a tabela na SKILL.md).

O preço é uma segunda convenção. Um `LuaArray` é indexado a partir de 1, não tem `.size()`, nem `for...of`, nem métodos de array, então a contagem fica numa variável. Mantenha as duas convenções separadas: um id que é índice de `LuaArray` (a partir de 1) nunca deve indexar um array TS. Quando uma tabela também precisa ir para a engine como array (`EditableMesh:BatchSetValues`), mantenha-a como `T[]` e indexe no loop por uma view `LuaArray` da mesma tabela:
```ts
const tips: Vector3[] = table.create(n, Vector3.zero);
const tipView: LuaArray<Vector3> = tips; // mesma tabela
for (const i of $range(1, n)) tipView[i] = rest[i].add(bend[i]);
mesh.BatchSetValues(ids, tips);
```

Use `LuaArray` só no caminho quente: um loop que roda milhares de vezes por frame. Em todo o resto, um array TS é mais claro e o `+ 1` não importa.

`ipairs` e `pairs` num array TS são uma armadilha de correção, não de velocidade: devolvem as chaves do Luau (a partir de 1) tipadas como `number`, e indexar um array TS com elas soma 1 de novo.
```ts
for (const [i, v] of ipairs(a)) b[i] = v; // gera b[i + 1] = v: erro de um
```

`Map<number, T>` e `Set<number>` também indexam direto (`m.get(k)` é `m[k]`), mas `get` devolve `T | undefined`, então cada leitura precisa de uma checagem. Prefira `LuaArray` para chaves inteiras densas.

## Loops

O roblox-ts 3.0.0 só transforma `for (let ...)` num loop numérico do Luau quando ele conta de um em um para cima (`i++`) até uma constante do módulo ou até `arr.size()` (que ele então lê uma vez só, mesmo se o corpo mudar o array). Todo o resto, incluindo um limite guardado num parâmetro, numa local (mesmo `const`) ou num campo como `this.count`, um loop decrescente e um passo, vira:
```lua
local i = n - 1
local _shouldIncrement = false
while true do
	if _shouldIncrement then i -= 1 else _shouldIncrement = true end
	if not (i >= 0) then break end
	-- corpo
end
```
que custou 1,65 vez a versão com `$range` em `src/cases/loop`. `$range(first, last, step)` sempre vira `for i = first, last, step`, com os limites avaliados uma vez, então use-o em todo loop contado de código quente.

Quando o índice não é necessário, `for (const v of arr)` gera a iteração generalizada do Luau (`for _, v in arr`) e não faz conta nenhuma com índice: 1,6 vez mais rápido que `$range` com `arr[i]` num array cheio. Ele visita `1 .. #arr`, então serve para arrays TS que guardam exatamente os seus membros (um array compacto no estilo `SparseSet`, mantido com `unorderedRemove`, ou uma lista refeita a cada frame).

`forEach`, `map`, `filter` e `reduce` chamam uma closure por elemento. Um loop é 28% mais rápido que `forEach`; `map` e um loop escrito à mão para um `table.create` empatam, porque os dois alocam o resultado.

## Números e condições

Os números falsy em TS são `0` e `NaN`, que o Luau não trata como falso, então `if (n)` e `n || d` num número geram três comparações (`n ~= 0 and n == n and n`). Escreva a comparação que você quer dizer: `n !== 0`, `n > 0`, ou `n ?? d` para um valor que pode faltar (uma checagem de `nil`). `t[i] ?? 0` num elemento tipado `number` passa no type checker e compila para uma checagem de `nil`, o equivalente do `t[i] or 0` do Luau (um `if` no lugar do `or`; dentro do erro do modelo nas solutions daqui).

`x // y` não existe em TS: `//` começa um comentário, então `x // 1` compila para `x` sem erro nenhum. `x.idiv(y)` gera o `//` do Luau; `math.floor(x / y)` é a alternativa (o original mediu que `math.floor` ganha dentro de loops com outras contas).

`enum` compila para uma tabela com mapa reverso, lida a cada uso; `const enum` coloca o número direto. Um loop comparando estados foi 37% mais rápido com `const enum`.

## Vetores

As macros aritméticas de `Vector3` (`a.add(b)`, `.sub`, `.mul`, `.div`) compilam para operadores do Luau no tipo vetor nativo: de graça. Os membros não: `.Magnitude`, `.Unit` e `.Dot()` passam pelo metatable do vetor (o lms marca como `vector_member`). Em 100.000 vetores, aritmética com `X`/`Y`/`Z` foi 1,37 vez mais rápida que `.Dot()` mais `.Magnitude`, e os builtins da biblioteca `vector` foram 2 vezes mais rápidos que a aritmética.

O `@rbxts/types` declara a biblioteca `vector` só para o seu próprio tipo nominal `vector`, e o roblox-ts 3.0.0 não compila as macros de operador nesse tipo: `p.sub(c)` num `vector` gera `p:sub(c)` e quebra em runtime com "attempt to call missing method 'sub' of vector". Então mantenha `Vector3` em todo lugar e adicione `src/types/vector3-library.d.ts`, que declara as mesmas funções da biblioteca para `Vector3`. No Roblox, `Vector3` é o tipo vetor nativo, então `vector.dot(a, b)` em dois `Vector3` é válido e compila para um builtin; nada de cast.

## Alocação

`{ ...state, health }` compila para `table.clone(state)` e `setmetatable(copy, nil)`: uma alocação por atualização. Numa atualização aplicada 200.000 vezes, custou cerca de 19 vezes mais que mutar o campo. Atualização imutável é para estado de UI e eventos, não para simulação por entidade.

`[...arr]` é uma tabela nova e um `table.move`. Desestruturar um `LuaTuple` (`const [a, b] = f()` com `f` devolvendo `$tuple(a, b)`) compila para retorno múltiplo, sem tabela; desestruturar um array literal ou um objeto lê campos de uma tabela de verdade.

## Classes e módulos

Uma classe compila para um metatable, `X.new(...)` com varargs e uma chamada de `constructor`. Métodos compilam para `self:method()` (um `NAMECALL`, igual ao Luau escrito à mão com `__index`). Classe contra objeto simples mais função empatou dentro do ruído do GC em `src/cases/class`; escolha pelo design.

`export` produz uma tabela de módulo e `import` uma chamada de `TS.import` no carregamento, não a cada chamada. Declarações `function` no nível do módulo continuam `local function`, então o compilador do Luau pode fazer inline delas dentro do arquivo em `-O2`, como faz com Luau escrito à mão.

Nomes que o compilador reserva (`next`, entre outros) não compilam; troque o nome.
