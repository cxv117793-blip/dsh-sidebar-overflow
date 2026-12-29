import assert from "node:assert/strict";
import test from "node:test";
import {
	createStaticReact,
	findAll,
	findNode,
	loadClient,
	mountComponent,
	textOf,
	walkHost,
} from "./helpers/load-client.mjs";
import { createComputedStyle, createFooterDocument, createFooterSlotDocument } from "./helpers/mock-dom.mjs";

const settle = async (turns = 4) => {
	for (let i = 0; i < turns; i += 1) await new Promise((resolve) => setImmediate(resolve));
};

function translator(dictionary) {
	return (key, params) => {
		const template = dictionary[key] ?? key;
		if (!params) return template;
		return template.replace(/\{(\w+)\}/g, (match, name) => (name in params ? String(params[name]) : match));
	};
}

function makeForm(initialHidden = [], options = {}) {
	let snapshot = {
		status: options.status || "ready",
		writable: options.writable !== false,
		revision: 1,
		value: { hidden: [...initialHidden] },
	};
	const calls = [];
	const form = {
		calls,
		getSnapshot: () => snapshot,
		subscribe: () => () => {},
		mutate(ops, revision) {
			calls.push({ ops, revision });
			if (options.mutate) return options.mutate(ops, revision, (nextHidden) => {
				snapshot = {
					...snapshot,
					revision: revision + 1,
					value: { hidden: [...nextHidden] },
				};
			});
			assert.equal(ops[0].op, "set");
			assert.deepEqual(Array.from(ops[0].path), ["hidden"]);
			snapshot = {
				...snapshot,
				revision: revision + 1,
				value: { hidden: [...ops[0].value] },
			};
			return Promise.resolve(true);
		},
	};
	return form;
}

function mountMenu(options = {}) {
	const runtime = createStaticReact();
	const loaded = loadClient({
		react: runtime.react,
		globals: options.globals,
	});
	const hidden = options.hidden || [];
	const form = options.form || makeForm(hidden, options.formOptions);
	const rows = options.rows || [
		{ id: "plugins", label: "插件", active: true },
		{ id: "music", label: "音乐", active: false },
		{ id: "ssh", label: "SSH" },
		{ id: "market", label: "插件市场", active: true },
	];
	const pins = options.pins || { apply() {}, release() {}, setPinned() {} };
	const pinnedChanges = [];
	const opened = [];
	let dismissed = 0;
	const props = {
		entries: rows,
		onOpen: (id) => opened.push(id),
		onPinnedChange: (id, pinned) => pinnedChanges.push([id, pinned]),
		onDismiss: () => {
			dismissed += 1;
		},
		t: translator(loaded.testing.zh),
		...(options.embedded ? { embedded: true } : {}),
		overflow: {
			form,
			pins,
			ctx: options.ctx || {},
			...(options.nativeSync ? { nativeSync: options.nativeSync } : {}),
			...(options.nativeMenu === undefined ? {} : { nativeMenu: options.nativeMenu }),
			...(options.footerEntryIds ? { footerEntryIds: options.footerEntryIds } : {}),
			...(options.overflowT ? { t: options.overflowT } : {}),
		},
	};
	const view = mountComponent(runtime, loaded.testing.OverflowMenu, props);
	return {
		loaded,
		testing: loaded.testing,
		form,
		pins,
		pinnedChanges,
		opened,
		get dismissed() {
			return dismissed;
		},
		props,
		view,
	};
}

test("menu renders localized Chinese labels, named actions, and treats residual panel:plugins as stale", () => {
	const { view, testing } = mountMenu({
		hidden: [
			"panel:plugins",
			"panel:music",
			"panel:gone",
			"panel:",
			"footer:",
			"footer:01",
			"weird",
			"panel:music",
		],
		rows: [
			{ id: "plugins", label: "插件", active: true },
			{ id: "music", label: "音乐", active: false },
			{ id: "ssh", label: "SSH", pinned: false },
			{ id: "market", label: "插件市场", active: true },
		],
	});
	const tree = view.tree;
	const allText = textOf(tree);
	assert.match(allText, /已收进「更多」 · 2/);
	assert.match(allText, /留在侧边栏 · 2/);
	assert.match(allText, new RegExp(testing.zh.staleHidden.replace("{n}", "6")));
	assert.equal(allText.includes("hiddenGroup"), false, "raw locale keys must not leak to the UI");
	assert.equal(allText.includes("restoreAll"), false);
	assert.equal(allText.includes("footerHint"), false);

	const buttons = findAll(tree, (node) => node.type === "button");
	const names = buttons.map((button) => button.props["aria-label"]).filter(Boolean);
	assert.ok(names.includes("把「音乐」显示到侧边栏"));
	assert.ok(names.includes("把「SSH」显示到侧边栏"), "official manual unpin is restorable from this menu");
	assert.ok(names.includes("把「插件市场」收进「更多」"));
	assert.ok(names.includes("该面板不能收起。"));

	const pluginHide = buttons.find((button) => button.props["aria-label"] === "该面板不能收起。");
	assert.equal(pluginHide.props.disabled, true);
	const musicRow = buttons.find((button) => button.props.title === "音乐");
	assert.equal(musicRow.props.children[0].props["data-active"], "false");
	assert.equal(musicRow.props.children[0].props["aria-hidden"], "true");
	// panel:plugins 虽在历史配置里，只能进入失效提示和“留在侧边栏”，不能出现在已收起行。
	const hiddenActionCount = buttons.filter((button) => /^把「.+」显示到侧边栏$/.test(button.props["aria-label"] || "")).length;
	assert.equal(hiddenActionCount, 2);
	assert.equal(findNode(tree, (node) => node.props && node.props.role === "alert"), undefined);
});

test("server-side-name search filters panels and shows the dedicated empty state", () => {
	const { view } = mountMenu({ hidden: ["panel:music"] });
	let tree = view.tree;
	const input = findNode(tree, (node) => node.type === "input");
	assert.equal(input.props.autoFocus, true, "opening the menu should put the caret in search");
	input.props.onChange({ target: { value: "不存在" } });
	tree = view.rerender();
	assert.match(textOf(tree), /没有匹配的面板/);
	assert.equal(findAll(tree, (node) => node.type === "button" && /^把「/.test(node.props["aria-label"] || "")).length, 0);

	const again = findNode(tree, (node) => node.type === "input");
	again.props.onChange({ target: { value: "音乐" } });
	tree = view.rerender();
	const labels = findAll(tree, (node) => node.type === "button" && node.props["aria-label"]).map(
		(node) => node.props["aria-label"]
	);
	assert.deepEqual(labels, ["把「音乐」显示到侧边栏"]);
	assert.equal(textOf(tree).includes("插件市场"), false);
});

test("footer group keeps heading and hint separate and names each action", () => {
	const dom = createFooterDocument();
	const { view, testing } = mountMenu({
		globals: { document: dom.document, getComputedStyle: createComputedStyle() },
		hidden: ["footer:1"],
	});
	const tree = view.tree;
	const hint = findNode(tree, (node) => node.type === "p" && node.props.children === testing.zh.footerHint);
	assert.ok(hint);
	assert.match(hint.props.className, /dso-note/);
	const title = findAll(tree, (node) => node.props && node.props.className === "dso-groupTitle");
	assert.equal(title.some((node) => textOf(node).includes(testing.zh.footerHint)), false);
	const buttons = findAll(tree, (node) => node.type === "button" && node.props["aria-label"]).map(
		(node) => node.props["aria-label"]
	);
	assert.ok(buttons.includes("把「用量 58.8M tokens」收进「更多」"));
	assert.ok(buttons.includes("把「余额」显示到侧边栏"));
	assert.match(textOf(tree), /底部工具区 · 2/);
});

test("a failed write shows an alert, leaves visual state untouched, and never calls pins.apply", async () => {
	const { view, props, testing, pins } = mountMenu();
	let pinApplied = 0;
	pins.apply = () => {
		pinApplied += 1;
		return true;
	};
	props.overflow.form.mutate = async () => false;
	let tree = view.tree;
	const hide = findNode(tree, (node) => node.props && node.props["aria-label"] === "把「插件市场」收进「更多」");
	hide.props.onClick();
	await settle();
	tree = view.rerender();
	const alert = findNode(tree, (node) => node.props && node.props.role === "alert");
	assert.ok(alert);
	assert.equal(textOf(alert), testing.zh.saveFailed);
	const scroll = findNode(tree, (node) => node.props && node.props.className === "dso-scroll");
	assert.equal(findNode(scroll, (node) => node.props && node.props.role === "alert"), undefined, "error is outside scroll area");
	assert.equal(pinApplied, 0);
	assert.equal(textOf(tree).includes("已收进「更多」"), false);
	assert.equal(props.overflow.form.getSnapshot().value.hidden.length, 0);
});

test("successful click writes config, updates pin ownership, and notifies the official store callback", async () => {
	const { view, form, pins, pinnedChanges } = mountMenu();
	const applied = [];
	const explicit = [];
	pins.apply = (hidden) => {
		applied.push([...hidden]);
		return true;
	};
	pins.setPinned = (...args) => explicit.push(args);
	let tree = view.tree;
	const hide = findNode(tree, (node) => node.props && node.props["aria-label"] === "把「插件市场」收进「更多」");
	hide.props.onClick();
	await settle();
	tree = view.rerender();
	assert.deepEqual(form.getSnapshot().value.hidden, ["panel:market"]);
	assert.deepEqual(applied, [["panel:market"]]);
	assert.deepEqual(pinnedChanges, [["market", false]]);
	assert.ok(findNode(tree, (node) => node.props && node.props["aria-label"] === "把「插件市场」显示到侧边栏"));
	assert.equal(findNode(tree, (node) => node.props && node.props.role === "alert"), undefined);
	const live = findNode(tree, (node) => node.props && node.props.className === "dso-srOnly" && node.props.role === "status");
	assert.equal(textOf(live), "已把「插件市场」收进「更多」。");
});

test("rapid successive toggles serialize against the latest revision without losing updates", async () => {
	const gates = [];
	const form = makeForm([], {
		mutate(ops, revision, commit) {
			return new Promise((resolve) => {
				gates.push(() => {
					commit(ops[0].value);
					resolve(true);
				});
			});
		},
	});
	const { view, pins } = mountMenu({ form, rows: [
		{ id: "plugins", label: "插件" },
		{ id: "music", label: "音乐" },
		{ id: "market", label: "插件市场" },
	] });
	const applied = [];
	pins.apply = (hidden) => {
		applied.push([...hidden]);
		return true;
	};
	const tree = view.tree;
	const hideMusic = findNode(tree, (node) => node.props && node.props["aria-label"] === "把「音乐」收进「更多」");
	const hideMarket = findNode(tree, (node) => node.props && node.props["aria-label"] === "把「插件市场」收进「更多」");
	hideMusic.props.onClick();
	hideMarket.props.onClick();
	await settle();
	assert.equal(gates.length, 1, "second write waits for the first");
	gates[0]();
	await settle(6);
	assert.equal(gates.length, 2, "second write starts only after revision advances");
	assert.equal(form.calls[1].revision, 2);
	gates[1]();
	await settle(6);
	assert.deepEqual(form.getSnapshot().value.hidden, ["panel:music", "panel:market"]);
	assert.deepEqual(applied, [["panel:music"], ["panel:music", "panel:market"]]);
});

test("native DSH menu mode delegates unpinned rows, avoids duplicate restore controls, and restores all", async () => {
	const { view, form, pins, testing } = mountMenu({
		nativeMenu: true,
		hidden: ["panel:music"],
		rows: [
			{ id: "plugins", label: "插件", active: true },
			{ id: "music", label: "音乐", pinned: false },
			{ id: "ssh", label: "SSH", pinned: false },
			{ id: "market", label: "插件市场", active: true },
		],
	});
	let restored = 0;
	pins.restoreAll = () => {
		restored += 1;
		return true;
	};
	let tree = view.tree;
	const text = textOf(tree);
	assert.match(text, /未固定到侧栏的入口由 DSH 自带列表管理/);
	assert.match(text, /已收进「更多」 · 2/);
	assert.match(text, /留在侧边栏 · 2/);
	const actionNames = findAll(tree, (node) => node.type === "button" && node.props["aria-label"]).map(
		(node) => node.props["aria-label"]
	);
	assert.equal(actionNames.some((name) => name === "把「音乐」显示到侧边栏"), false, "native row is not duplicated");
	assert.equal(actionNames.some((name) => name === "把「SSH」显示到侧边栏"), false, "manual native unpin is not duplicated");
	assert.ok(actionNames.includes("把「插件市场」收进「更多」"));
	assert.equal(findNode(tree, (node) => node.type === "button" && node.props.title === "音乐"), undefined);

	const restore = findNode(tree, (node) => node.type === "button" && textOf(node) === testing.zh.restoreAll);
	assert.ok(restore);
	restore.props.onClick();
	await settle();
	tree = view.rerender();
	assert.equal(restored, 1, "explicit Restore all also repins natively unpinned rows");
	assert.deepEqual(form.getSnapshot().value.hidden, []);
	const live = findNode(tree, (node) => node.props && node.props.className === "dso-srOnly");
	assert.equal(textOf(live), testing.zh.restoredAllStatus);
});

test("footer-only hiding does not show the no-hidden message and a footer restore updates live status", async () => {
	const dom = createFooterDocument();
	const { view, form, testing } = mountMenu({
		globals: { document: dom.document, getComputedStyle: createComputedStyle() },
		hidden: [],
	});
	let tree = view.tree;
	assert.ok(textOf(tree).includes(testing.zh.noHidden), "empty config genuinely has nothing hidden");
	const hideFooter = findNode((tree = view.rerender()), (node) => node.props && node.props["aria-label"] === "把「余额」收进「更多」");
	hideFooter.props.onClick();
	await settle();
	tree = view.rerender();
	assert.deepEqual(form.getSnapshot().value.hidden, ["footer:1"]);
	assert.equal(dom.item1.style.display, "none");
	assert.equal(textOf(tree).includes(testing.zh.noHidden), false, "a hidden footer is still something collected");
	assert.match(textOf(tree), /底部工具区 · 2/);
});

test("cleanup stale entries removes only orphans and keeps valid panel/footer selections", async () => {
	const dom = createFooterDocument();
	const { view, form, testing, loaded, pins } = mountMenu({
		globals: { document: dom.document, getComputedStyle: createComputedStyle() },
		hidden: ["panel:music", "footer:1", "panel:gone", "footer:99", "junk"],
	});
	loaded.testing.applyFooterHidden(form.getSnapshot().value.hidden);
	let restored = 0;
	pins.restoreAll = () => {
		restored += 1;
		return true;
	};
	let tree = view.tree;
	const text = textOf(tree);
	assert.match(text, /已收进「更多」 · 1/);
	assert.ok(text.includes(testing.zh.staleHidden.replace("{n}", "3")));
	assert.equal(dom.item1.style.display, "none", "initial render applied valid footer hide");
	const cleanup = findNode(tree, (node) => node.type === "button" && textOf(node) === testing.zh.cleanupStale);
	assert.ok(cleanup);
	cleanup.props.onClick();
	await settle();
	tree = view.rerender();
	assert.deepEqual(form.getSnapshot().value.hidden, ["panel:music", "footer:1"]);
	assert.equal(restored, 0, "cleanup does not repin valid entries");
	assert.ok(textOf(tree).includes(testing.zh.cleanedStatus));
	assert.equal(findNode(tree, (node) => node.type === "button" && textOf(node) === testing.zh.cleanupStale), undefined);
	assert.equal(dom.item1.style.display, "none");

	const restoreAll = findNode(tree, (node) => node.type === "button" && textOf(node) === testing.zh.restoreAll);
	restoreAll.props.onClick();
	await settle();
	view.rerender();
	assert.deepEqual(form.getSnapshot().value.hidden, []);
	assert.equal(restored, 1);
	assert.equal(dom.item1.style.display, "", "Restore all releases footer too");
});

test("activating a collected row name opens it without writing config or changing pin state", () => {
	const mounted = mountMenu({
		hidden: ["panel:music"],
		rows: [
			{ id: "plugins", label: "插件" },
			{ id: "music", label: "音乐", active: false, pinned: false },
			{ id: "market", label: "插件市场", active: true },
		],
	});
	const { view, form, opened, pinnedChanges, testing } = mounted;
	const tree = view.tree;
	const main = findAll(tree, (node) => node.type === "button" && node.props.title === "音乐").find(
		(node) => node.props.role === "menuitem"
	);
	assert.ok(main);
	assert.equal(main.props["aria-current"], undefined);
	main.props.onClick();
	assert.deepEqual(opened, ["music"]);
	assert.equal(mounted.dismissed, 1);
	assert.equal(form.calls.length, 0, "opening a collected panel must not persist or toggle pin state");
	assert.deepEqual(pinnedChanges, []);
	const locked = findNode(view.tree, (node) => node.props && node.props.title === testing.zh.locked);
	assert.equal(locked.props.disabled, true, "the separate plugins lock remains explicit and disabled");
});

test("loading state is announced and all mutating actions are disabled", () => {
	const { view, testing } = mountMenu({ formOptions: { status: "loading" } });
	const tree = view.tree;
	const loading = findNode(tree, (node) => node.type === "p" && textOf(node) === testing.zh.loading);
	assert.ok(loading);
	const actions = findAll(tree, (node) => node.type === "button" && /\bdso-act\b/.test(node.props.className || ""));
	assert.ok(actions.length >= 4);
	assert.equal(actions.every((button) => button.props.disabled === true), true);
});

test("search input keeps text-navigation keys away from the official menu handler", () => {
	const { view } = mountMenu();
	const input = findNode(view.tree, (node) => node.type === "input");
	for (const key of ["Home", "End", "ArrowLeft", "ArrowRight"]) {
		let stopped = 0;
		input.props.onKeyDown({ key, stopPropagation: () => (stopped += 1) });
		assert.equal(stopped, 1, key);
	}
	for (const key of ["Escape", "Enter", "Tab"]) {
		let stopped = 0;
		input.props.onKeyDown({ key, stopPropagation: () => (stopped += 1) });
		assert.equal(stopped, 0, `${key} stays available to Menu/host`);
	}
});

test("after collecting in native mode, focus falls back to the official pin action for that entry", () => {
	let focused = false;
	let activeElement = null;
	const nonFocusable = {
		classList: { contains: () => false },
		getAttribute: (name) => (name === "aria-label" ? "音乐不可聚焦的占位元素" : null),
		focus() {
			/* 非按钮/无可聚焦性：真实浏览器不会改变 activeElement */
		},
	};
	const nativePin = {
		classList: { contains: () => false },
		getAttribute: (name) => (name === "aria-label" ? "将音乐固定到侧边栏" : null),
		focus() {
			focused = true;
			activeElement = this;
		},
	};
	const document = {
		querySelector: () => null,
		querySelectorAll: (selector) => (selector === ".dso-act" ? [] : [nativePin, nonFocusable]),
		get activeElement() {
			return activeElement;
		},
	};
	const { testing } = loadClient({
		globals: { document },
		timers: {
			setTimeout: (fn) => {
				fn();
				return 1;
			},
			clearTimeout: () => {},
			setInterval: () => 1,
			clearInterval: () => {},
		},
	});
	testing.focusMenuControl("show", "panel:music", "音乐");
	assert.equal(focused, true, "focusable native pin must receive focus when the plugin row is unmounted");
	assert.equal(activeElement, nativePin, "non-focusable candidates are rejected by verifying activeElement");
});

test("native persistence failure is visible outside the scroll area with a working Retry now action", () => {
	let snapshot = { status: "error", pending: 2, attempt: 3 };
	let retried = 0;
	const nativeSync = {
		store: {
			getSnapshot: () => snapshot,
			subscribe: () => () => {},
		},
		retry: () => {
			retried += 1;
		},
	};
	const { view, testing } = mountMenu({ nativeSync, hidden: ["panel:music"] });
	let tree = view.tree;
	const alert = findNode(tree, (node) => node.props && node.props.className === "dso-persist");
	assert.ok(alert);
	assert.equal(alert.props.role, "alert");
	assert.ok(textOf(alert).includes(testing.zh.nativeSaveFailed.replace("{n}", "2")));
	const scroll = findNode(tree, (node) => node.props && node.props.className === "dso-scroll");
	assert.equal(findNode(scroll, (node) => node.props && node.props.className === "dso-persist"), undefined);
	const retry = findNode(alert, (node) => node.type === "button" && textOf(node) === testing.zh.retrySave);
	retry.props.onClick();
	assert.equal(retried, 1);

	// 手动重试进行中：错误警告收起，改为屏读「正在保存」状态。
	snapshot = { status: "saving", pending: 2, attempt: 3 };
	tree = view.rerender();
	assert.equal(findNode(tree, (node) => node.props && node.props.className === "dso-persist"), undefined);
	const saving = findNode(tree, (node) => node.props && node.props.className === "dso-srOnly");
	assert.equal(textOf(saving), testing.zh.nativeSaving.replace("{n}", "2"));
	assert.equal(saving.props.role, "status");
});

test("restoreOwned removes only owned panel keys and valid footer hides, leaving native manual unpins in place", async () => {
	const dom = createFooterDocument();
	const { view, form, pins, testing } = mountMenu({
		globals: { document: dom.document, getComputedStyle: createComputedStyle() },
		hidden: ["panel:music", "footer:1", "panel:gone"],
	});
	pins.ownedIds = () => ["music"];
	const applied = [];
	let ownedRestored = 0;
	let allRestored = 0;
	pins.apply = (hidden) => {
		applied.push([...hidden]);
		return true;
	};
	pins.restoreOwned = () => {
		ownedRestored += 1;
		return true;
	};
	pins.restoreAll = () => {
		allRestored += 1;
		return true;
	};
	let tree = view.tree;
	const restoreOwned = findNode(tree, (node) => node.type === "button" && textOf(node) === testing.zh.restoreOwned);
	assert.ok(restoreOwned, "owned split action is shown");
	restoreOwned.props.onClick();
	await settle();
	tree = view.rerender();
	assert.deepEqual(form.getSnapshot().value.hidden, ["panel:gone"], "owned panel and valid footer released; orphan kept");
	assert.deepEqual(applied, [["panel:gone"]]);
	assert.equal(ownedRestored, 1);
	assert.equal(allRestored, 0, "restore owned must not invoke pin-all");
	assert.ok(findNode(tree, (node) => node.props && node.props.className === "dso-srOnly" && textOf(node) === testing.zh.restoredOwnedStatus));
});

test("native mode labels search as pinned-panel-only while legacy mode keeps general search", () => {
	const native = mountMenu({ nativeMenu: true, hidden: [] });
	const nativeInput = findNode(native.view.tree, (node) => node.type === "input");
	assert.equal(nativeInput.props.placeholder, native.testing.zh.searchPinned);
	assert.equal(nativeInput.props["aria-label"], native.testing.zh.searchPinned);
	const legacy = mountMenu({ hidden: [] });
	const legacyInput = findNode(legacy.view.tree, (node) => node.type === "input");
	assert.equal(legacyInput.props.placeholder, legacy.testing.zh.search);
});

const SLOT_IDS = ["cordis-panel", "workbuddy-row", "redteam-toggle", "dsh-sidebar-overflow.probe"];

test("footer toggles write stable footer-entry keys, migrate legacy index keys, and hide the mapped button", async () => {
	const dom = createFooterSlotDocument();
	const { view, form } = mountMenu({
		globals: { document: dom.document, getComputedStyle: createComputedStyle() },
		hidden: ["footer:0"],
		footerEntryIds: () => SLOT_IDS,
	});
	let tree = view.tree;
	// 旧键 footer:0 仍显示为已收起。
	assert.ok(findNode(tree, (node) => node.props && node.props["aria-label"] === "把「用量 58.8M tokens」显示到侧边栏"));
	assert.ok(findNode(tree, (node) => node.props && node.props["aria-label"] === "把「RedTeam」收进「更多」"));

	const hideRed = findNode(tree, (node) => node.props && node.props["aria-label"] === "把「RedTeam」收进「更多」");
	hideRed.props.onClick();
	await settle();
	tree = view.rerender();
	assert.deepEqual(form.getSnapshot().value.hidden, ["footer:0", "footer-entry:redteam-toggle"]);
	assert.equal(dom.item2.style.display, "none", "stable key hides the mapped button");
	assert.equal(dom.item0.style.display, "none", "the legacy footer:0 hide is still applied to its item");

	const showCost = findNode(tree, (node) => node.props && node.props["aria-label"] === "把「用量 58.8M tokens」显示到侧边栏");
	showCost.props.onClick();
	await settle();
	tree = view.rerender();
	assert.deepEqual(form.getSnapshot().value.hidden, ["footer-entry:redteam-toggle"]);
	assert.equal(dom.item0.style.display, "inline-flex", "restoring removes the legacy index key");
	assert.equal(dom.item2.style.display, "none", "the stable-key hide remains applied");
});

test("cleanup removes stale stable footer-entry keys but keeps valid ones", async () => {
	const dom = createFooterSlotDocument();
	const { view, form, testing } = mountMenu({
		globals: { document: dom.document, getComputedStyle: createComputedStyle() },
		hidden: ["panel:gone", "footer:0", "footer-entry:redteam-toggle", "footer-entry:gone"],
		footerEntryIds: () => SLOT_IDS,
	});
	let tree = view.tree;
	assert.match(textOf(tree), /另有 2 个条目已失效或无法识别/);
	const cleanup = findNode(tree, (node) => node.type === "button" && textOf(node) === testing.zh.cleanupStale);
	cleanup.props.onClick();
	await settle();
	tree = view.rerender();
	assert.deepEqual(form.getSnapshot().value.hidden, ["footer:0", "footer-entry:redteam-toggle"]);
});

test("restoreOwned removes valid stable footer keys but keeps stale entry keys for cleanup", async () => {
	const dom = createFooterSlotDocument();
	const { view, form, pins, testing } = mountMenu({
		globals: { document: dom.document, getComputedStyle: createComputedStyle() },
		hidden: ["panel:music", "footer:0", "footer-entry:redteam-toggle", "footer-entry:gone", "panel:gone"],
		footerEntryIds: () => SLOT_IDS,
	});
	pins.ownedIds = () => ["music"];
	pins.apply = () => true;
	const restoreOwned = findNode(view.tree, (node) => node.type === "button" && textOf(node) === testing.zh.restoreOwned);
	restoreOwned.props.onClick();
	await settle();
	assert.deepEqual(form.getSnapshot().value.hidden, ["footer-entry:gone", "panel:gone"]);
});

test("footer falls back to index keys when the slot registry exposes no entry ids", async () => {
	const dom = createFooterDocument();
	const { view, form } = mountMenu({
		globals: { document: dom.document, getComputedStyle: createComputedStyle() },
		hidden: [],
	});
	const hide = findNode(view.tree, (node) => node.props && node.props["aria-label"] === "把「余额」收进「更多」");
	hide.props.onClick();
	await settle();
	assert.deepEqual(form.getSnapshot().value.hidden, ["footer:1"]);
});

test("menu prefers the plugin-local translator injected in overflow", () => {
	const local = (key) => `LOCAL:${key}`;
	const { view } = mountMenu({ overflowT: local });
	const root = view.tree;
	assert.equal(root.props["aria-label"], "LOCAL:title");
});

test("DSH 0.4.0-rc.1 menu entries without the locked plugins row still render and keep panel:plugins stale", () => {
	const rows = [
		{ id: "music", label: "音乐", active: false },
		{ id: "ssh", label: "SSH" },
		{ id: "market", label: "插件市场", active: true },
	];
	const { view } = mountMenu({ rows, nativeMenu: true, hidden: ["panel:plugins", "panel:ssh"] });
	const tree = view.tree;
	assert.ok(findNode(tree, (node) => node.props && node.props["aria-label"] === "把「音乐」收进「更多」"));
	assert.equal(findNode(tree, (node) => node.props && node.props["aria-label"] === "把「插件」收进「更多」"), undefined);
	assert.match(textOf(tree), /另有 1 个条目已失效或无法识别/);
});

test("native customization detection accepts the separate 0.4.0-rc.1 entry-customization registration", () => {
	const { testing } = loadClient();
	const withNative = { slots: { entriesOfSlot: () => [{ options: { id: "entry-customization" } }] } };
	assert.equal(testing.hasNativeCustomization(withNative), true);
	const withoutNative = { slots: { entriesOfSlot: () => [{ options: { id: "dsh-sidebar-overflow.menu" } }] } };
	assert.equal(testing.hasNativeCustomization(withoutNative), false);
});

test("native mode marks the root and keeps search plus alerts in a sticky head outside the scroll area", () => {
	const nativeSync = {
		store: {
			getSnapshot: () => ({ status: "error", pending: 2, attempt: 3 }),
			subscribe: () => () => {},
		},
		retry: () => {},
	};
	const native = mountMenu({ nativeMenu: true, nativeSync, hidden: ["panel:music"] });
	const root = native.view.tree;
	assert.equal(root.props.className, "dso-menu dso-menu--native", "native mode adds the separator modifier");
	const head = findNode(root, (node) => node.props && node.props.className === "dso-head");
	assert.ok(head, "search and alerts live in the sticky head");
	assert.ok(findNode(head, (node) => node.type === "input"), "search input is inside the head");
	assert.ok(findNode(head, (node) => node.props && node.props.className === "dso-persist"), "persistence alert is inside the head");
	const scroll = findNode(root, (node) => node.props && node.props.className === "dso-scroll");
	assert.equal(findNode(scroll, (node) => node.type === "input"), undefined, "search never scrolls with the list");
	assert.equal(findNode(scroll, (node) => node.props && node.props.className === "dso-persist"), undefined);

	const legacy = mountMenu({ hidden: [] });
	assert.equal(legacy.view.tree.props.className, "dso-menu", "legacy mode draws no top separator");
	assert.ok(findNode(legacy.view.tree, (node) => node.props && node.props.className === "dso-head"));
});

test("group titles split the count into its own node without changing the announced text", () => {
	const dom = createFooterDocument();
	const { view, testing } = mountMenu({
		globals: { document: dom.document, getComputedStyle: createComputedStyle() },
		hidden: ["panel:music"],
	});
	const tree = view.tree;
	const titles = findAll(tree, (node) => node.props && node.props.className === "dso-groupTitle");
	assert.ok(titles.length >= 2);
	for (const title of titles) {
		const counts = findAll(title, (node) => node.props && node.props.className === "dso-count");
		assert.equal(counts.length, 1, "each group title carries one count node");
		assert.match(textOf(counts[0]), /^ · \d+$/);
	}
	const hiddenTitle = titles.find((title) => textOf(title).includes(testing.zh.hiddenGroup));
	assert.equal(textOf(hiddenTitle), `${testing.zh.hiddenGroup} · 1`);
	const footerTitle = titles.find((title) => textOf(title).includes(testing.zh.footerGroup));
	assert.equal(textOf(footerTitle), `${testing.zh.footerGroup} · 2`);
});

function officialSidebarCtx({ panels, unpinned = [] }) {
	const panelsStore = { getSnapshot: () => panels, subscribe: () => () => {} };
	const pinsStore = { getSnapshot: () => unpinned, subscribe: () => () => {} };
	return {
		slots: {
			entriesOfSlot(name) {
				if (name !== "sidebar") return [];
				return [{ inject: () => ({ hooks: { panels: panelsStore, entryPins: pinsStore }, setPinned() {} }) }];
			},
		},
	};
}

test("settings panel renders every official panel with real pin state, header, and no menu roles", () => {
	const ctx = officialSidebarCtx({
		panels: [
			{ id: "plugins", label: "插件", order: 0 },
			{ id: "music", label: "音乐", order: 1 },
			{ id: "ssh", label: "SSH", order: 2 },
			{ id: "market", label: "插件市场", order: 3 },
		],
		unpinned: ["music"],
	});
	const { view, testing } = mountMenu({ embedded: true, ctx, hidden: ["panel:ssh"] });
	const tree = view.tree;
	assert.equal(tree.props.className, "dso-settings");
	assert.equal(tree.props.role, "region");
	const header = findNode(tree, (node) => node.props && node.props.className === "dso-settingsHeader");
	assert.ok(header);
	assert.equal(textOf(findNode(header, (node) => node.type === "h2")), testing.zh.title);
	assert.equal(textOf(findNode(header, (node) => node.type === "p")), testing.zh.settingsDescription);
	assert.equal(findNode(tree, (node) => node.props && node.props.role === "menuitem"), undefined);

	const labels = findAll(tree, (node) => node.props && node.props.className === "dso-rowMain");
	assert.deepEqual(labels.map((node) => node.type), ["div", "div", "div"], "labels are not open-panel buttons in settings");
	assert.deepEqual(labels.map(textOf), ["音乐", "SSH", "插件市场"], "locked plugins entry is omitted; unpinned music is included");
	const titles = findAll(tree, (node) => node.props && node.props.className === "dso-groupTitle");
	assert.ok(titles.some((title) => textOf(title) === `${testing.zh.hiddenGroup} · 2`), "native unpin + configured hide are both collected");
	assert.ok(titles.some((title) => textOf(title) === `${testing.zh.shownGroup} · 1`));
	assert.equal(findNode(tree, (node) => node.props && node.props.placeholder === testing.zh.searchPinned), undefined);
	assert.ok(findNode(tree, (node) => node.props && node.props.placeholder === testing.zh.search));
});

test("settings panel toggles through the shared config, pin reconciler, and visible live status", async () => {
	const ctx = officialSidebarCtx({
		panels: [
			{ id: "music", label: "音乐", order: 1 },
			{ id: "ssh", label: "SSH", order: 2 },
			{ id: "market", label: "插件市场", order: 3 },
		],
		unpinned: ["music"],
	});
	const explicit = [];
	const pins = {
		apply() {
			return true;
		},
		release() {},
		setPinned(...args) {
			explicit.push(args);
		},
		ownedIds: () => [],
	};
	const { view, form, testing } = mountMenu({ embedded: true, ctx, pins, hidden: ["panel:ssh"] });
	let tree = view.tree;
	const hide = findNode(tree, (node) => node.props && node.props["aria-label"] === testing.zh.hideNamed.replace("{name}", "插件市场"));
	assert.ok(hide);
	assert.equal(hide.props.role, undefined);
	hide.props.onClick();
	await settle();
	tree = view.rerender();
	assert.deepEqual(form.getSnapshot().value.hidden, ["panel:ssh", "panel:market"]);
	assert.deepEqual(explicit, [["market", false]]);
	const status = findNode(tree, (node) => node.props && node.props.className === "dso-settingsStatus");
	assert.equal(status.type, "p");
	assert.equal(status.props.role, "status");
	assert.equal(textOf(status), testing.zh.collectedStatus.replace("{name}", "插件市场"));
	assert.ok(findNode(tree, (node) => node.props && node.props["aria-label"] === testing.zh.showNamed.replace("{name}", "插件市场")));
});

test("settings panel distinguishes an unavailable official panel list from a normal empty menu", () => {
	const { view, testing } = mountMenu({
		embedded: true,
		ctx: officialSidebarCtx({ panels: [] }),
		hidden: [],
	});
	const tree = view.tree;
	assert.equal(findNode(tree, (node) => node.props && node.props.className === "dso-empty").props.children, testing.zh.settingsEmpty);
	assert.equal(textOf(tree).includes(testing.zh.noHidden), false);
});
