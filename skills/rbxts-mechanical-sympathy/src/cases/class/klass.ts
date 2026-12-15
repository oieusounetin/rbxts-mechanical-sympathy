const N = 1000;
const data: number[] = table.create(N, 0);
for (const i of $range(0, N - 1)) data[i] = (i * 7919) % 101;
let sink = 0;
class Particle {
	constructor(public x: number, public velocity: number) {}
	step(dt: number) { this.x += this.velocity * dt; }
}
const dts: number[] = table.create(200, 1 / 60);
for (const frame of $range(0, 199)) {
	const particles = table.create<Particle>(N);
	for (const value of data) particles.push(new Particle(value, value * 0.5));
	for (const p of particles) p.step(dts[frame]);
	sink += particles[0].x;
}
export const result = sink;
