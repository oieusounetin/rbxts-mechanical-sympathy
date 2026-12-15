const N = 1000;
const data: number[] = table.create(N, 0);
for (const i of $range(0, N - 1)) data[i] = (i * 7919) % 101;
let sink = 0;
const out = table.create<number>(N);
for (const _ of $range(1, 200)) {
	table.clear(out);
	let count = 0;
	for (const value of data) if (value > 50) out[count++] = value;
	sink += count;
}
export const result = sink;
