// Random pushes, priority changes, removes and pops, checked against a plain table
// scanned for its maximum; the heap property is checked after each step.
import { UpdateQueue } from "./UpdateQueue";

let seed = 4242;
function random() {
	seed = (seed * 1103515245 + 12345) % 2147483648;
	return seed / 2147483648;
}

const N = 120;
const queue = new UpdateQueue(64); // ids past the capacity too
const reference = new Map<number, number>();

function checkHeap() {
	assert(queue.size() === reference.size(), "size");
	for (const index of $range(1, queue.size())) {
		const id = queue.at(index);
		assert(reference.get(id) === queue.priorityOf(id), "priority");
		if (index > 1) {
			const parent = queue.at(math.floor(index / 2));
			assert((queue.priorityOf(parent) ?? 0) >= (queue.priorityOf(id) ?? 0), "heap order");
		}
	}
}

for (const _ of $range(1, 5000)) {
	const id = math.floor(random() * N) + 1;
	const roll = random();
	if (roll < 0.5) {
		const key = math.floor(random() * 50); // many ties
		queue.push(id, key);
		reference.set(id, key);
	} else if (roll < 0.65) {
		queue.remove(id);
		reference.delete(id);
	} else if (roll < 0.95) {
		let best = -math.huge;
		for (const [, key] of reference) best = math.max(best, key);
		const [top, key] = queue.pop();
		if (best === -math.huge) assert(top === undefined, "pop on an empty queue");
		else {
			assert(top !== undefined && key === best && reference.get(top) === best, "pop returns a highest priority");
			reference.delete(top);
		}
	} else {
		const [top, key] = queue.peek();
		assert(top === undefined || (queue.has(top) && reference.get(top) === key), "peek");
	}
	assert(queue.has(id) === reference.has(id), "has");
	checkHeap();
}
