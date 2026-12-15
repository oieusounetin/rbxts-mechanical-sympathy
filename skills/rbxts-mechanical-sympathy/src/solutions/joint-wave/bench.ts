// Same workload as upstream joint-wave/bench.luau: a 32 x 32 sea of parts (1,024) moved by
// the wave every frame. lms-ts score src/solutions/joint-wave/bench.ts --per 30
import { JointWave } from "./JointWave";

const root = new Instance("Part");
root.Anchored = true;
const parts: Part[] = table.create(1024);
for (const x of $range(1, 32)) {
	for (const z of $range(1, 32)) {
		const part = new Instance("Part");
		part.CFrame = new CFrame(x * 4, 0, z * 4);
		parts.push(part);
	}
}
const wave = new JointWave(root, parts);
const times: LuaArray<number> = table.create(30, 0);
for (const frame of $range(1, 30)) times[frame] = frame / 60;
for (const frame of $range(1, 30)) wave.update(times[frame]);
