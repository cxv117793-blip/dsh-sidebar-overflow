import assert from "node:assert/strict";
import test from "node:test";
import { loadClient } from "./helpers/load-client.mjs";

function makeSnapshotStore(initial) {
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
			for (const listener of listeners) listener();
		},
	};
}

function sidebarFixture(ids = ["plugins", "music", "ssh", "market", "notes"]) {
	const panels = makeSnapshotStore(ids.map((id) => ({ id, label: id, order: 0 })));
	const pinStore = makeSnapshotStore({ unpinned: [] });
	const calls = [];
	const face = {
		hooks: {
			panels,
			entryPins: { getSnapshot: () => pinStore.getSnapshot().unpinned },
		},
		setPinned(id, pinned) {
			calls.push([id, pinned]);
			const current = pinStore.getSnapshot().unpinned;
			// 与 DSH 0.3.0-rc.4 的 createPanelPins 完全同构。
			if (id === "plugins" || pinned !== current.includes(id)) return;
			pinStore.set({
				unpinned: pinned ? current.filter((entry) => entry !== id) : [...current, id],
			});
		},
	};
	const entry = { inject: () => face };
	const ctx = {
		slots: {
			entriesOfSlot(name) {
				return name === "sidebar" ? [entry] : [];
			},
		},
	};
	return {
		ctx,
		face,
		calls,
		unpinned: () => pinStore.getSnapshot().unpinned,
		setPanels(next) {
			panels.set(next);
		},
	};
}

test("startup replay unpins configured panels idempotently and never unlocks plugins", () => {
	const { testing } = loadClient();
	const fixture = sidebarFixture();
	const pins = testing.createPinReconciler(fixture.ctx);
	const hidden = ["panel:music", "panel:ssh", "panel:music", "panel:plugins", "panel:stale", "footer:0"];

	assert.equal(pins.apply(hidden), true);
	assert.deepEqual(Array.from(fixture.unpinned()), ["music", "ssh"]);
	assert.deepEqual(Array.from(pins.ownedIds()).sort(), ["music", "ssh"]);
	assert.equal(fixture.calls.some(([id]) => id === "plugins"), false);
	assert.equal(fixture.calls.some(([id]) => id === "stale"), false);

	const callCount = fixture.calls.length;
	assert.equal(pins.apply(hidden), true);
	assert.equal(fixture.unpinned().slice().sort().join(","), "music,ssh");
	assert.equal(fixture.calls.length, callCount, "idempotent replay issues no extra setPinned calls");
});

test("background replay preserves manual unpins that are not owned by the plugin", () => {
	const { testing } = loadClient();
	const fixture = sidebarFixture();
	const pins = testing.createPinReconciler(fixture.ctx);

	assert.equal(pins.apply(["panel:music"]), true);
	assert.deepEqual(Array.from(fixture.unpinned()), ["music"]);

	// 用户在 DSH 自带菜单里取消固定 market；插件巡检不得把它钉回去。
	fixture.face.setPinned("market", false);
	assert.deepEqual(Array.from(fixture.unpinned()), ["music", "market"]);
	for (let i = 0; i < 3; i += 1) assert.equal(pins.apply(["panel:music"]), true);
	assert.deepEqual(Array.from(fixture.unpinned()), ["music", "market"]);
	assert.deepEqual(Array.from(pins.ownedIds()), ["music"]);
});

test("removing a key from config or disposing the plugin restores only owned panels", () => {
	const { testing } = loadClient();
	const fixture = sidebarFixture();
	const pins = testing.createPinReconciler(fixture.ctx);

	pins.apply(["panel:music", "panel:ssh"]);
	fixture.face.setPinned("market", false); // 用户自己的选择
	assert.deepEqual(Array.from(fixture.unpinned()), ["music", "ssh", "market"]);

	// 另一个设置入口移除了 music：只放回 music，ssh 与用户手动的 market 不动。
	assert.equal(pins.apply(["panel:ssh"]), true);
	assert.deepEqual(Array.from(fixture.unpinned()), ["ssh", "market"]);
	assert.deepEqual(Array.from(pins.ownedIds()), ["ssh"]);

	pins.release();
	assert.deepEqual(Array.from(fixture.unpinned()), ["market"], "release restores owned ssh but keeps manual market unpin");
	assert.deepEqual(Array.from(pins.ownedIds()), []);
});

test("an empty early panel snapshot is pending rather than a successful replay", () => {
	const { testing } = loadClient();
	const fixture = sidebarFixture([]);
	const pins = testing.createPinReconciler(fixture.ctx);
	assert.equal(pins.apply(["panel:music", "panel:ssh"]), false);
	assert.deepEqual(Array.from(fixture.unpinned()), []);
	assert.deepEqual(Array.from(pins.ownedIds()), []);

	fixture.setPanels([
		{ id: "plugins", label: "Plugins" },
		{ id: "music", label: "Music" },
		{ id: "ssh", label: "SSH" },
	]);
	assert.equal(pins.apply(["panel:music", "panel:ssh"]), true);
	assert.deepEqual(Array.from(fixture.unpinned()), ["music", "ssh"]);
});

test("missing official inject face is pending and explicit setPinned refuses plugins", () => {
	const { testing } = loadClient();
	const pins = testing.createPinReconciler({ slots: { entriesOfSlot: () => [] } });
	assert.equal(pins.apply(["panel:music"]), false);

	const fixture = sidebarFixture();
	const live = testing.createPinReconciler(fixture.ctx);
	assert.equal(live.setPinned("plugins", false), false);
	assert.equal(live.setPinned("music", true), true);
	assert.equal(Array.from(live.ownedIds()).length, 0);
	assert.equal(live.setPinned("music", false), true);
	assert.deepEqual(Array.from(fixture.unpinned()), ["music"]);
	assert.deepEqual(Array.from(live.ownedIds()), ["music"]);
});

test("a snapshot containing only the locked plugins panel is ready; stale keys do not force retries", () => {
	const { testing } = loadClient();
	const fixture = sidebarFixture(["plugins"]);
	const pins = testing.createPinReconciler(fixture.ctx);
	assert.equal(pins.apply(["panel:music", "panel:plugins", "panel:removed"]), true);
	assert.equal(fixture.calls.length, 0);
	assert.deepEqual(Array.from(pins.ownedIds()), []);
});

test("a native restore on the same store hands over ownership and blocks patrol from grabbing it back", () => {
	const { testing } = loadClient();
	const fixture = sidebarFixture();
	const pins = testing.createPinReconciler(fixture.ctx);
	pins.apply(["panel:music", "panel:ssh"]);
	assert.deepEqual(Array.from(pins.ownedIds()), ["music", "ssh"]);

	// 用户通过原生入口把 music 钉回：官方 store 先变，订阅随后通知管理器。
	fixture.face.setPinned("music", true);
	assert.equal(pins.nativeRestored(["music"]), true);
	assert.deepEqual(Array.from(pins.ownedIds()), ["ssh"]);
	assert.deepEqual(Array.from(pins.pendingReleaseIds()), ["music"]);

	// 配置回写尚未落地时巡检连续到来：只维持 ssh，music 保持用户放回后的位置。
	for (let i = 0; i < 3; i += 1) assert.equal(pins.apply(["panel:music", "panel:ssh"]), true);
	assert.deepEqual(Array.from(fixture.unpinned()), ["ssh"]);

	// 配置已移除 music 后解除保护；之后若配置重新写入 panel:music，才再次按配置收起。
	assert.equal(pins.apply(["panel:ssh"]), true);
	assert.deepEqual(Array.from(pins.pendingReleaseIds()), []);
	assert.equal(pins.apply(["panel:music", "panel:ssh"]), true);
	assert.deepEqual(Array.from(fixture.unpinned()).sort(), ["music", "ssh"]);
});

test("explicit single restore and Restore all also re-pin natively unpinned panels", () => {
	const { testing } = loadClient();
	const fixture = sidebarFixture();
	const pins = testing.createPinReconciler(fixture.ctx);
	pins.apply(["panel:music"]);
	fixture.face.setPinned("market", false); // 原生手动 unpin，不归插件所有
	assert.deepEqual(Array.from(fixture.unpinned()).sort(), ["market", "music"]);

	assert.equal(pins.setPinned("market", true), true);
	assert.deepEqual(Array.from(fixture.unpinned()), ["music"]);
	fixture.face.setPinned("market", false);
	assert.equal(pins.restoreAll(), true);
	assert.deepEqual(Array.from(fixture.unpinned()), []);
	assert.deepEqual(Array.from(pins.ownedIds()), []);
});

test("native unpin is adopted into ownership and treated as desired hidden until config lands", () => {
	const { testing } = loadClient();
	const fixture = sidebarFixture();
	const pins = testing.createPinReconciler(fixture.ctx);
	pins.apply(["panel:music"]);
	assert.deepEqual(Array.from(pins.ownedIds()), ["music"]);

	// 用户在原生入口取消固定 ssh：此前配置里没有 panel:ssh。
	fixture.face.setPinned("ssh", false);
	assert.equal(pins.nativeAdopted("ssh"), true);
	assert.deepEqual(Array.from(pins.ownedIds()).sort(), ["music", "ssh"]);
	assert.deepEqual(Array.from(pins.pendingClaimIds()), ["ssh"]);

	// 配置尚未写到时巡检到来：仍应把已接管的 ssh 算进 desired，而不是按旧配置钉回。
	assert.equal(pins.apply(["panel:music"]), true);
	assert.deepEqual(Array.from(fixture.unpinned()).sort(), ["music", "ssh"]);
	assert.deepEqual(Array.from(pins.pendingClaimIds()), ["ssh"]);

	// 配置写入后 claim 解除，所有权保留。
	assert.equal(pins.apply(["panel:music", "panel:ssh"]), true);
	assert.deepEqual(Array.from(pins.pendingClaimIds()), []);
	assert.deepEqual(Array.from(pins.ownedIds()).sort(), ["music", "ssh"]);
});

test("restoreOwned releases only plugin-owned entries and keeps unowned manual unpin", () => {
	const { testing } = loadClient();
	const fixture = sidebarFixture();
	const pins = testing.createPinReconciler(fixture.ctx);
	pins.apply(["panel:music"]);
	// ssh 是插件运行前/外部造成的未固定，没有经过原生事件接管，不在 owned。
	fixture.face.setPinned("ssh", false);
	assert.deepEqual(Array.from(pins.ownedIds()), ["music"]);

	assert.equal(pins.restoreOwned(), true);
	assert.deepEqual(Array.from(fixture.unpinned()), ["ssh"]);
	assert.deepEqual(Array.from(pins.ownedIds()), []);

	// 显式 cancelNative 清除保护但交给下一次 apply 决定。
	fixture.face.setPinned("market", false);
	assert.equal(pins.nativeAdopted("market"), true);
	pins.cancelNative("market");
	assert.deepEqual(Array.from(pins.pendingClaimIds()), []);
	assert.deepEqual(Array.from(pins.pendingReleaseIds()), []);
	assert.equal(pins.cancelNative("plugins"), undefined);
	assert.equal(pins.nativeAdopted("plugins"), false);
	assert.equal(pins.nativeAdopted("missing"), false);
});

test("native reverse directions on the same id leave only the latest ownership", () => {
	const { testing } = loadClient();
	const fixture = sidebarFixture();
	const pins = testing.createPinReconciler(fixture.ctx);
	pins.apply(["panel:music"]);
	// 原生放回 music，随后在落盘前又原生取消固定。
	fixture.face.setPinned("music", true);
	assert.equal(pins.nativeRestored(["music"]), true);
	assert.deepEqual(Array.from(pins.ownedIds()), []);
	assert.deepEqual(Array.from(pins.pendingReleaseIds()), ["music"]);
	fixture.face.setPinned("music", false);
	assert.equal(pins.nativeAdopted("music"), true);
	assert.deepEqual(Array.from(pins.ownedIds()), ["music"]);
	assert.deepEqual(Array.from(pins.pendingClaimIds()), ["music"]);
	assert.deepEqual(Array.from(pins.pendingReleaseIds()), []);
});
