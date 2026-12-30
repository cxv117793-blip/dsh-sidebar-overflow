import assert from "node:assert/strict";
import test from "node:test";
import { loadClient } from "./helpers/load-client.mjs";

function createScheduler() {
	let now = 0;
	let nextId = 1;
	const tasks = new Map();
	const add = (fn, delay, interval) => {
		const id = nextId++;
		tasks.set(id, { fn, at: now + Math.max(0, Number(delay) || 0), interval });
		return id;
	};
	return {
		setTimeout: (fn, delay) => add(fn, delay),
		clearTimeout: (id) => tasks.delete(id),
		setInterval: (fn, delay) => add(fn, delay, Math.max(1, Number(delay) || 1)),
		clearInterval: (id) => tasks.delete(id),
		get pending() {
			return tasks.size;
		},
		tick(ms) {
			const target = now + ms;
			for (;;) {
				let next;
				for (const [id, task] of tasks) {
					if (task.at > target) continue;
					if (!next || task.at < next.task.at || (task.at === next.task.at && id < next.id)) {
						next = { id, task };
					}
				}
				if (!next) break;
				now = next.task.at;
				if (next.task.interval === undefined) tasks.delete(next.id);
				else next.task.at = now + next.task.interval;
				next.task.fn();
			}
			now = target;
		},
	};
}

function createSnapshotStore(initial) {
	let value = initial;
	const listeners = new Set();
	return {
		getSnapshot: () => value,
		subscribe(listener) {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
		set(next) {
			if (Object.is(next, value)) return;
			value = next;
			for (const listener of [...listeners]) listener();
		},
		listenerCount: () => listeners.size,
	};
}

function createSidebar(initialIds = ["plugins", "music", "ssh", "market"], footerEntries = []) {
	const slotsListeners = new Map();
	let panelsStore;
	let current;
	const setPinnedCalls = [];
	const createGeneration = (unpinned = []) => {
		panelsStore = createSnapshotStore(initialIds.map((id) => ({ id, label: id, order: 0 })));
		const pins = createSnapshotStore({ unpinned: [...unpinned] });
		const face = {
			hooks: {
				panels: panelsStore,
				entryPins: { getSnapshot: () => pins.getSnapshot().unpinned, subscribe: (fn) => pins.subscribe(fn) },
			},
			setPinned(id, pinned) {
				setPinnedCalls.push([id, pinned]);
				const list = pins.getSnapshot().unpinned;
				if (id === "plugins" || pinned !== list.includes(id)) return;
				pins.set({
					unpinned: pinned ? list.filter((entry) => entry !== id) : [...list, id],
				});
			},
		};
		current = { face, pins };
	};
	createGeneration();
	const entry = { inject: () => current.face };
	const slots = {
		entriesOfSlot(name) {
			if (name === "sidebar") return [entry];
			if (name === "sidebar.footer.action") return footerEntries;
			return [];
		},
		subscribe(name, listener) {
			if (!slotsListeners.has(name)) slotsListeners.set(name, new Set());
			slotsListeners.get(name).add(listener);
			return () => slotsListeners.get(name).delete(listener);
		},
	};
	return {
		slots,
		entry,
		setPinnedCalls,
		unpinned: () => current.pins.getSnapshot().unpinned,
		entryPinsStore: () => current.pins,
		panelsStore: () => panelsStore,
		setPanels(ids) {
			panelsStore.set(ids.map((id) => ({ id, label: id, order: 0 })));
		},
		emit(name) {
			for (const listener of [...(slotsListeners.get(name) || [])]) listener();
		},
		rebuild(unpinned = []) {
			createGeneration(unpinned);
			// 新 SidebarRoot 注册后，官方 slots 注册表会发出通知。
			for (const slot of ["sidebar", "sidebar.panellist"]) {
				for (const listener of [...(slotsListeners.get(slot) || [])]) listener();
			}
		},
	};
}

function createConfigForm(initialHidden = [], initialStatus = "ready") {
	let snapshot = {
		status: initialStatus,
		writable: true,
		revision: 1,
		value: { hidden: [...initialHidden] },
	};
	const listeners = new Set();
	return {
		getSnapshot: () => snapshot,
		subscribe(listener) {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
		async mutate(ops, revision) {
			snapshot = { ...snapshot, revision: revision + 1, value: { hidden: [...ops[0].value] } };
			for (const listener of [...listeners]) listener();
			return true;
		},
		setState(patch) {
			snapshot = { ...snapshot, ...patch };
			for (const listener of [...listeners]) listener();
		},
	};
}

function createLocale() {
	const dictionaries = new Map();
	let active = "zh";
	return {
		activeCalls: [],
		getSnapshot: () => ({ active }),
		setActive(next) {
			active = next;
		},
		hasDictionary(namespace, locale) {
			return Boolean(dictionaries.get(namespace)?.get(locale));
		},
		register(namespace, localeOrDicts, dict) {
			const pairs = typeof localeOrDicts === "string" ? [[localeOrDicts, dict]] : Object.entries(localeOrDicts);
			const bucket = dictionaries.get(namespace) || new Map();
			dictionaries.set(namespace, bucket);
			for (const [locale, entries] of pairs) {
				assert.equal(typeof entries.title, "string");
				bucket.set(locale, entries);
			}
			return () => {
				for (const [locale, entries] of pairs) if (bucket.get(locale) === entries) bucket.delete(locale);
			};
		},
		bind(namespace) {
			return (key, params) => {
				const template = (dictionaries.get(namespace) || new Map()).get(active)?.[key] ?? key;
				return params
					? template.replace(/\{(\w+)\}/g, (m, name) => (name in params ? String(params[name]) : m))
					: template;
			};
		},
	};
}

function createDocumentMock() {
	const styles = [];
	const listeners = new Map();
	return {
		styles,
		visibilityState: "visible",
		head: {
			appendChild(tag) {
				styles.push(tag);
			},
		},
		createElement(tag) {
			return {
				tag,
				dataset: {},
				textContent: "",
				remove() {
					const index = styles.indexOf(this);
					if (index >= 0) styles.splice(index, 1);
				},
			};
		},
		querySelector() {
			return null;
		},
		querySelectorAll(selector) {
			if (selector === '[data-dso-hid="1"]') return [];
			return [];
		},
		addEventListener(name, listener) {
			if (!listeners.has(name)) listeners.set(name, new Set());
			listeners.get(name).add(listener);
		},
		removeEventListener(name, listener) {
			listeners.get(name)?.delete(listener);
		},
	};
}

function bootApplication({
	hidden = [],
	panels = ["plugins", "music", "ssh", "market"],
	status = "ready",
	footerEntries = [],
} = {}) {
	const scheduler = createScheduler();
	const sidebar = createSidebar(panels, footerEntries);
	const form = createConfigForm(hidden, status);
	const locale = createLocale();
	const document = createDocumentMock();
	const registeredSlots = [];
	const disposers = [];
	const sub = {
		locale,
		configForms: {
			get: (namespace) => {
				assert.equal(namespace, "dsh-sidebar-overflow");
				return form;
			},
			whileServed(namespaces, register) {
				assert.deepEqual(Array.from(namespaces), ["dsh-sidebar-overflow"]);
				const off = register();
				return typeof off === "function" ? off : () => {};
			},
		},
		slots: {
			...sidebar.slots,
			inject(name, register) {
				assert.ok(
					["sidebar.panellist.actions", "sidebar.footer.action", "settings.section"].includes(name),
					`unexpected slot inject: ${name}`
				);
				return register();
			},
			register(options, component) {
				registeredSlots.push({ options, component });
				return () => {};
			},
		},
		effect(fn) {
			const off = fn();
			if (typeof off === "function") disposers.push(off);
			return () => {};
		},
	};
	const ctx = {
		effect: sub.effect,
		inject(dependencies, callback) {
			assert.deepEqual(Array.from(dependencies), ["locale", "configForms"]);
			callback(sub);
			return () => {};
		},
	};
	const loaded = loadClient({
		globals: {
			document,
			setTimeout: scheduler.setTimeout,
			clearTimeout: scheduler.clearTimeout,
			setInterval: scheduler.setInterval,
			clearInterval: scheduler.clearInterval,
		},
	});
	const apply = loaded.exports.apply;
	assert.equal(typeof apply, "function");
	apply(ctx);
	return {
		...loaded,
		scheduler,
		sidebar,
		form,
		locale,
		document,
		registeredSlots,
		dispose() {
			for (const off of disposers.reverse()) off();
		},
	};
}

test("real apply() registers localized menu/footer slots and restores configured pins immediately", async () => {
	const app = bootApplication({ hidden: ["panel:music", "panel:ssh", "panel:plugins", "footer:0"] });
	assert.deepEqual(Array.from(app.sidebar.unpinned()), ["music", "ssh"]);
	assert.equal(app.sidebar.setPinnedCalls.some(([id]) => id === "plugins"), false);
	assert.equal(app.locale.bind("dsh-sidebar-overflow")("hiddenGroup"), "已收进「更多」");

	const menu = app.registeredSlots.find((slot) => slot.options.id === "dsh-sidebar-overflow.menu");
	const footer = app.registeredSlots.find((slot) => slot.options.id === "dsh-sidebar-overflow.probe");
	const settings = app.registeredSlots.find((slot) => slot.options.id === "dsh-sidebar-overflow" && slot.options.name === "settings.section");
	assert.ok(menu);
	assert.ok(footer);
	assert.ok(settings, "official settings page receives a dedicated plugin section");
	assert.equal(menu.options.name, "sidebar.panellist.actions");
	assert.equal(footer.options.name, "sidebar.footer.action");
	assert.equal(settings.options.name, "settings.section");
	assert.equal(settings.options.order, 70);
	assert.equal(settings.options.locale, "dsh-sidebar-overflow");
	assert.equal(settings.options.label(), "侧边栏收纳");
	const overflow = menu.options.inject().overflow;
	assert.equal(overflow.form, app.form);
	assert.equal(typeof overflow.pins.apply, "function");
	assert.equal(footer.options.inject().overflow.pins, overflow.pins);
	assert.equal(settings.options.inject().overflow.form, app.form);
	assert.equal(settings.options.inject().overflow.pins, overflow.pins);
	assert.equal(settings.component.name, "SettingsPanel");

	// 用户原生取消固定 market：插件接管并排队持久化；停用时把它作为 owned 一并还原。
	app.sidebar.entry.inject().setPinned("market", false);
	assert.deepEqual(Array.from(app.sidebar.unpinned()), ["music", "ssh", "market"]);
	app.scheduler.tick(0);
	await new Promise((resolve) => setImmediate(resolve));
	assert.deepEqual(Array.from(app.form.getSnapshot().value.hidden).filter((key) => key === "panel:market"), ["panel:market"]);
	app.dispose();
	assert.deepEqual(Array.from(app.sidebar.unpinned()), []);
	assert.equal(app.document.styles.length, 0, "style tag cleaned up");
});

test("real apply() recovers when the official panel list was empty at startup", () => {
	const app = bootApplication({ hidden: ["panel:music", "panel:ssh"], panels: [] });
	assert.deepEqual(Array.from(app.sidebar.unpinned()), []);
	app.sidebar.setPanels(["plugins", "music", "ssh", "market"]);
	assert.deepEqual(Array.from(app.sidebar.unpinned()), ["music", "ssh"]);
	assert.ok(app.scheduler.pending > 0, "retry/patrol timers remain active");
	app.dispose();
});

test("real apply() recovers when configForms becomes ready or the sidebar slot arrives late", () => {
	const delayedConfig = bootApplication({
		hidden: ["panel:music"],
		status: "loading",
	});
	assert.deepEqual(Array.from(delayedConfig.sidebar.unpinned()), []);
	delayedConfig.form.setState({ status: "ready" });
	assert.deepEqual(Array.from(delayedConfig.sidebar.unpinned()), ["music"]);
	delayedConfig.dispose();

	const lateSidebar = createSidebar(["plugins", "music", "ssh"]);
	const originalEntries = lateSidebar.slots.entriesOfSlot;
	let registered = false;
	lateSidebar.slots.entriesOfSlot = (name) => (registered ? originalEntries(name) : []);
	const scheduler = createScheduler();
	const form = createConfigForm(["panel:music", "panel:ssh"]);
	const locale = createLocale();
	const document = createDocumentMock();
	const disposers = [];
	const sidebarSlots = lateSidebar.slots;
	const sub = {
		locale,
		configForms: { get: () => form, whileServed: (namespaces, register) => register() || (() => {}) },
		slots: {
			...sidebarSlots,
			inject: (name, register) => register(),
			register: () => () => {},
		},
		effect(fn) {
			const off = fn();
			if (typeof off === "function") disposers.push(off);
			return () => {};
		},
	};
	const ctx = { effect: sub.effect, inject: (deps, callback) => callback(sub) };
	const { exports } = loadClient({
		globals: {
			document,
			setTimeout: scheduler.setTimeout,
			clearTimeout: scheduler.clearTimeout,
			setInterval: scheduler.setInterval,
			clearInterval: scheduler.clearInterval,
		},
	});
	exports.apply(ctx);
	assert.deepEqual(Array.from(lateSidebar.unpinned()), []);
	registered = true;
	lateSidebar.emit("sidebar");
	assert.deepEqual(Array.from(lateSidebar.unpinned()), ["music", "ssh"]);
	for (const off of disposers.reverse()) off();
});

test("real apply() re-applies adopted pins after SidebarRoot recreates its in-memory pin store", async () => {
	const app = bootApplication({ hidden: ["panel:music", "panel:ssh"] });
	assert.deepEqual(Array.from(app.sidebar.unpinned()), ["music", "ssh"]);
	// 官方手工取消固定：插件接管、写入配置，并在 store 重建后回放。
	app.sidebar.entry.inject().setPinned("market", false);
	assert.deepEqual(Array.from(app.sidebar.unpinned()), ["music", "ssh", "market"]);
	app.scheduler.tick(0);
	await new Promise((resolve) => setImmediate(resolve));
	assert.equal(app.form.getSnapshot().value.hidden.includes("panel:market"), true);

	app.sidebar.setPinnedCalls.length = 0;
	// 模拟 SidebarRoot 重建：pin store 全新为空，hooks.panels 也换了新 store。
	app.sidebar.rebuild();
	assert.deepEqual(Array.from(app.sidebar.unpinned()), ["music", "ssh", "market"]);
	assert.equal(app.sidebar.setPinnedCalls.some(([id]) => id === "market"), true, "adopted unpin is replayed");
	assert.equal(app.sidebar.setPinnedCalls.some(([id]) => id === "plugins"), false);

	// 新 store 里用户把 market 原生钉回：配置移除，4s 巡检不得把它重新收起。
	app.sidebar.entry.inject().setPinned("market", true);
	app.scheduler.tick(0);
	await new Promise((resolve) => setImmediate(resolve));
	assert.deepEqual(Array.from(app.sidebar.unpinned()), ["music", "ssh"]);
	assert.equal(app.form.getSnapshot().value.hidden.includes("panel:market"), false);
	app.scheduler.tick(12000);
	await new Promise((resolve) => setImmediate(resolve));
	assert.deepEqual(Array.from(app.sidebar.unpinned()), ["music", "ssh"]);
	app.dispose();
	assert.deepEqual(Array.from(app.sidebar.unpinned()), []);
});

test("real apply() patrol stays idempotent and respects a native restore beyond four seconds", async () => {
	const app = bootApplication({ hidden: ["panel:music"] });
	const initialCalls = app.sidebar.setPinnedCalls.length;
	app.scheduler.tick(4000 * 3);
	assert.equal(app.sidebar.setPinnedCalls.length, initialCalls, "no redundant writes across patrols");
	assert.deepEqual(Array.from(app.sidebar.unpinned()), ["music"]);
	const unpinsBefore = app.sidebar.setPinnedCalls.filter(([id, pinned]) => id === "music" && pinned === false).length;
	app.sidebar.entry.inject().setPinned("market", false);
	// 模拟用户在 DSH rc.4 原生「更多」里点了固定 music：同一 store 上移除 unpinned
	// 是用户意图，不是 store 重建。插件应把 panel:music 从配置删掉，且永不反弹。
	app.sidebar.entry.inject().setPinned("music", true);
	app.scheduler.tick(0);
	await new Promise((resolve) => setImmediate(resolve));
	assert.deepEqual(Array.from(app.form.getSnapshot().value.hidden), ["panel:market"]);
	app.scheduler.tick(4000);
	app.scheduler.tick(8000);
	await new Promise((resolve) => setImmediate(resolve));
	assert.deepEqual(Array.from(app.sidebar.unpinned()), ["market"], "native restore is never undone by patrol");
	assert.deepEqual(Array.from(app.form.getSnapshot().value.hidden), ["panel:market"]);
	assert.equal(app.sidebar.setPinnedCalls.filter(([id, pinned]) => id === "music" && pinned === false).length, unpinsBefore);
	app.dispose();
	assert.deepEqual(Array.from(app.sidebar.unpinned()), []);
});

const flushAsync = async (turns = 8) => {
	for (let i = 0; i < turns; i += 1) await new Promise((resolve) => setImmediate(resolve));
};

function nativeSyncOf(app) {
	const menu = app.registeredSlots.find((slot) => slot.options.id === "dsh-sidebar-overflow.menu");
	return menu.options.inject().overflow.nativeSync;
}

test("real apply() persists a native unpin into hidden and replays it after patrol", async () => {
	const app = bootApplication({ hidden: [] });
	const sync = nativeSyncOf(app);
	assert.equal(sync.store.getSnapshot().status, "idle");

	app.sidebar.entry.inject().setPinned("market", false);
	assert.deepEqual(Array.from(app.sidebar.unpinned()), ["market"]);
	assert.equal(sync.store.getSnapshot().status, "saving");
	assert.equal(sync.store.getSnapshot().pending, 1);

	app.scheduler.tick(0);
	await flushAsync();
	assert.deepEqual(Array.from(app.form.getSnapshot().value.hidden), ["panel:market"]);
	assert.equal(sync.store.getSnapshot().status, "idle");
	assert.equal(sync.store.getSnapshot().pending, 0);

	app.scheduler.tick(8000);
	await flushAsync();
	assert.deepEqual(Array.from(app.sidebar.unpinned()), ["market"]);
	assert.deepEqual(Array.from(app.form.getSnapshot().value.hidden), ["panel:market"]);

	app.dispose();
	assert.deepEqual(Array.from(app.sidebar.unpinned()), [], "adopted item is restored on plugin dispose");
	assert.deepEqual(Array.from(app.form.getSnapshot().value.hidden), ["panel:market"], "persisted preference stays in config");
});

test("a failed native restore write retries automatically and keeps runtime state protected meanwhile", async () => {
	const app = bootApplication({ hidden: ["panel:music"] });
	const sync = nativeSyncOf(app);
	const original = app.form.mutate.bind(app.form);
	let failures = 1;
	app.form.mutate = async (...args) => {
		if (failures > 0) {
			failures -= 1;
			return false;
		}
		return original(...args);
	};
	app.sidebar.entry.inject().setPinned("music", true);
	app.scheduler.tick(0);
	await flushAsync(12);
	let state = sync.store.getSnapshot();
	assert.equal(state.status, "error");
	assert.equal(state.pending, 1);
	assert.equal(state.attempt, 1);
	assert.deepEqual(Array.from(app.form.getSnapshot().value.hidden), ["panel:music"], "failed write keeps old disk config");
	assert.deepEqual(Array.from(app.sidebar.unpinned()), [], "runtime stays restored even though save failed");

	app.scheduler.tick(400);
	await flushAsync(12);
	state = sync.store.getSnapshot();
	assert.equal(state.status, "idle");
	assert.equal(state.pending, 0);
	assert.equal(state.attempt, 0);
	assert.deepEqual(Array.from(app.form.getSnapshot().value.hidden), [], "automatic retry persisted removal");
	assert.equal(app.sidebar.setPinnedCalls.filter(([id, pinned]) => id === "music" && pinned === false).length, 1, "patrol did not rebound");
	app.dispose();
});

test("persistent native write failure stays queued, backs off, and can be retried manually when writable again", async () => {
	const app = bootApplication({ hidden: ["panel:music"] });
	const sync = nativeSyncOf(app);
	app.form.setState({ writable: false });
	app.sidebar.entry.inject().setPinned("music", true);
	// 手写触发是同步的，但重试定时器需要推进；先把首轮尝试跑完。
	app.scheduler.tick(0);
	await flushAsync(12);
	let state = sync.store.getSnapshot();
	assert.equal(state.status, "error");
	assert.equal(state.pending, 1);
	assert.equal(state.attempt, 1);
	assert.deepEqual(Array.from(app.form.getSnapshot().value.hidden), ["panel:music"]);

	for (let i = 0; i < 4; i += 1) {
		app.scheduler.tick(5000);
		await flushAsync(14);
	}
	state = sync.store.getSnapshot();
	assert.equal(state.status, "error");
	assert.ok(state.attempt >= 3, "exponential retries occurred while unwritable");
	assert.deepEqual(Array.from(app.sidebar.unpinned()), [], "runtime stays pinned across failed retries and patrol");
	assert.deepEqual(Array.from(app.form.getSnapshot().value.hidden), ["panel:music"]);

	app.form.setState({ writable: true });
	const attemptsBefore = state.attempt;
	sync.retry();
	await flushAsync(14);
	state = sync.store.getSnapshot();
	assert.equal(state.status, "idle");
	assert.equal(state.pending, 0);
	assert.equal(state.attempt, 0);
	assert.ok(attemptsBefore >= 3);
	assert.deepEqual(Array.from(app.form.getSnapshot().value.hidden), []);
	app.scheduler.tick(8000);
	await flushAsync();
	assert.deepEqual(Array.from(app.sidebar.unpinned()), []);
	app.dispose();
});

test("explicit UI reconciliation cancels a pending native adoption instead of writing it later", async () => {
	const app = bootApplication({ hidden: ["panel:music"] });
	const sync = nativeSyncOf(app);
	const menu = app.registeredSlots.find((slot) => slot.options.id === "dsh-sidebar-overflow.menu");
	const overflow = menu.options.inject().overflow;
	app.sidebar.entry.inject().setPinned("ssh", false);
	assert.equal(sync.store.getSnapshot().pending, 1);
	assert.deepEqual(Array.from(app.sidebar.unpinned()).sort(), ["music", "ssh"]);

	// 模拟用户在插件菜单明确点「显示到侧边栏」，配置写成功后的实际数组。
	const explicit = ["panel:music"];
	sync.reconcile(explicit);
	overflow.pins.apply(explicit);
	assert.equal(sync.store.getSnapshot().pending, 0);
	assert.equal(sync.store.getSnapshot().status, "idle");
	assert.deepEqual(Array.from(app.sidebar.unpinned()), ["music"], "explicit show re-pins ssh immediately");
	app.scheduler.tick(8000);
	await flushAsync(12);
	assert.deepEqual(Array.from(app.form.getSnapshot().value.hidden), ["panel:music"]);
	assert.deepEqual(Array.from(app.sidebar.unpinned()), ["music"]);
	app.dispose();
});

test("an unrelated footer write keeps a pending native adoption queued and merges both changes", async () => {
	const app = bootApplication({ hidden: ["panel:music"] });
	const sync = nativeSyncOf(app);
	const menu = app.registeredSlots.find((slot) => slot.options.id === "dsh-sidebar-overflow.menu");
	const overflow = menu.options.inject().overflow;
	app.sidebar.entry.inject().setPinned("ssh", false);
	assert.equal(sync.store.getSnapshot().pending, 1);

	// 用户随后收起底部按钮：写前/写后 panel:ssh 都不在配置里，本次写入与它无关。
	const before = ["panel:music"];
	const after = ["panel:music", "footer:0"];
	await app.form.mutate(
		[{ op: "set", path: ["hidden"], value: after }],
		app.form.getSnapshot().revision
	);
	sync.reconcile(after, before);
	assert.equal(sync.store.getSnapshot().pending, 1, "footer-only write must not cancel native adoption");
	overflow.pins.apply(after);
	app.scheduler.tick(0);
	await flushAsync(12);
	assert.equal(sync.store.getSnapshot().pending, 0);
	assert.equal(sync.store.getSnapshot().status, "idle");
	assert.deepEqual(Array.from(app.form.getSnapshot().value.hidden), [
		"panel:music",
		"footer:0",
		"panel:ssh",
	]);
	assert.deepEqual(Array.from(app.sidebar.unpinned()).sort(), ["music", "ssh"]);
	app.dispose();
});

test("native pin then unpin before flush coalesces to the latest user intent", async () => {
	const app = bootApplication({ hidden: ["panel:music"] });
	const sync = nativeSyncOf(app);
	app.sidebar.entry.inject().setPinned("music", true);
	assert.equal(sync.store.getSnapshot().pending, 1);
	app.sidebar.entry.inject().setPinned("music", false);
	assert.equal(sync.store.getSnapshot().pending, 1, "same id is coalesced in the pending map");
	app.scheduler.tick(0);
	await flushAsync(12);
	assert.equal(sync.store.getSnapshot().status, "idle");
	assert.equal(sync.store.getSnapshot().pending, 0);
	assert.deepEqual(Array.from(app.form.getSnapshot().value.hidden), ["panel:music"]);
	assert.deepEqual(Array.from(app.sidebar.unpinned()), ["music"]);
	app.scheduler.tick(8000);
	await flushAsync();
	assert.deepEqual(Array.from(app.sidebar.unpinned()), ["music"]);
	app.dispose();
});

test("disposing the plugin releases both panels and entryPins subscriptions", () => {
	const app = bootApplication({ hidden: ["panel:music"] });
	assert.ok(app.sidebar.panelsStore().listenerCount() >= 1, "panels store is observed while active");
	assert.ok(app.sidebar.entryPinsStore().listenerCount() >= 1, "entryPins store is observed while active");
	app.dispose();
	assert.equal(app.sidebar.panelsStore().listenerCount(), 0, "panels subscription is released on dispose");
	assert.equal(app.sidebar.entryPinsStore().listenerCount(), 0, "entryPins subscription is released on dispose");
});

test("all eight DSH 0.4.0-rc.1 locales are registered and the injected translator follows getSnapshot()", () => {
	const app = bootApplication({ hidden: [] });
	for (const language of ["zh", "en", "ja", "es", "fr", "de", "ru", "pt"]) {
		assert.equal(app.locale.hasDictionary("dsh-sidebar-overflow", language), true, `dictionary ${language}`);
	}
	const menu = app.registeredSlots.find((slot) => slot.options.id === "dsh-sidebar-overflow.menu");
	const t = menu.options.inject().overflow.t;
	assert.equal(t("hiddenGroup"), "已收进「更多」");
	app.locale.setActive("ja");
	assert.equal(t("hiddenGroup"), "「その他」に収納済み");
	app.locale.setActive("pt-BR");
	assert.equal(t("hiddenGroup"), "Guardados em «Mais»");
	// 没有公开 getSnapshot 的旧宿主回退到 .snapshot 字段。
	const fallbackApp = bootApplication({ hidden: [] });
	delete fallbackApp.locale.getSnapshot;
	fallbackApp.locale.snapshot = { active: "fr" };
	const fallbackMenu = fallbackApp.registeredSlots.find((slot) => slot.options.id === "dsh-sidebar-overflow.menu");
	assert.equal(fallbackMenu.options.inject().overflow.t("hiddenGroup"), "Rangés dans « Plus »");
	fallbackApp.dispose();
	app.dispose();
});

test("injected footerEntryIds returns footer slot ids in render order", () => {
	const app = bootApplication({
		hidden: [],
		footerEntries: [
			{ options: { id: "dsh-sidebar-overflow.probe", order: 100000 } },
			{ options: { id: "redteam-full", order: 51 } },
			{ options: { id: "redteam-toggle", order: 50 } },
		],
	});
	const menu = app.registeredSlots.find((slot) => slot.options.id === "dsh-sidebar-overflow.menu");
	const footer = app.registeredSlots.find((slot) => slot.options.id === "dsh-sidebar-overflow.probe");
	assert.deepEqual(Array.from(menu.options.inject().overflow.footerEntryIds()), [
		"redteam-toggle",
		"redteam-full",
		"dsh-sidebar-overflow.probe",
	]);
	assert.equal(footer.options.inject().overflow.footerEntryIds, menu.options.inject().overflow.footerEntryIds);
	app.dispose();
});

// DSH 0.4.0-rc.2 回归：配置镜像（whileServed）比 sidebar 插件的子槽位声明先到。
// 旧实现直接 register 会抛 `slot ... is not declared` 并把子纤维置为 FAILED，
// 之后 hidden 里的面板不会再被收起、菜单文案也因 inactive context 退回英文。
test("late slot declarations are awaited through slots.inject without failing the plugin fiber", () => {
	const scheduler = createScheduler();
	const sidebar = createSidebar(["plugins", "music", "ssh"]);
	const form = createConfigForm(["panel:music", "panel:ssh"]);
	const locale = createLocale();
	const document = createDocumentMock();
	const disposers = [];
	const registeredSlots = [];
	const declared = new Set();
	const waiters = new Map();
	const active = new Map();

	const disposeEntry = (entry) => {
		const index = registeredSlots.indexOf(entry);
		if (index >= 0) registeredSlots.splice(index, 1);
	};
	const declare = (name) => {
		if (declared.has(name)) return;
		declared.add(name);
		for (const waiter of [...(waiters.get(name) || [])]) {
			const off = waiter.callback();
			const cleanup = typeof off === "function" ? off : () => {};
			if (!active.has(name)) active.set(name, new Map());
			active.get(name).set(waiter, cleanup);
		}
	};
	const undeclare = (name) => {
		if (!declared.has(name)) return;
		declared.delete(name);
		for (const cleanup of [...(active.get(name) || new Map()).values()].reverse()) cleanup();
		active.delete(name);
	};
	const sub = {
		locale,
		configForms: {
			get: () => form,
			whileServed: (namespaces, register) => register() || (() => {}),
		},
		slots: {
			...sidebar.slots,
			inject(name, callback) {
				const waiter = { callback };
				if (!waiters.has(name)) waiters.set(name, new Set());
				waiters.get(name).add(waiter);
				if (declared.has(name)) {
					const off = callback();
					const cleanup = typeof off === "function" ? off : () => {};
					if (!active.has(name)) active.set(name, new Map());
					active.get(name).set(waiter, cleanup);
				}
				return () => {
					waiters.get(name)?.delete(waiter);
					active.get(name)?.get(waiter)?.();
					active.get(name)?.delete(waiter);
				};
			},
			register(options, component) {
				if (!declared.has(options.name)) {
					throw new Error(`slot "${options.name}" is not declared (a parent entry's children table must declare it)`);
				}
				const entry = { options, component };
				registeredSlots.push(entry);
				return () => disposeEntry(entry);
			},
		},
		effect(fn) {
			const off = fn();
			if (typeof off === "function") disposers.push(off);
			return () => {};
		},
	};
	const ctx = { effect: sub.effect, inject: (dependencies, callback) => callback(sub) };
	const { exports } = loadClient({
		globals: {
			document,
			setTimeout: scheduler.setTimeout,
			clearTimeout: scheduler.clearTimeout,
			setInterval: scheduler.setInterval,
			clearInterval: scheduler.clearInterval,
		},
	});

	// 不抛异常：槽位都还没声明时注册被挂起，配置回放照常完成。
	assert.doesNotThrow(() => exports.apply(ctx));
	assert.equal(registeredSlots.length, 0, "no slot entry can exist before its slot is declared");
	assert.deepEqual(Array.from(sidebar.unpinned()), ["music", "ssh"], "pin replay is independent of slot declarations");

	// 父条目声明子槽位后，三处入口自动补注册。
	declare("sidebar.panellist.actions");
	declare("sidebar.footer.action");
	declare("settings.section");
	assert.equal(registeredSlots.length, 3);
	assert.deepEqual(
		registeredSlots.map((slot) => slot.options.name).sort(),
		["settings.section", "sidebar.footer.action", "sidebar.panellist.actions"]
	);

	// 父条目重建：声明先塌缩再重建，插件跟随注销并重新注册，不重复也不丢。
	undeclare("sidebar.panellist.actions");
	assert.equal(registeredSlots.some((slot) => slot.options.name === "sidebar.panellist.actions"), false);
	declare("sidebar.panellist.actions");
	assert.equal(registeredSlots.filter((slot) => slot.options.name === "sidebar.panellist.actions").length, 1);
	assert.deepEqual(Array.from(sidebar.unpinned()), ["music", "ssh"]);

	// 即使某个槽位声明后注册仍失败，等待器的错误也在单独回调里抛出，不会让
	// 已成功的配置回放与其余入口一起失效（此处只验证清理不抛）。
	undeclare("sidebar.footer.action");
	undeclare("settings.section");
	for (const off of disposers.reverse()) off();
	sidebar.entry.inject().setPinned("music", true);
	assert.equal(sidebar.unpinned().includes("music"), false);
});
