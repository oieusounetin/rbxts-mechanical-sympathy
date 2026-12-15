// Same workload as upstream grass-chunk/bench.luau: one 32-stud chunk of 4,096 blades for 120
// frames, 60 with a player walking through it (springs awake), then 60 after it leaves (springs
// settling). The upload goes to a stand-in mesh, so this is the Lua side only.
// lms-ts score src/solutions/grass-chunk/bench.ts --per 120
import { GrassChunk, GrassMesh } from "./GrassChunk";

let vertices = 0;
const fake: GrassMesh = {
	AddVertex() {
		vertices++;
		return vertices;
	},
	AddTriangle() {
		return 0;
	},
	BatchSetValues() {},
};

const chunk = new GrassChunk(fake, Vector3.zero, 32, 4096, 1);
const pushers = [Vector3.zero];
const none: Vector3[] = [];
const dt = 1 / 60;
for (const frame of $range(1, 120)) {
	if (frame <= 60) {
		pushers[0] = new Vector3(frame * 0.5, 0, 16);
		chunk.update(frame * dt, dt, pushers);
	} else chunk.update(frame * dt, dt, none);
}
