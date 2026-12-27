import assert from "node:assert/strict";
import test from "node:test";
import { loadClient } from "./helpers/load-client.mjs";
import { MockElement, createComputedStyle, createFooterDocument, createFooterSlotDocument } from "./helpers/mock-dom.mjs";

function loadWithFooter() {
	const dom = createFooterDocument();
	const loaded = loadClient({
		globals: { document: dom.document, getComputedStyle: createComputedStyle() },
	});
	return { ...loaded, ...dom };
}

function loadWithSlotFooter() {
	const dom = createFooterSlotDocument();
	const loaded = loadClient({
		globals: { document: dom.document, getComputedStyle: createComputedStyle() },
	});
	return { ...loaded, ...dom };
}

const SLOT_IDS = ["cordis-panel", "workbuddy-row", "redteam-toggle", "dsh-sidebar-overflow.probe"];

test("footer enumeration unwraps display:contents layers and excludes the probe", () => {
	const { testing, container, item0, item1, probe } = loadWithFooter();
	const items = Array.from(testing.footerItemNodes(container));
	assert.deepEqual(items, [item0, item1]);
	assert.equal(items.includes(probe), false);
	assert.deepEqual(
		Array.from(testing.readFooterItems(), (item) => ({ index: item.index, label: item.label })),
		[
			{ index: 0, label: "用量 58.8M tokens" },
			{ index: 1, label: "余额" },
		]
	);
});

test("footer keys only accept canonical non-negative indexes", () => {
	const { testing } = loadWithFooter();
	const cases = new Map([
		["footer:0", 0],
		["footer:12", 12],
		["footer:9007199254740991", 9007199254740991],
		["footer:", -1],
		["footer:-1", -1],
		["footer:01", -1],
		["footer:1.5", -1],
		["footer:1e2", -1],
		["footer: 1", -1],
		["footer:99999999999999999999999", -1],
		["panel:footer:0", -1],
	]);
	for (const [key, expected] of cases) assert.equal(testing.footerIndexFromKey(key), expected, key);
	assert.equal(testing.panelIdFromKey("panel:music"), "music");
	assert.equal(testing.panelIdFromKey("panel:foo:bar"), "foo:bar");
	assert.equal(testing.panelIdFromKey("panel:"), null);
	assert.equal(testing.panelIdFromKey("footer:0"), null);
});

test("applyFooterHidden hides by rendered index, preserves inline styles, and restores exactly", () => {
	const { testing, item0, item1, document } = loadWithFooter();
	assert.equal(testing.applyFooterHidden(["footer:0", "footer:1"]), true);
	assert.equal(item0.style.display, "none");
	assert.equal(item1.style.display, "none");
	assert.equal(item0.getAttribute("data-dso-hid"), "1");
	assert.equal(item0.getAttribute("data-dso-display"), "inline-flex");
	assert.equal(item1.getAttribute("data-dso-display"), "");

	assert.equal(testing.applyFooterHidden(["footer:1"]), true);
	assert.equal(item0.style.display, "inline-flex", "original inline-flex value returns");
	assert.equal(item0.getAttribute("data-dso-hid"), null);
	assert.equal(item1.style.display, "none");

	testing.restoreFooterHidden();
	assert.equal(item1.style.display, "", "empty original inline display is restored");
	assert.equal(document.querySelectorAll('[data-dso-hid="1"]').length, 0);
});

test("non-canonical footer keys never hide a real button by accident", () => {
	const { testing, item0, item1 } = loadWithFooter();
	const bad = ["footer:", "footer:01", "footer:-1", "footer:1.5", "footer:99", "garbage"];
	assert.equal(testing.applyFooterHidden(["footer:0", ...bad]), true);
	assert.equal(item0.style.display, "none");
	assert.equal(item1.style.display, "", "footer:01 / footer:1.5 must not alias index 1");

	testing.restoreFooterHidden();
	assert.equal(item0.style.display, "inline-flex");
	assert.equal(item1.style.display, "");
});

test("hidden footer labels use layout text, collapse newlines, and truncate by code point", () => {
	const { testing, item1 } = loadWithFooter();
	item1.removeAttribute("title");
	testing.applyFooterHidden(["footer:1"]);
	assert.equal(item1.style.display, "none");
	// display:none 时 innerText 退化成无换行的 textContent；visibleTextOf 必须临时还原。
	assert.equal(testing.visibleTextOf(item1), "今日 ¥5.05\n余额 ¥54");
	assert.equal(item1.style.display, "none", "measurement restores hidden state immediately");
	assert.equal(testing.footerLabel(item1), "今日 ¥5.05 余额 ¥54");

	const long = new MockElement("span", {
		textContent: "x".repeat(30),
		innerText: "😀".repeat(25),
	});
	assert.equal(testing.footerLabel(long), "😀".repeat(24) + "…");
	assert.equal(Array.from(testing.footerLabel(long)).length, 25);
});

test("normalization removes duplicates and non-string values without reordering", () => {
	const { testing } = loadWithFooter();
	assert.deepEqual(
		Array.from(
			testing.normalizeHiddenValue({
				hidden: ["panel:ssh", 3, null, "panel:music", "panel:ssh", "", "footer:0", "footer:0"],
			})
		),
		["panel:ssh", "panel:music", "footer:0"]
	);
	assert.deepEqual(Array.from(testing.hiddenOf(undefined)), []);
	assert.deepEqual(Array.from(testing.hiddenOf({ value: { hidden: "not-an-array" } })), []);
});

test("applyFooterHidden distinguishes an absent footer slot from an empty but mounted slot", () => {
	const noDocument = loadClient().testing;
	assert.equal(noDocument.applyFooterHidden(["footer:0"]), false, "slot absent: startup should keep waiting");

	const emptyContainer = new MockElement("div", { attributes: { "data-slot": "sidebar.footer.action" } });
	emptyContainer.appendChild(new MockElement("span", { attributes: { "data-dso-probe": "1" }, styleDisplay: "none" }));
	const document = { querySelector: (selector) => (selector === '[data-slot="sidebar.footer.action"]' ? emptyContainer : null) };
	const { testing } = loadClient({ globals: { document, getComputedStyle: createComputedStyle() } });
	assert.equal(testing.applyFooterHidden(["footer:0", "footer:99"]), true, "mounted empty slot is settled, keys are stale");
});

test("footer DOM observer always reads the latest hidden config instead of a stale closure", async () => {
	const dom = createFooterDocument();
	let mountedObserver;
	class FakeMutationObserver {
		constructor(callback) {
			this.callback = callback;
			this.active = false;
		}
		observe(target) {
			this.target = target;
			this.active = true;
			mountedObserver = this;
		}
		disconnect() {
			this.active = false;
		}
		fire() {
			if (this.active) this.callback([{ type: "childList" }], this);
		}
	}
	const { testing } = loadClient({
		globals: {
			document: dom.document,
			getComputedStyle: createComputedStyle(),
			MutationObserver: FakeMutationObserver,
		},
	});
	const { item0, item1, container } = dom;
	let hidden = [];
	const form = {
		getSnapshot: () => ({ status: "ready", writable: true, value: { hidden: [...hidden] } }),
	};
	const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
	const stop = testing.watchFooterDom(form);
	try {
		assert.equal(mountedObserver.target, container);
		assert.equal(item0.style.display, "inline-flex");
		assert.equal(item1.style.display, "");

		// 配置变化后组件正常渲染会立刻落一次隐藏。观察器即使没有重跑 [form]
		// effect，下一次 DOM 变动触发的 flush 也必须读新配置，不能按旧空数组放回。
		hidden = ["footer:1"];
		testing.applyFooterHidden(hidden);
		assert.equal(item1.style.display, "none");
		mountedObserver.fire();
		await wait(40);
		assert.equal(item1.style.display, "none", "stale empty config must not un-hide the footer");

		hidden = [];
		mountedObserver.fire();
		await wait(40);
		assert.equal(item1.style.display, "", "new empty config releases the footer");
		assert.equal(item1.getAttribute("data-dso-hid"), null);
	} finally {
		stop();
	}
	hidden = ["footer:1"];
	await wait(40);
	assert.equal(item1.style.display, "", "disposed watcher does not schedule more work");
});

test("footer DOM observer reattaches after the footer container is replaced", () => {
	const first = createFooterDocument();
	const second = createFooterDocument();
	first.container.isConnected = false;
	let current = first.container;
	const document = {
		querySelector(selector) {
			if (selector === '[data-slot="sidebar.footer.action"]') return current;
			return null;
		},
		querySelectorAll: () => [],
	};
	const observers = [];
	class FakeMutationObserver {
		constructor(callback) {
			this.callback = callback;
			this.disconnected = false;
			observers.push(this);
		}
		observe(target) {
			this.target = target;
			this.active = true;
		}
		disconnect() {
			this.active = false;
			this.disconnected = true;
		}
	}
	const intervals = [];
	const timeouts = [];
	const timers = {
		setTimeout(fn) {
			const handle = { fn, cleared: false };
			timeouts.push(handle);
			return handle;
		},
		clearTimeout(handle) {
			if (handle) handle.cleared = true;
		},
		setInterval(fn) {
			const handle = { fn, cleared: false };
			intervals.push(handle);
			return handle;
		},
		clearInterval(handle) {
			if (handle) handle.cleared = true;
		},
	};
	const { testing } = loadClient({
		globals: { document, getComputedStyle: createComputedStyle(), MutationObserver: FakeMutationObserver },
		timers,
	});
	const form = { getSnapshot: () => ({ status: "ready", writable: true, value: { hidden: ["footer:1"] } }) };
	const stop = testing.watchFooterDom(form);
	try {
		assert.equal(observers.length, 1);
		assert.equal(observers[0].target, first.container);

		current = second.container;
		assert.ok(intervals.length >= 1);
		intervals[0].fn(); // heartbeat 发现旧容器已断开并改挂到新容器
		assert.equal(observers.length, 2);
		assert.equal(observers[0].disconnected, true);
		assert.equal(observers[1].target, second.container);

		observers[1].callback([]);
		const pending = timeouts.filter((handle) => !handle.cleared);
		assert.equal(pending.length, 1);
		pending[0].cleared = true;
		pending[0].fn();
		assert.equal(second.item1.style.display, "none", "new footer is hidden using the latest config");
		assert.equal(first.item1.style.display, "", "detached old footer is not mutated");
	} finally {
		stop();
	}
	assert.equal(observers[1].disconnected, true);
	assert.ok(intervals.every((handle) => handle.cleared));
});

test("footer entry ids follow slot order and skip entries that render nothing", () => {
	const { testing, container, item0, item2 } = loadWithSlotFooter();
	const items = testing.footerItems(container, SLOT_IDS);
	assert.deepEqual(
		Array.from(items, (item) => [item.el, item.entryId]),
		[
			[item0, "cordis-panel"],
			[item2, "redteam-toggle"],
		]
	);
	assert.deepEqual(
		Array.from(testing.readFooterItems(SLOT_IDS), (item) => ({
			index: item.index,
			entryId: item.entryId,
			label: item.label,
		})),
		[
			{ index: 0, entryId: "cordis-panel", label: "用量 58.8M tokens" },
			{ index: 1, entryId: "redteam-toggle", label: "RedTeam" },
		]
	);
	// 没有条目注册表时退回旧行为：只给序号，不给 entryId。
	assert.deepEqual(
		Array.from(testing.footerItems(container), (item) => item.entryId),
		[undefined, undefined]
	);
});

test("footer-entry keys hide the mapped button and coexist with legacy index keys", () => {
	const { testing, item0, item2 } = loadWithSlotFooter();
	assert.equal(testing.applyFooterHidden(["footer-entry:redteam-toggle"], SLOT_IDS), true);
	assert.equal(item0.style.display, "inline-flex");
	assert.equal(item2.style.display, "none");
	// 旧键仍按渲染序号生效（含 null 条目被跳过后的序号）。
	assert.equal(testing.applyFooterHidden(["footer-entry:redteam-toggle", "footer:0"], SLOT_IDS), true);
	assert.equal(item0.style.display, "none");
	// 稳定键优先：即使只给序号，也仍指向当前渲染序号的按钮。
	assert.equal(testing.applyFooterHidden(["footer:1"], SLOT_IDS), true);
	assert.equal(item0.style.display, "inline-flex");
	assert.equal(item2.style.display, "none");
	// 未知 entry id 不会误伤任何按钮。
	assert.equal(testing.applyFooterHidden(["footer-entry:gone"], SLOT_IDS), true);
	assert.equal(item0.style.display, "inline-flex", "original inline display is restored");
	assert.equal(item2.style.display, "inline-flex", "original inline display is restored");
	testing.restoreFooterHidden();
	assert.equal(item2.style.display, "inline-flex");
});

test("footerSlotEntryIds sorts slot entries by order stably and tolerates a missing registry", () => {
	const { testing } = loadWithFooter();
	const entries = [
		{ options: { id: "probe", order: 100000 } },
		{ options: { id: "second", order: 50 } },
		{ options: { id: "first", order: 0 } },
		{ options: { id: "second-b", order: 50 } },
	];
	assert.deepEqual(Array.from(testing.footerSlotEntryIds({ entriesOfSlot: () => entries })), [
		"first",
		"second",
		"second-b",
		"probe",
	]);
	assert.equal(testing.footerSlotEntryIds(undefined), undefined);
	assert.equal(testing.footerSlotEntryIds({}), undefined);
	assert.equal(
		testing.footerSlotEntryIds({
			entriesOfSlot: () => {
				throw new Error("boom");
			},
		}),
		undefined
	);
});

test("footer key parsers accept stable ids and keep index keys canonical", () => {
	const { testing } = loadWithFooter();
	assert.equal(testing.footerEntryIdFromKey("footer-entry:cordis-panel"), "cordis-panel");
	assert.equal(testing.footerEntryIdFromKey("footer-entry:redteam:full"), "redteam:full");
	assert.equal(testing.footerEntryIdFromKey("footer-entry:"), null);
	assert.equal(testing.footerEntryIdFromKey("footer:0"), null);
	assert.equal(testing.isFooterKey("footer:0"), true);
	assert.equal(testing.isFooterKey("footer-entry:x"), true);
	assert.equal(testing.isFooterKey("panel:x"), false);
	assert.equal(testing.isFooterKey("garbage"), false);
});
