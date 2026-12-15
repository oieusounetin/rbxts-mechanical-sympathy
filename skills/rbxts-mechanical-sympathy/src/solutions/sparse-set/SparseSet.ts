/**
 * A set of integer ids with O(1) add, remove and membership, kept packed so the members
 * can be walked with a plain numeric loop.
 *
 * Ids and positions are 1-based LuaArray indexes (src/types/lua-array.d.ts), so no access
 * pays roblox-ts's +1. Ids should be small integers (1 .. capacity); larger ids grow the set.
 */
export class SparseSet {
	/** Members packed at 1 .. count. */
	readonly dense: ReadonlyLuaArray<number>;
	private readonly members: LuaArray<number>;
	/** Position of each id in members, or 0 when absent. */
	private readonly slots: LuaArray<number>;
	private count = 0;

	constructor(capacity: number) {
		this.members = table.create(capacity, 0);
		this.dense = this.members;
		this.slots = table.create(capacity, 0);
	}

	/** Number of members; they sit at dense[1 .. size()]. */
	size(): number {
		return this.count;
	}

	/** Adds id. Returns its position in dense, or undefined if it was already a member. */
	add(id: number): number | undefined {
		const slots = this.slots;
		if ((slots[id] ?? 0) !== 0) return undefined;
		const count = this.count + 1;
		this.count = count;
		this.members[count] = id;
		slots[id] = count;
		return count;
	}

	/**
	 * Removes id by moving the last member into its place. Returns the position that was
	 * filled and the position the moved member came from (equal when id was last), so arrays
	 * kept parallel to dense can move the same way.
	 */
	remove(id: number): LuaTuple<[hole?: number, last?: number]> {
		const slots = this.slots;
		const hole = slots[id] ?? 0;
		if (hole === 0) return $tuple();
		const members = this.members;
		const last = this.count;
		const moved = members[last];
		members[hole] = moved;
		slots[moved] = hole;
		members[last] = 0;
		slots[id] = 0;
		this.count = last - 1;
		return $tuple(hole, last);
	}

	has(id: number): boolean {
		return (this.slots[id] ?? 0) !== 0;
	}

	/** Position of id in dense, or 0 when it is not a member. */
	positionOf(id: number): number {
		return this.slots[id] ?? 0;
	}

	/** Removes every member, touching only the members. */
	clear() {
		const members = this.members;
		const slots = this.slots;
		for (const position of $range(1, this.count)) {
			slots[members[position]] = 0;
			members[position] = 0;
		}
		this.count = 0;
	}
}
