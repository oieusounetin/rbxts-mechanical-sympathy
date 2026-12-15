const N = 2000;
const positions: LuaArray<Vector3> = table.create(N, Vector3.zero);
const velocities: LuaArray<Vector3> = table.create(N, Vector3.zero);
const targets: LuaArray<Vector3> = table.create(N, Vector3.zero);
for (const i of $range(1, N)) positions[i] = new Vector3(i % 7, 0, i % 5);
const dts: number[] = table.create(60, 1 / 60);
for (const frame of $range(0, 59)) {
	const e = math.exp(-dts[frame]);
	for (const index of $range(1, N)) {
		const goal = targets[index];
		const offset = positions[index].sub(goal);
		const speed = velocities[index];
		positions[index] = goal.add(offset.mul(e)).add(speed.mul(0.1));
		velocities[index] = offset.mul(-e).add(speed.mul(e));
	}
}
export const result = positions[1];
