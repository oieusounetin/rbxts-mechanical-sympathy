const N = 1000;
const data: number[] = table.create(N, 0);
for (const i of $range(0, N - 1)) data[i] = (i * 7919) % 101;
let sink = 0;
interface State { health: number; shield: number; speed: number; alive: boolean }
let state: State = { health: 100, shield: 50, speed: 16, alive: true };
for (const _ of $range(1, 200)) for (const value of data) state = { ...state, health: state.health - value * 0.001 };
sink += state.health;
export const result = sink;
