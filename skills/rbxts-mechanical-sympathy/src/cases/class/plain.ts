const N = 1000;
const data: number[] = table.create(N, 0);
for (const i of $range(0, N - 1)) data[i] = (i * 7919) % 101;
let sink = 0;
interface Particle { x: number; velocity: number }
function step(p: Particle, dt: number) { p.x += p.velocity * dt; }
const dts: number[] = table.create(200, 1 / 60);
for (const frame of $range(0, 199)) {
	const particles = table.create<Particle>(N);
	for (const value of data) particles.push({ x: value, velocity: value * 0.5 });
	for (const p of particles) step(p, dts[frame]);
	sink += particles[0].x;
}
export const result = sink;
