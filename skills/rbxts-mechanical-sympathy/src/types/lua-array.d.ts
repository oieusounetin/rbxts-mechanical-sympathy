/**
 * A Luau array as roblox-ts should see it in hot code: a table indexed from 1.
 *
 * roblox-ts adds 1 to every index of a TS array (`a[i]` becomes `a[i + 1]`), an extra
 * instruction on every access in a hot loop. An index-signature type is not an array,
 * so `a[i]` compiles to a raw `a[i]`: index it from 1 to n, like Luau.
 *
 * Any `T[]` (for example from `table.create(n, 0)`) is assignable to it; nothing is cast.
 * Do not mix: an id that is a 1-based LuaArray index must not index a TS array.
 */
type LuaArray<T> = { [index: number]: T };
type ReadonlyLuaArray<T> = { readonly [index: number]: T };

declare namespace table {
	/** Luau's table.move for LuaArray: copies source[first .. last] to target[at ..] (a builtin, one call). */
	function move<T>(source: ReadonlyLuaArray<T>, first: number, last: number, at: number, target: LuaArray<T>): LuaArray<T>;
}
