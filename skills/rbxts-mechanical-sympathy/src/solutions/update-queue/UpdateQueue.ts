/**
 * A binary max-heap of integer ids keyed by a priority, with each id's place in the heap
 * tracked so its priority can be raised or lowered in O(log n). Each frame, pop the ids
 * that most need an update until the budget runs out.
 *
 * Ids and heap positions are 1-based LuaArray indexes (src/types/lua-array.d.ts).
 */
export class UpdateQueue {
	/** Ids in heap order at 1 .. count. */
	private readonly heap: LuaArray<number>;
	private readonly priorities: LuaArray<number>;
	/** Position of each id in heap, or 0. */
	private readonly places: LuaArray<number>;
	private count = 0;

	/** Sized for ids 1 .. capacity; larger ids grow it. */
	constructor(capacity: number) {
		this.heap = table.create(capacity, 0);
		this.priorities = table.create(capacity, 0);
		this.places = table.create(capacity, 0);
	}

	size(): number {
		return this.count;
	}

	has(id: number): boolean {
		return (this.places[id] ?? 0) !== 0;
	}

	/** The id at heap position 1 .. size() (1 is the top). */
	at(position: number): number {
		return this.heap[position];
	}

	priorityOf(id: number): number | undefined {
		return this.has(id) ? this.priorities[id] : undefined;
	}

	/** Inserts id with key as its priority, or changes its priority if it is already queued. */
	push(id: number, key: number) {
		const index = this.places[id] ?? 0;
		if (index !== 0) {
			const old = this.priorities[id];
			this.priorities[id] = key;
			if (key > old) this.siftUp(index);
			else if (key < old) this.siftDown(index);
			return;
		}
		const count = this.count + 1;
		this.count = count;
		this.heap[count] = id;
		this.priorities[id] = key;
		this.siftUp(count);
	}

	/** Removes and returns the id with the highest priority and that priority; undefined when empty. */
	pop(): LuaTuple<[id?: number, key?: number]> {
		const count = this.count;
		if (count === 0) return $tuple();
		const heap = this.heap;
		const top = heap[1];
		const key = this.priorities[top];
		const last = heap[count];
		heap[count] = 0;
		this.places[top] = 0;
		this.count = count - 1;
		if (count > 1) {
			heap[1] = last;
			this.siftDown(1);
		}
		return $tuple(top, key);
	}

	/** The id with the highest priority and that priority, without removing it. */
	peek(): LuaTuple<[id?: number, key?: number]> {
		if (this.count === 0) return $tuple();
		const top = this.heap[1];
		return $tuple(top, this.priorities[top]);
	}

	/** Removes id if it is queued. */
	remove(id: number) {
		const index = this.places[id] ?? 0;
		if (index === 0) return;
		const heap = this.heap;
		const count = this.count;
		const last = heap[count];
		heap[count] = 0;
		this.places[id] = 0;
		this.count = count - 1;
		if (index < count) {
			heap[index] = last;
			this.places[last] = index;
			this.siftUp(index);
			this.siftDown(this.places[last]);
		}
	}

	private siftUp(start: number) {
		const heap = this.heap;
		const priorities = this.priorities;
		const places = this.places;
		const id = heap[start];
		const key = priorities[id];
		let index = start;
		while (index > 1) {
			const parent = index.idiv(2);
			const above = heap[parent];
			if (priorities[above] >= key) break;
			heap[index] = above;
			places[above] = index;
			index = parent;
		}
		heap[index] = id;
		places[id] = index;
	}

	private siftDown(start: number) {
		const heap = this.heap;
		const priorities = this.priorities;
		const places = this.places;
		const count = this.count;
		const id = heap[start];
		const key = priorities[id];
		let index = start;
		while (true) {
			let child = index * 2;
			if (child > count) break;
			if (child < count && priorities[heap[child + 1]] > priorities[heap[child]]) child++;
			const below = heap[child];
			if (priorities[below] <= key) break;
			heap[index] = below;
			places[below] = index;
			index = child;
		}
		heap[index] = id;
		places[id] = index;
	}
}
