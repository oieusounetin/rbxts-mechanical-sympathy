# What roblox-ts emits, and what it costs

`lms` prices Luau bytecode, so for roblox-ts code the question is always: what Luau does `rbxtsc` write for this line? `lms-ts emit FILE.ts` prints it. This file lists the constructs whose output changes the cost in hot code, with a measurement for each.

Every number comes from `lms-ts compare` on the paired files in `src/cases/` (roblox-ts 3.0.0, Luau 0.750, interpreter, the upstream calibration machine). "B/A" is the cycle ratio of the second version to the first; below 1 means the second is faster. Measurements of the engine API come from the upstream skill. Re-run them with:
```
lms-ts compare src/cases/loop/range.ts src/cases/loop/forOf.ts
```

## Summary

| Construct in hot code | Emitted Luau | Do instead | B/A |
| :-- | :-- | :-- | --: |
| `arr[i]` on a TS array | `arr[i + 1]` | `LuaArray<T>` indexed from 1 | 0.83 |
| `for (let ...)` down, by a step, or up to a local, parameter or field | `while true` with a flag | `for (const i of $range(a, b, step))` | 0.60 |
| `$range` loop that only reads `arr[i]` | numeric loop + `arr[i + 1]` | `for (const v of arr)` | 0.62 |
| `arr.forEach(fn)` | a closure call per element | `for (const v of arr)` | 0.78 |
| `if (n)`, `n \|\| d` on a number | `n ~= 0 and n == n and n` | `n !== 0`, `n ?? d` | 0.70 |
| `enum` | a table read per use | `const enum` (a literal) | 0.73 |
| `{ ...state, x }` per update | `table.clone` + `setmetatable` | mutate a field | 0.05 |
| `v.Dot(w)`, `v.Magnitude` | a method call through the vector metatable | `X`/`Y`/`Z` arithmetic | 0.73 |
| `X`/`Y`/`Z` arithmetic | 3 field reads per vector | `vector.dot`, `vector.magnitude` (builtins) | 0.49 |
| `arr.push(v)` | `table.insert(arr, v)` | either | 0.97 (tie) |
| `arr.map(fn)` | loop with a closure call, new table | a loop into `table.create` | 1.04 (tie) |
| `class` with `new` and methods | metatable, `new(...)` + `constructor` | either | 0.85 (tie, GC noise ±55 to 114%) |

Not measured here, and worth checking with `lms-ts compare` before use in a hot loop: `try`/`catch` (`TS.try`), `instanceof` on classes (`TS.instanceof`), generators, `async` and Promise.

## Array indexing: the +1

TS arrays start at 0 and Luau tables at 1, so roblox-ts writes `arr[i + 1]` for every `arr[i]` whose index is not a constant. It is one `ADDK` per access, about 1 cycle, and it adds up: the solutions in this skill, ported with TS arrays, cost 2 to 29% more than the Luau originals (spring-bank 20%, update-queue 24%, influence-field 29%), almost all of it in these additions.

An index-signature type is not an array, so roblox-ts indexes it as is:
```ts
// src/types/lua-array.d.ts
type LuaArray<T> = { [index: number]: T };
type ReadonlyLuaArray<T> = { readonly [index: number]: T };

const speed: LuaArray<number> = table.create(n, 0); // any T[] is assignable; nothing is cast
for (const i of $range(1, n)) speed[i] *= 0.9;      // emits: speed[i] *= 0.9
```
With it every solution here runs within the model error of its Luau original (see the table in SKILL.md).

The price is a second convention. A `LuaArray` is indexed from 1, has no `.size()`, no `for...of` and no array methods, so the count lives in a variable. Keep both conventions apart: an id that is a 1-based `LuaArray` index must never index a TS array. When a table also has to go to the engine as an array (`EditableMesh:BatchSetValues`), keep it as `T[]` and index it in the loop through a `LuaArray` view of the same table:
```ts
const tips: Vector3[] = table.create(n, Vector3.zero);
const tipView: LuaArray<Vector3> = tips; // same table
for (const i of $range(1, n)) tipView[i] = rest[i].add(bend[i]);
mesh.BatchSetValues(ids, tips);
```

Use `LuaArray` in the hot path only: a loop that runs thousands of times per frame. Everywhere else a TS array is clearer and the `+ 1` does not matter.

`ipairs` and `pairs` on a TS array are a trap, for correctness rather than speed: they return Luau's 1-based keys typed as `number`, and indexing a TS array with them adds 1 again.
```ts
for (const [i, v] of ipairs(a)) b[i] = v; // emits b[i + 1] = v: off by one
```

`Map<number, T>` and `Set<number>` also index raw (`m.get(k)` is `m[k]`), but `get` returns `T | undefined`, so each read needs a check. Prefer `LuaArray` for dense integer keys.

## Loops

roblox-ts 3.0.0 turns `for (let ...)` into a numeric Luau loop only when it counts up by one (`i++`) to a module-level constant or to `arr.size()` (which it then reads once, even if the body changes the array). Everything else, including a bound held in a parameter, in a local (even a `const`) or in a field such as `this.count`, a descending loop and a step, becomes:
```lua
local i = n - 1
local _shouldIncrement = false
while true do
	if _shouldIncrement then i -= 1 else _shouldIncrement = true end
	if not (i >= 0) then break end
	-- body
end
```
which cost 1.65 times the `$range` version in `src/cases/loop`. `$range(first, last, step)` always becomes `for i = first, last, step`, with the bounds evaluated once, so use it for every counted loop in hot code.

When the index is not needed, `for (const v of arr)` emits Luau's generalized iteration (`for _, v in arr`) and has no index arithmetic at all: 1.6 times faster than `$range` with `arr[i]` over a full array. It visits `1 .. #arr`, so it suits TS arrays that hold exactly their members (a `SparseSet`-style packed array kept with `unorderedRemove`, or a list rebuilt each frame).

`forEach`, `map`, `filter` and `reduce` call a closure per element. A loop is 28% faster than `forEach`; `map` and a hand-written loop into `table.create` tie, since both allocate the result.

## Numbers and conditions

Falsy numbers in TS are `0` and `NaN`, which Luau does not treat as false, so `if (n)` and `n || d` on a number emit three comparisons (`n ~= 0 and n == n and n`). Write the comparison you mean: `n !== 0`, `n > 0`, or `n ?? d` for a possibly missing value (one `nil` check). `t[i] ?? 0` on an element typed `number` is accepted by the type checker and compiles to a `nil` check, the counterpart of Luau's `t[i] or 0` (an `if` instead of `or`; within the model error in the solutions here).

`x // y` does not exist in TS: `//` starts a comment, so `x // 1` compiles to `x` without an error. `x.idiv(y)` emits Luau's `//`; `math.floor(x / y)` is the alternative (upstream measured that `math.floor` wins inside loops with other arithmetic).

`enum` compiles to a table with a reverse map, read on every use; `const enum` inlines the number. A loop comparing states was 37% faster with `const enum`.

## Vectors

`Vector3` arithmetic macros (`a.add(b)`, `.sub`, `.mul`, `.div`) compile to Luau operators on the native vector type: free. Members are not: `.Magnitude`, `.Unit` and `.Dot()` go through the vector metatable (lms flags them as `vector_member`). Over 100,000 vectors, `X`/`Y`/`Z` arithmetic was 1.37 times faster than `.Dot()` plus `.Magnitude`, and the `vector` library builtins were 2 times faster than the arithmetic.

`@rbxts/types` declares the `vector` library only for its own nominal `vector` type, and roblox-ts 3.0.0 does not compile the operator macros on that type: `p.sub(c)` on a `vector` emits `p:sub(c)` and fails at runtime with "attempt to call missing method 'sub' of vector". So keep `Vector3` everywhere and add `src/types/vector3-library.d.ts`, which declares the same library functions for `Vector3`. In Roblox, `Vector3` is the native vector type, so `vector.dot(a, b)` on two `Vector3` is valid and compiles to a builtin; nothing is cast.

## Allocation

`{ ...state, health }` compiles to `table.clone(state)` and `setmetatable(copy, nil)`: an allocation per update. In an update applied 200,000 times it cost about 19 times more than mutating the field. Immutable updates belong in UI state and events, not in per-entity simulation.

`[...arr]` is a new table and `table.move`. Array destructuring of a `LuaTuple` (`const [a, b] = f()` where `f` returns `$tuple(a, b)`) compiles to multiple returns, with no table; destructuring an array literal or an object reads fields from a real table.

## Classes and modules

A class compiles to a metatable, `X.new(...)` with varargs and a `constructor` call. Methods compile to `self:method()` (a `NAMECALL`, the same as hand-written Luau with `__index`). Class against plain object plus function tied within the GC noise in `src/cases/class`; choose by design.

`export` produces a module table and `import` a `TS.import` call at load time, not per call. Module-level `function` declarations stay `local function`s, so the Luau compiler can inline them within the file at `-O2`, as it does for hand-written Luau.

Names the compiler reserves (`next`, among others) fail to compile; rename them.
