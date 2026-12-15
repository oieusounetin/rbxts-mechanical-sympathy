const N = 1000;
const data: number[] = table.create(N, 0);
for (const i of $range(0, N - 1)) data[i] = (i * 7919) % 101;
let sink = 0;
for (const _ of $range(1, 200)) {
	const doubled = data.map((value) => value * 2);
	sink += doubled[N - 1];
}
export const result = sink;
