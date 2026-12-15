import * as fs from "node:fs";
import * as path from "node:path";

export interface Solution {
	id: string;
	title: string;
	summary: string;
	tags: string[];
	module: string;
	test: string;
	bench?: string;
	requires: string[];
	/** The upstream luau-mechanical-sympathy solution this one ports. */
	original?: string;
	folder: string;
	body: string;
}

const requiredKeys = ["id", "title", "summary", "tags", "module", "test"] as const;
const requiredSections = ["When to use", "When not to use", "How it works", "Cost", "Usage"];

function parseList(value: string): string[] {
	const inner = value.trim().replace(/^\[/, "").replace(/\]$/, "");
	return inner.length === 0 ? [] : inner.split(",").map((item) => item.trim());
}

export function readSolution(folder: string): Solution {
	const text = fs.readFileSync(path.join(folder, "SOLUTION.md"), "utf8");
	const match = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text);
	if (!match) throw new Error(`${folder}: SOLUTION.md has no front matter`);
	const fields = new Map<string, string>();
	for (const line of match[1].split("\n")) {
		const colon = line.indexOf(":");
		if (colon > 0) fields.set(line.slice(0, colon).trim(), line.slice(colon + 1).trim());
	}
	for (const key of requiredKeys) {
		if (!fields.has(key)) throw new Error(`${folder}: front matter misses '${key}'`);
	}
	const field = (key: string) => fields.get(key) ?? "";
	return {
		id: field("id"),
		title: field("title"),
		summary: field("summary"),
		tags: parseList(field("tags")),
		module: field("module"),
		test: field("test"),
		bench: fields.get("bench"),
		requires: parseList(field("requires")),
		original: fields.get("original"),
		folder,
		body: match[2],
	};
}

export function readCatalog(root: string): Solution[] {
	return fs
		.readdirSync(root, { withFileTypes: true })
		.filter((entry) => entry.isDirectory() && fs.existsSync(path.join(root, entry.name, "SOLUTION.md")))
		.map((entry) => readSolution(path.join(root, entry.name)))
		.sort((a, b) => a.id.localeCompare(b.id));
}

/** Problems with one solution's shape, as messages; empty when it is valid. */
export function validate(solution: Solution, ids: Set<string>): string[] {
	const problems: string[] = [];
	if (solution.id !== path.basename(solution.folder)) problems.push(`id '${solution.id}' does not match its folder`);
	for (const file of [solution.module, solution.test, solution.bench]) {
		if (file !== undefined && !fs.existsSync(path.join(solution.folder, file))) problems.push(`missing file ${file}`);
	}
	for (const id of solution.requires) if (!ids.has(id)) problems.push(`requires unknown solution '${id}'`);
	for (const section of requiredSections) {
		if (!new RegExp(`^## ${section}$`, "m").test(solution.body)) problems.push(`missing section '## ${section}'`);
	}
	return problems;
}

export function matches(solution: Solution, words: string[]): boolean {
	const haystack = [solution.id, solution.title, solution.summary, ...solution.tags].join(" ").toLowerCase();
	return words.every((word) => haystack.includes(word.toLowerCase()));
}
