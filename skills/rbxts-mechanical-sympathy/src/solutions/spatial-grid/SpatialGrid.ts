/** Cell coordinates run from -32768 to 32767. */
const OFFSET = 32768;
const SPAN = 65536;
/** No id: ends a cell's list. Ids start at 1. */
const NONE = 0;
/** Not in the grid (cell keys start at 0). */
const NO_CELL = -1;

function cellKey(cellX: number, cellZ: number) {
	return (cellX + OFFSET) * SPAN + (cellZ + OFFSET);
}

/**
 * A uniform grid over the XZ plane for points with integer ids (1-based). Each
 * cell keeps its points in a doubly linked list threaded through flat arrays,
 * so insert, move and query allocate nothing once every cell in use was seen.
 */
export class SpatialGrid {
	private readonly inverseCellSize: number;
	private readonly xs: LuaArray<number>;
	private readonly zs: LuaArray<number>;
	/** Cell key of each id, or NO_CELL when it is not in the grid. */
	private readonly cells: LuaArray<number>;
	private readonly nexts: LuaArray<number>;
	private readonly prevs: LuaArray<number>;
	/** First id of each cell's list. Map compiles to a raw `heads[key]`. */
	private readonly heads = new Map<number, number>();
	private count = 0;

	/** Square cells of cellSize studs, sized for ids 1 .. capacity (larger ids grow it). */
	constructor(cellSize: number, capacity: number) {
		this.inverseCellSize = 1 / cellSize;
		this.xs = table.create(capacity, 0);
		this.zs = table.create(capacity, 0);
		this.cells = table.create(capacity, NO_CELL);
		this.nexts = table.create(capacity, NONE);
		this.prevs = table.create(capacity, NONE);
	}

	size(): number {
		return this.count;
	}

	has(id: number): boolean {
		return (this.cells[id] ?? NO_CELL) !== NO_CELL;
	}

	/** Adds id at (x, z), or moves it there if it is already in the grid. */
	insert(id: number, x: number, z: number) {
		if (this.has(id)) return this.move(id, x, z);
		const inverse = this.inverseCellSize;
		this.xs[id] = x;
		this.zs[id] = z;
		this.link(id, cellKey(math.floor(x * inverse), math.floor(z * inverse)));
		this.count++;
	}

	/** Moves id to (x, z); it only relinks when it changes cells. */
	move(id: number, x: number, z: number) {
		const inverse = this.inverseCellSize;
		const key = cellKey(math.floor(x * inverse), math.floor(z * inverse));
		this.xs[id] = x;
		this.zs[id] = z;
		if (key !== this.cells[id]) {
			this.unlink(id);
			this.link(id, key);
		}
	}

	/** Removes id if it is in the grid. */
	remove(id: number) {
		if (!this.has(id)) return;
		this.unlink(id);
		this.count--;
	}

	/** Writes the ids within radius of (x, z) to out[1 .. n] and returns n. out is not cleared past n. */
	queryRadius(x: number, z: number, radius: number, out: LuaArray<number>): number {
		const inverse = this.inverseCellSize;
		const minZ = math.floor((z - radius) * inverse);
		const maxZ = math.floor((z + radius) * inverse);
		const squared = radius * radius;
		const heads = this.heads;
		const nexts = this.nexts;
		const xs = this.xs;
		const zs = this.zs;
		let found = 0;
		for (const cellX of $range(math.floor((x - radius) * inverse), math.floor((x + radius) * inverse))) {
			const row = cellKey(cellX, 0);
			for (const cellZ of $range(minZ, maxZ)) {
				let id = heads.get(row + cellZ) ?? NONE;
				while (id !== NONE) {
					const dx = xs[id] - x;
					const dz = zs[id] - z;
					if (dx * dx + dz * dz <= squared) {
						found++;
						out[found] = id;
					}
					id = nexts[id];
				}
			}
		}
		return found;
	}

	private link(id: number, key: number) {
		const heads = this.heads;
		const head = heads.get(key) ?? NONE;
		this.nexts[id] = head;
		this.prevs[id] = NONE;
		if (head !== NONE) this.prevs[head] = id;
		heads.set(key, id);
		this.cells[id] = key;
	}

	private unlink(id: number) {
		const after = this.nexts[id];
		const before = this.prevs[id];
		if (before !== NONE) this.nexts[before] = after;
		else if (after !== NONE) this.heads.set(this.cells[id], after);
		else this.heads.delete(this.cells[id]);
		if (after !== NONE) this.prevs[after] = before;
		this.cells[id] = NO_CELL;
	}
}
