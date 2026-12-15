/** The part of EditableMesh that MeshBatch uses; an EditableMesh fits it. */
export interface VertexWriter {
	BatchSetValues(ids: Array<number>, values: Array<Vector3>): void;
}

/**
 * Keeps the vertex positions of an EditableMesh in a Lua array and sends them with one
 * BatchSetValues call per frame: all of them, or only the ones that changed since the last flush.
 *
 * Vertex indexes are 1-based (src/types/lua-array.d.ts): index i is ids[i - 1] in TS terms.
 */
export class MeshBatch {
	/** The same tables as ids and positions, indexed from 1 without roblox-ts's +1. */
	private readonly idView: ReadonlyLuaArray<number>;
	private readonly positionView: LuaArray<Vector3>;
	/** Indexes set since the last flush, at 1 .. dirtyCount. */
	private readonly dirty: LuaArray<number>;
	private readonly marked: LuaArray<boolean>;
	private dirtyCount = 0;
	private readonly sendIds: number[] = [];
	private readonly sendValues: Vector3[] = [];

	/**
	 * ids[i] is the vertex id (from AddVertex) of the vertex whose position is positions[i];
	 * both arrays are kept, not copied, and must have the same length.
	 */
	constructor(
		private readonly mesh: VertexWriter,
		private readonly ids: number[],
		private readonly positions: Vector3[],
	) {
		assert(ids.size() === positions.size(), "ids and positions must have the same length");
		this.idView = ids;
		this.positionView = positions;
		this.dirty = table.create(ids.size(), 0);
		this.marked = table.create(ids.size(), false);
	}

	/** Sets the position of vertex index (1-based, not a vertex id) and marks it for the next flush. */
	set(index: number, position: Vector3) {
		this.positionView[index] = position;
		if (!this.marked[index]) {
			this.marked[index] = true;
			const count = this.dirtyCount + 1;
			this.dirtyCount = count;
			this.dirty[count] = index;
		}
	}

	/** Sends the vertices marked by set since the last flush, in one call. Returns how many were sent. */
	flush(): number {
		const count = this.dirtyCount;
		if (count === 0) return 0;
		const dirty = this.dirty;
		const marked = this.marked;
		const ids = this.idView;
		const positions = this.positionView;
		const sendIds = this.sendIds;
		const sendValues = this.sendValues;
		const idOut: LuaArray<number> = sendIds;
		const valueOut: LuaArray<Vector3> = sendValues;
		for (const slot of $range(1, count)) {
			const vertex = dirty[slot];
			idOut[slot] = ids[vertex];
			valueOut[slot] = positions[vertex];
			marked[vertex] = false;
		}
		// BatchSetValues sends whole arrays, so cut what is left of a longer previous batch.
		while (sendIds.size() > count) {
			sendIds.pop();
			sendValues.pop();
		}
		this.dirtyCount = 0;
		this.mesh.BatchSetValues(sendIds, sendValues);
		return count;
	}

	/** Sends every vertex in one call, for frames where most of them changed. Clears the marks. */
	flushAll() {
		const marked = this.marked;
		const dirty = this.dirty;
		for (const slot of $range(1, this.dirtyCount)) marked[dirty[slot]] = false;
		this.dirtyCount = 0;
		this.mesh.BatchSetValues(this.ids, this.positions);
	}
}
