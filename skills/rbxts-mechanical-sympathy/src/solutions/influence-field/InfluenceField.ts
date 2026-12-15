/** The cell outside the field; cells start at 1. */
const OUTSIDE = 0;

/**
 * A grid over a rectangle of the XZ plane where sources (players, explosions) write a
 * push away from themselves, and consumers (grass blades, particles) read the cell they
 * stand in. The field fades by itself, and only cells that hold something are touched.
 *
 * Cells are 1-based LuaArray indexes (src/types/lua-array.d.ts); 0 is outside.
 */
export class InfluenceField {
	private readonly inverseCellSize: number;
	private readonly pushX: LuaArray<number>;
	private readonly pushZ: LuaArray<number>;
	private readonly strength: LuaArray<number>;
	/** The cells with a push, at 1 .. live. */
	private readonly active: LuaArray<number> = table.create(64, 0);
	/** Position of each cell in active, or 0. */
	private readonly slots: LuaArray<number>;
	private live = 0;

	/** columns x rows square cells of cellSize studs, with the corner at (originX, originZ). */
	constructor(
		private readonly originX: number,
		private readonly originZ: number,
		private readonly cellSize: number,
		private readonly columns: number,
		private readonly rows: number,
	) {
		const cells = columns * rows;
		this.inverseCellSize = 1 / cellSize;
		this.pushX = table.create(cells, 0);
		this.pushZ = table.create(cells, 0);
		this.strength = table.create(cells, 0);
		this.slots = table.create(cells, 0);
	}

	/** The cell under (x, z), numbered row by row along X from 1, or 0 outside the field. */
	cellAt(x: number, z: number): number {
		const cellX = math.floor((x - this.originX) * this.inverseCellSize);
		const cellZ = math.floor((z - this.originZ) * this.inverseCellSize);
		if (cellX < 0 || cellX >= this.columns || cellZ < 0 || cellZ >= this.rows) return OUTSIDE;
		return cellZ * this.columns + cellX + 1;
	}

	/**
	 * Writes a push away from (x, z) into every cell whose centre is within radius. The push
	 * falls from power at the source to 0 at radius; a cell keeps the strongest push written to it.
	 */
	splat(x: number, z: number, radius: number, power: number) {
		const size = this.cellSize;
		const inverse = this.inverseCellSize;
		const originX = this.originX;
		const originZ = this.originZ;
		const columns = this.columns;
		const minX = math.max(math.ceil((x - radius - originX) * inverse - 0.5), 0);
		const maxX = math.min(math.floor((x + radius - originX) * inverse - 0.5), columns - 1);
		const minZ = math.max(math.ceil((z - radius - originZ) * inverse - 0.5), 0);
		const maxZ = math.min(math.floor((z + radius - originZ) * inverse - 0.5), this.rows - 1);
		const pushX = this.pushX;
		const pushZ = this.pushZ;
		const strength = this.strength;
		const slots = this.slots;
		const active = this.active;
		const falloff = power / radius;
		for (const cellZ of $range(minZ, maxZ)) {
			const dz = originZ + (cellZ + 0.5) * size - z;
			const row = cellZ * columns + 1;
			for (const cellX of $range(minX, maxX)) {
				const dx = originX + (cellX + 0.5) * size - x;
				const distance = math.sqrt(dx * dx + dz * dz);
				const push = power - distance * falloff;
				const cell = row + cellX;
				if (push <= strength[cell]) continue;
				const scale = distance > 0 ? push / distance : 0;
				strength[cell] = push;
				pushX[cell] = dx * scale;
				pushZ[cell] = dz * scale;
				if (slots[cell] === 0) {
					const count = this.live + 1;
					this.live = count;
					active[count] = cell;
					slots[cell] = count;
				}
			}
		}
	}

	/**
	 * Multiplies every active cell by factor (0.9 per frame leaves 4% after half a second at
	 * 60 FPS) and clears cells below threshold, so values never reach the slow subnormal range.
	 */
	decay(factor: number, threshold: number) {
		const pushX = this.pushX;
		const pushZ = this.pushZ;
		const strength = this.strength;
		const active = this.active;
		const slots = this.slots;
		let count = this.live;
		for (const index of $range(count, 1, -1)) {
			const cell = active[index];
			const left = strength[cell] * factor;
			if (left < threshold) {
				strength[cell] = 0;
				pushX[cell] = 0;
				pushZ[cell] = 0;
				const moved = active[count];
				active[index] = moved;
				slots[moved] = index;
				active[count] = 0;
				slots[cell] = 0;
				count--;
			} else {
				strength[cell] = left;
				pushX[cell] *= factor;
				pushZ[cell] *= factor;
			}
		}
		this.live = count;
	}

	/** The push at (x, z); zero outside the field. */
	sample(x: number, z: number): LuaTuple<[x: number, z: number]> {
		const cell = this.cellAt(x, z);
		if (cell === OUTSIDE) return $tuple(0, 0);
		return $tuple(this.pushX[cell], this.pushZ[cell]);
	}

	/** The push arrays, indexed by cell, for reading many cells in one loop. */
	pushes(): LuaTuple<[x: ReadonlyLuaArray<number>, z: ReadonlyLuaArray<number>]> {
		return $tuple(this.pushX, this.pushZ);
	}

	strengthAt(cell: number): number {
		return this.strength[cell];
	}

	/** How many cells hold a push. */
	activeCount(): number {
		return this.live;
	}

	/** The cells holding a push, at 1 .. activeCount(), in no particular order. */
	activeCells(): ReadonlyLuaArray<number> {
		return this.active;
	}
}
