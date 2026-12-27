import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
const changelog = fs.readFileSync(path.join(root, "CHANGELOG.md"), "utf8");

assert.equal(pkg.name, "dsh-sidebar-overflow");
assert.match(pkg.version, /^\d+\.\d+\.\d+$/, "package version must be stable semver");
assert.ok(changelog.includes(`## ${pkg.version} `), `CHANGELOG must contain a section for ${pkg.version}`);
assert.ok(readme.includes(`release-v${pkg.version}-`), `README badge must mention v${pkg.version}`);
for (const script of ["check", "test", "benchmark", "release:check"]) {
	assert.equal(typeof pkg.scripts?.[script], "string", `package script ${script}`);
}
for (const relative of ["./lib/index.js", "./lib/client.js", pkg.dsh?.bundle?.patch]) {
	assert.ok(relative, "manifest entry exists");
	assert.equal(fs.existsSync(path.join(root, relative)), true, `${relative} exists`);
}

// Windows Node 24 rejects spawning .cmd shims directly (EINVAL). npm run sets
// npm_execpath to its JS CLI, so execute that with the current Node runtime.
const packArgs = ["pack", "--dry-run", "--json", "--ignore-scripts"];
const stdout = (
	process.env.npm_execpath
		? execFileSync(process.execPath, [process.env.npm_execpath, ...packArgs], { cwd: root, encoding: "utf8" })
		: execFileSync(process.platform === "win32" ? "npm.cmd" : "npm", packArgs, { cwd: root, encoding: "utf8" })
).replace(/^\uFEFF/, "");
const [packed] = JSON.parse(stdout);
assert.equal(packed.name, pkg.name);
assert.equal(packed.version, pkg.version);
const files = new Set(packed.files.map((file) => file.path));
const required = [
	"package.json",
	"README.md",
	"CHANGELOG.md",
	"LICENSE",
	"icon.svg",
	"cordis.patch.yml",
	"lib/index.js",
	"lib/client.js",
	"locale/en.json",
	"locale/zh.json",
	"locale/ja.json",
	"locale/es.json",
	"locale/fr.json",
	"locale/de.json",
	"locale/ru.json",
	"locale/pt.json",
];
for (const relative of required) assert.ok(files.has(relative), `packed file missing: ${relative}`);
for (const relative of files) {
	assert.equal(
		relative.startsWith("test/") || relative.startsWith("scripts/") || relative.startsWith("docs/") || relative.startsWith(".github/"),
		false,
		`development-only file leaked into package: ${relative}`
	);
}
console.log(`release check ok: ${pkg.name}@${pkg.version}, ${files.size} packed files, ${packed.size} bytes`);
