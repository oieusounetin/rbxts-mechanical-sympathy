const N = 2000;
const points: Vector3[] = table.create(N);
for (const i of $range(0, N - 1)) points[i] = new Vector3(i % 13, i % 7, i % 5);
const center = new Vector3(6, 3, 2);
let total = 0;
for (const _ of $range(1, 50)) {
	for (const p of points) {
		const d = p.sub(center);
		const squared = d.X * d.X + d.Y * d.Y + d.Z * d.Z;
		total += squared + math.sqrt(squared);
	}
}
export const result = total;
