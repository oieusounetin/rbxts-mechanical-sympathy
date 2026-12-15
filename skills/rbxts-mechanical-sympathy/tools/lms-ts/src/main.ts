import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { matches, readCatalog, Solution, validate } from "./catalog";
import { stage, StageError } from "./stage";

const skillRoot = path.resolve(__dirname, "../../..");
const outRoot = path.join(skillRoot, "build/out");
const stageRoot = path.join(skillRoot, "build/lms");
const solutionsRoot = path.join(skillRoot, "src/solutions");
const include = path.join(skillRoot, "node_modules/roblox-ts/include");
const upstreamSkill =
	process.env.LMS_UPSTREAM ?? path.join(skillRoot, "tools/upstream/skills/luau-mechanical-sympathy");
const lmsBinary =
	process.env.LMS ?? path.join(upstreamSkill, "tools/lms/build", process.platform === "win32" ? "lms.exe" : "lms");

const lmsCommands = new Set(["score", "compare", "trace", "bytecode", "remarks"]);

const usage = `lms-ts - lms for roblox-ts: compile with rbxtsc, then price the Luau it emits

  usage: lms-ts <command> [options] FILE...

  commands:
    score|compare|bytecode|remarks|trace FILE...
                        the lms command on the Luau that rbxtsc emits for each .ts file
                        (.luau files pass through unchanged, so a port can be compared with Luau)
    emit FILE.ts        print the Luau that lms runs for FILE.ts
    solutions list [WORDS...]       the roblox-ts solutions, or those matching every word
    solutions get ID [--doc|--code] explanation and source
    solutions check                 validate every solution, run its test and benchmark
    solutions versus ID             lms compare: the upstream Luau benchmark against this port's
    lms ARGS...         run upstream lms as is (lms solutions, lms flags, lms build...)

  options:
    --no-build          skip rbxtsc (use the last build)
    every other option goes to lms (--per N, --hz H, --nogc, --json, ...)

  Report lines point into build/lms/..., the emitted Luau; read it with 'lms-ts emit'.`;

function fail(message: string): never {
	process.stderr.write(`lms-ts: ${message}\n`);
	process.exit(1);
}

function run(command: string, args: string[], quiet = false): number {
	const result = spawnSync(command, args, { stdio: quiet ? "pipe" : "inherit", cwd: skillRoot, shell: false });
	if (result.error) fail(`${command}: ${result.error.message}`);
	if (quiet && result.status !== 0) process.stderr.write(`${result.stdout}${result.stderr}`);
	return result.status ?? 1;
}

/** Compiles with rbxtsc (unless skipped) and restages build/out for lms. Staging is cheap, so it always runs. */
function build(skipCompile: boolean) {
	const rbxtsc = path.join(skillRoot, "node_modules/.bin", process.platform === "win32" ? "rbxtsc.cmd" : "rbxtsc");
	if (!skipCompile && run(rbxtsc, [], true) !== 0) fail("rbxtsc failed");
	try {
		stage(outRoot, stageRoot, include);
	} catch (error) {
		if (error instanceof StageError) fail(error.message);
		throw error;
	}
}

/** The staged Luau for a .ts file, or the file itself for anything else. */
function stagedPath(file: string): string {
	const absolute = path.resolve(file);
	if (!absolute.endsWith(".ts")) return absolute;
	const relative = path.relative(path.join(skillRoot, "src"), absolute);
	if (relative.startsWith("..")) fail(`${file} is outside src/ (${skillRoot}/src)`);
	const staged = path.join(stageRoot, relative.replace(/\.ts$/, ".luau"));
	if (!fs.existsSync(staged)) fail(`${file} was not compiled`);
	return staged;
}

function lms(args: string[]): number {
	if (!fs.existsSync(lmsBinary)) fail(`lms not found at ${lmsBinary}; run tools/setup.sh or set LMS`);
	return run(lmsBinary, args);
}

function find(id: string, catalog: Solution[]): Solution {
	const solution = catalog.find((s) => s.id === id);
	if (solution) return solution;
	const close = catalog.filter((s) => s.id.includes(id) || id.includes(s.id)).map((s) => s.id);
	return fail(`no solution '${id}'${close.length > 0 ? ` (did you mean ${close.join(", ")}?)` : ""}`);
}

function solutions(args: string[], skipBuild: boolean): number {
	const catalog = readCatalog(solutionsRoot);
	const [action = "list", ...rest] = args;
	switch (action) {
		case "list": {
			for (const s of catalog.filter((s) => matches(s, rest))) {
				process.stdout.write(`${s.id.padEnd(16)} ${s.summary}\n`);
			}
			return 0;
		}
		case "get": {
			const id = rest.find((arg) => !arg.startsWith("--")) ?? fail("solutions get ID");
			const s = find(id, catalog);
			const code = fs.readFileSync(path.join(s.folder, s.module), "utf8");
			const wantDoc = !rest.includes("--code");
			const wantCode = !rest.includes("--doc");
			if (wantDoc) process.stdout.write(`${s.body.trim()}\n`);
			if (wantDoc && s.requires.length > 0) process.stdout.write(`\nRequires: ${s.requires.join(", ")}\n`);
			if (wantDoc && wantCode) process.stdout.write(`\n--- ${path.relative(skillRoot, path.join(s.folder, s.module))}\n`);
			if (wantCode) process.stdout.write(code);
			return 0;
		}
		case "check": {
			build(skipBuild);
			const ids = new Set(catalog.map((s) => s.id));
			let failed = 0;
			for (const s of catalog) {
				const problems = validate(s, ids);
				for (const file of [s.test, s.bench]) {
					if (file === undefined || problems.length > 0) continue;
					if (run(lmsBinary, ["score", "--top", "0", stagedPath(path.join(s.folder, file))], true) !== 0) {
						problems.push(`${file} failed under lms`);
					}
				}
				process.stdout.write(`${problems.length === 0 ? "ok  " : "FAIL"} ${s.id}\n`);
				for (const problem of problems) process.stdout.write(`     ${problem}\n`);
				if (problems.length > 0) failed++;
			}
			return failed === 0 ? 0 : 1;
		}
		case "versus": {
			const id = rest.find((arg) => !arg.startsWith("--")) ?? fail("solutions versus ID");
			const s = find(id, catalog);
			if (s.original === undefined || s.bench === undefined) fail(`${id} has no original or no bench`);
			const original = path.join(upstreamSkill, "solutions", s.original, "bench.luau");
			if (!fs.existsSync(original)) fail(`upstream benchmark not found: ${original}`);
			build(skipBuild);
			const options = rest.filter((arg) => arg.startsWith("--") || /^\d/.test(arg));
			return lms(["compare", ...options, original, stagedPath(path.join(s.folder, s.bench))]);
		}
		default:
			return fail(`unknown solutions action '${action}'`);
	}
}

function main(argv: string[]): number {
	const skipBuild = argv.includes("--no-build");
	const args = argv.filter((arg) => arg !== "--no-build");
	const [command, ...rest] = args;
	if (command === undefined || command === "help" || command === "--help") {
		process.stdout.write(`${usage}\n`);
		return 0;
	}
	if (command === "lms") return lms(rest);
	if (command === "solutions") return solutions(rest, skipBuild);
	if (command === "emit") {
		build(skipBuild);
		const file = rest[0] ?? fail("emit FILE.ts");
		process.stdout.write(fs.readFileSync(stagedPath(file), "utf8"));
		return 0;
	}
	if (!lmsCommands.has(command)) fail(`unknown command '${command}' (lms-ts help)`);
	build(skipBuild);
	// Options with a value (--per 1000) are kept as given; only arguments ending in .ts or .luau are files.
	return lms([command, ...rest.map((arg) => (/\.(ts|luau|lua)$/.test(arg) ? stagedPath(arg) : arg))]);
}

process.exit(main(process.argv.slice(2)));
