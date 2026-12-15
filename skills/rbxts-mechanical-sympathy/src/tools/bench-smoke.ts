// Runs Bench under lms with the Roblox mock (os.clock and gcinfo are real there), to check it end to end.
import * as Bench from "./Bench";

const data: number[] = table.create(64, 0);
for (const i of $range(0, 63)) data[i] = i * 0.37;
let sink = 0;
const result = Bench.compare(
	{
		range: (count) => {
			for (const _ of $range(1, count)) {
				let total = 0;
				for (const i of $range(0, data.size() - 1)) total += data[i];
				sink += total;
			}
		},
		forOf: (count) => {
			for (const _ of $range(1, count)) {
				let total = 0;
				for (const value of data) total += value;
				sink += total;
			}
		},
	},
	{ rounds: 9, resamples: 200, yield: false, targetSeconds: 0.0005 },
);
assert(result.rows.size() === 2 && result.pairs.size() === 1, "two rows and one pair");
assert(sink > 0);
print(Bench.format(result));
