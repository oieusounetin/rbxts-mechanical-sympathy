// Same workload as upstream snapshot-codec/bench.luau: 100 entities encoded into one snapshot
// and decoded again, 200 network ticks. lms-ts score src/solutions/snapshot-codec/bench.ts --per 200
import { SnapshotCodec } from "./SnapshotCodec";

const N = 100;
const codec = new SnapshotCodec(new Vector3(-512, -50, -512), 1024);
const ids: LuaArray<number> = table.create(N, 0);
const positions: LuaArray<Vector3> = table.create(N, Vector3.zero);
const yaws: LuaArray<number> = table.create(N, 0);
for (const i of $range(1, N)) {
	ids[i] = i;
	positions[i] = new Vector3(((i * 7) % 900) - 450, i % 40, ((i * 13) % 900) - 450);
	yaws[i] = i * 0.37;
}
const outIds: LuaArray<number> = table.create(N, 0);
const outPositions: LuaArray<Vector3> = table.create(N, Vector3.zero);
const outYaws: LuaArray<number> = table.create(N, 0);
let total = 0;
for (const _ of $range(1, 200)) {
	const data = codec.encode(ids, positions, yaws, 1, N);
	total += codec.decode(data, outIds, outPositions, outYaws);
}
assert(total === N * 200);
