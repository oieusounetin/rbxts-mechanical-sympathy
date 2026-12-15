// Same workload as upstream update-queue/bench.luau: 2,000 distant NPCs. Each frame 200 of
// them move and their priority is raised, then the 50 most urgent are updated and requeued
// at priority 0. lms-ts score src/solutions/update-queue/bench.ts --per 60
import { UpdateQueue } from "./UpdateQueue";

const N = 2000;
const queue = new UpdateQueue(N);
const urgency: LuaArray<number> = table.create(N, 0);
for (const id of $range(1, N)) queue.push(id, 0);

let seed = 5;
let updated = 0;
for (const _ of $range(1, 60)) {
	for (const _ of $range(1, 200)) {
		seed = (seed * 1103515245 + 12345) % 2147483648;
		const id = (seed % N) + 1;
		urgency[id] += (seed % 1000) * 0.001;
		queue.push(id, urgency[id]);
	}
	for (const _ of $range(1, 50)) {
		const [id] = queue.pop();
		if (id !== undefined) {
			urgency[id] = 0;
			queue.push(id, 0);
			updated++;
		}
	}
}
assert(updated === 3000);
