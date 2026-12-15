// A stand-in mesh that applies BatchSetValues the way EditableMesh does (and rejects arrays
// of different lengths); after random sets and flushes, the mesh must hold exactly the
// positions kept in Lua.
import { MeshBatch, VertexWriter } from "./MeshBatch";

let calls = 0;
const stored = new Map<number, Vector3>();
const fake: VertexWriter = {
	BatchSetValues(ids, values) {
		assert(ids.size() === values.size(), "BatchSetValues: ids and values arrays must be the same length");
		calls++;
		for (const i of $range(0, ids.size() - 1)) stored.set(ids[i], values[i]);
	},
};

const N = 200;
const ids: number[] = table.create(N, 0);
const positions: Vector3[] = table.create(N, Vector3.zero);
for (const i of $range(0, N - 1)) {
	ids[i] = 1000 + i * 3; // vertex ids are not indices
	positions[i] = new Vector3(i, 0, 0);
}

const batch = new MeshBatch(fake, ids, positions);
batch.flushAll();
assert(calls === 1);

let seed = 21;
for (const round of $range(1, 300)) {
	const changes = round % 50 === 0 ? 0 : ((round * 7) % 37) + 1; // batches of varying size, some empty
	for (const _ of $range(1, changes)) {
		seed = (seed * 1103515245 + 12345) % 2147483648;
		const index = (seed % N) + 1;
		batch.set(index, new Vector3(index, round, seed % 100));
	}
	const before: number = calls;
	const sent = batch.flush();
	assert(sent <= changes, "duplicates are sent once");
	assert(calls === before + (sent > 0 ? 1 : 0), "one call per flush, none when nothing changed");
	for (const i of $range(0, N - 1)) assert(stored.get(ids[i]) === positions[i], "mesh matches the Lua positions");
}

// flushAll after some sets clears the marks.
batch.set(5, new Vector3(1, 2, 3)); // vertex index 5 is ids[4] in TS terms
batch.flushAll();
assert(batch.flush() === 0);
assert(stored.get(ids[4]) === new Vector3(1, 2, 3));
