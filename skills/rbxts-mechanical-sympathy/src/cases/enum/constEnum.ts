const N = 1000;
const data: number[] = table.create(N, 0);
for (const i of $range(0, N - 1)) data[i] = (i * 7919) % 101;
let sink = 0;
const enum State { Idle, Moving, Dead }
const states: State[] = table.create(N, State.Idle);
for (const i of $range(0, N - 1)) states[i] = data[i] % 3 === 0 ? State.Moving : data[i] % 3 === 1 ? State.Dead : State.Idle;
for (const _ of $range(1, 200)) {
	let moving = 0;
	for (const state of states) if (state === State.Moving) moving++;
	sink += moving;
}
export const result = sink;
