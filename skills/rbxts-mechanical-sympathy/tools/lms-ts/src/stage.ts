import * as fs from "node:fs";
import * as path from "node:path";

const runtimeRequire = /require\(game:GetService\("ReplicatedStorage"\)[^\n]*?:WaitForChild\("RuntimeLib"\)\)/g;
const tsImport = /TS\.import\(\s*script\s*,\s*(script(?:\.Parent)*)\s*((?:,\s*"[^"]*"\s*)*)\)/g;
const tsImportAbsolute = /TS\.import\(\s*script\s*,\s*game:GetService\("ReplicatedStorage"\)\s*,\s*"rms"\s*((?:,\s*"[^"]*"\s*)*)\)/g;
const tsGetModule = /TS\.getModule\(/;

function segmentsOf(names: string): string[] {
	return [...names.matchAll(/"([^"]*)"/g)].map((m) => m[1]);
}

export class StageError extends Error {}

/** Where `script.Parent...` points, as a folder relative to the module's own folder. */
function contextFolder(expression: string, isInit: boolean): string[] {
	const parents = expression.split(".Parent").length - 1;
	// A module's own folder is `script.Parent`, except for init modules, which are the folder itself.
	const ups = isInit ? parents : parents - 1;
	if (ups < 0) throw new StageError("TS.import from `script` itself only works in init modules");
	return new Array<string>(ups).fill("..");
}

function toSpec(parts: string[]): string {
	const joined = parts.join("/");
	return joined.startsWith("..") ? joined : `./${joined}`;
}

/** Rewrites one compiled module so the lms runtime can load it: file-relative requires instead of Instance paths. */
export function rewriteModule(source: string, file: string, stageRoot: string): string {
	const isInit = path.basename(file).startsWith("init.");
	if (tsGetModule.test(source)) {
		throw new StageError(`${file}: imports from node_modules are not supported under lms; keep hot code free of packages`);
	}
	const runtimeSpec = toSpec(path.relative(path.dirname(file), path.join(stageRoot, "_rbxts", "RuntimeLib")).split(path.sep));
	return source
		.replace(runtimeRequire, `require("${runtimeSpec}")`)
		.replace(tsImport, (_match, context: string, names: string) =>
			`require("${toSpec([...contextFolder(context, isInit), ...segmentsOf(names)])}")`,
		)
		// The project mounts build/out at ReplicatedStorage.rms (default.project.json); scripts import through it.
		.replace(tsImportAbsolute, (_match, names: string) => {
			const target = path.join(stageRoot, ...segmentsOf(names));
			return `require("${toSpec(path.relative(path.dirname(file), target).split(path.sep))}")`;
		});
}

/** The real roblox-ts RuntimeLib, minus Promise (an Instance require), so code using TS.* helpers is priced as shipped. */
function stageRuntime(include: string, stageRoot: string) {
	const original = fs.readFileSync(path.join(include, "RuntimeLib.lua"), "utf8");
	const patched = original.replace(
		"local Promise = require(script.Parent.Promise)",
		'local Promise = setmetatable({}, { __index = function() error("roblox-ts Promise is not available under lms") end })',
	);
	fs.mkdirSync(path.join(stageRoot, "_rbxts"), { recursive: true });
	fs.writeFileSync(path.join(stageRoot, "_rbxts", "RuntimeLib.luau"), patched);
}

function walk(folder: string, visit: (file: string) => void) {
	for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
		const full = path.join(folder, entry.name);
		if (entry.isDirectory()) walk(full, visit);
		else visit(full);
	}
}

/** Copies the compiled tree into a staging folder that lms can run. */
export function stage(outRoot: string, stageRoot: string, include: string) {
	fs.rmSync(stageRoot, { recursive: true, force: true });
	stageRuntime(include, stageRoot);
	walk(outRoot, (file) => {
		if (!file.endsWith(".luau")) return;
		const target = path.join(stageRoot, path.relative(outRoot, file));
		fs.mkdirSync(path.dirname(target), { recursive: true });
		fs.writeFileSync(target, rewriteModule(fs.readFileSync(file, "utf8"), target, stageRoot));
	});
}
