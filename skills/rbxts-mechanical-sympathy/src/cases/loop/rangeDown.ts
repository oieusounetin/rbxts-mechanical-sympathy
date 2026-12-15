const N = 1000;
const data: number[] = table.create(N, 0);
for (const i of $range(0, N - 1)) data[i] = (i * 7919) % 101;
let sink = 0;
const state = { count: N };
for (const _ of $range(1, 200)) {
	let total = 0;
	for (const i of $range(state.count - 1, 0, -1)) total += data[i];
	sink += total;
}
export const result = sink;
