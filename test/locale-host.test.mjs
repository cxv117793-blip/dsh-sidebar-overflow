import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { loadClient } from "./helpers/load-client.mjs";

function fakeLocale(initial = "zh") {
	const dictionaries = new Map();
	let active = initial;
	const locale = {
		active,
		registerCalls: [],
		register(namespace, localeOrDicts, dict) {
			const pairs =
				typeof localeOrDicts === "string" ? [[localeOrDicts, dict]] : Object.entries(localeOrDicts);
			const bucket = dictionaries.get(namespace) || new Map();
			dictionaries.set(namespace, bucket);
			for (const [language, entries] of pairs) {
				assert.equal(typeof entries, "object", "dictionary must be a flat key/value object");
				assert.equal(typeof entries.title, "string", "dictionary values must be strings, not nested locales");
				if (bucket.has(language)) throw new Error(`locale namespace "${namespace}" already has locale "${language}"`);
				bucket.set(language, entries);
			}
			locale.registerCalls.push({ namespace, pairs });
			return () => {
				for (const [language, entries] of pairs) {
					if (bucket.get(language) === entries) bucket.delete(language);
				}
			};
		},
		bind(namespace) {
			return (key, params) => {
				const template =
					(dictionaries.get(namespace) || new Map()).get(active)?.[key] ??
					(dictionaries.get(namespace) || new Map()).get("en")?.[key] ??
					key;
				if (!params) return template;
				return template.replace(/\{(\w+)\}/g, (match, name) =>
					name in params ? String(params[name]) : match
				);
			};
		},
		setActive(next) {
			active = next;
		},
	};
	return locale;
}

test("locale dictionaries register as flat per-language pairs for all eight DSH locales", () => {
	const { testing } = loadClient();
	const locale = fakeLocale("zh");
	const languages = ["zh", "en", "ja", "es", "fr", "de", "ru", "pt"];
	const dispose = testing.registerDictionaries(locale, testing.NS, testing.DICTIONARIES);

	assert.equal(locale.registerCalls.length, languages.length);
	assert.deepEqual(
		locale.registerCalls.map((call) => call.pairs[0][0]).sort(),
		[...languages].sort()
	);
	for (const call of locale.registerCalls) {
		assert.equal(call.namespace, testing.NS);
		assert.equal(typeof call.pairs[0][1], "object");
	}

	const t = locale.bind(testing.NS);
	assert.equal(t("hiddenGroup"), "已收进「更多」");
	assert.equal(t("hide"), "收进「更多」");
	assert.equal(t("footerHint"), testing.zh.footerHint);
	assert.equal(t("hideNamed", { name: "音乐" }), "把「音乐」收进「更多」");
	assert.notEqual(t("title"), "title");

	locale.setActive("en");
	assert.equal(t("hiddenGroup"), "Collected into More");
	assert.equal(t("saveFailed"), testing.en.saveFailed);
	assert.equal(t("showNamed", { name: "Music" }), "Show Music in the sidebar");

	locale.setActive("ja");
	assert.equal(t("hiddenGroup"), testing.ja.hiddenGroup);
	assert.equal(t("hideNamed", { name: "音楽" }), "「音楽」を「その他」に収納");
	locale.setActive("pt");
	assert.equal(t("hiddenGroup"), testing.pt.hiddenGroup);

	const zhKeys = Object.keys(testing.zh).sort();
	const placeholders = (text) => (text.match(/\{\w+\}/g) || []).sort();
	for (const language of languages) {
		const dictionary = testing.DICTIONARIES[language];
		assert.deepEqual(Object.keys(dictionary).sort(), zhKeys, `${language} key set`);
		for (const key of zhKeys) {
			assert.equal(typeof dictionary[key], "string", `${language}.${key}`);
			assert.ok(dictionary[key].length > 0, `${language}.${key} is non-empty`);
			assert.deepEqual(
				placeholders(dictionary[key]),
				placeholders(testing.zh[key]),
				`${language}.${key} keeps the same placeholders`
			);
		}
	}

	dispose();
	assert.equal(t("hiddenGroup"), "hiddenGroup", "disposer removes this namespace's dictionaries");
});

test("host half remains a declarative volatile Config provider", async () => {
	const host = await import("../lib/index.js");
	assert.equal(host.name, "dsh-sidebar-overflow");
	assert.deepEqual(host.inject, []);
	assert.equal(typeof host.apply, "function");
	assert.equal(host.apply(), undefined);
	assert.ok(host.Config);
	assert.throws(() => host.Config({ hidden: [42] }), /expected string/i);
	assert.doesNotThrow(() => host.Config({ hidden: ["panel:music", "footer:0"] }));
});

test("client manifest injects only the runtime packages this plugin actually uses", () => {
	const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
	const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
	assert.deepEqual(pkg.dsh.client.inject, [
		"@deepseek-ai/dsh-client-locale",
		"@deepseek-ai/dsh-client-ui-slots",
	]);
	assert.equal(pkg.dsh.client.inject.includes("@deepseek-ai/dsh-client-store"), false);
});

test("duplicate locale dictionaries from a hot-replaced instance do not abort plugin registration", () => {
	const { testing } = loadClient();
	const locale = fakeLocale("zh");
	// 模拟旧模块实例仍占着 zh 字典：官方 register 会抛 duplicate，新实例应继续注册其它语言。
	locale.register(testing.NS, "zh", { title: "旧版" });
	const errors = [];
	const dispose = testing.registerDictionaries(locale, testing.NS, { zh: testing.zh, en: testing.en }, (language, error) => {
		errors.push([language, String(error && error.message ? error.message : error)]);
	});
	assert.equal(errors.length, 1);
	assert.equal(errors[0][0], "zh");
	assert.equal(locale.bind(testing.NS)("title"), "旧版");
	locale.setActive("en");
	assert.equal(locale.bind(testing.NS)("retrySave"), "Retry now", "other locale still registers normally");
	assert.doesNotThrow(dispose);
});
