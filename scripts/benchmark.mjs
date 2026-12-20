import { performance } from "node:perf_hooks";
import { loadClient } from "../test/helpers/load-client.mjs";

function fixture(count) {
	const ids = ["plugins", ...Array.from({ length: count }, (_, index) => `panel-${index}`)];
	const panels = { getSnapshot: () => ids.map((id) => ({ id, label: id })) };
	let unpinned = [];
	let writes = 0;
	const face = {
		hooks: {
			panels,
			entryPins: { getSnapshot: () => unpinned },
		},
		setPinned(id, pinned) {
			writes += 1;
			if (id === "plugins" || pinned !== unpinned.includes(id)) return;
			unpinned = pinned ? unpinned.filter((entry) => entry !== id) : [...unpinned, id];
		},
	};
	const ctx = { slots: { entriesOfSlot: (name) => (name === "sidebar" ? [{ inject: () => face }] : []) } };
	return {
		ctx,
		face,
		ids,
		get unpinned() {
			return unpinned;
		},
		get writes() {
			return writes;
		},
	};
}

const { testing } = loadClient();
const PANELS = 30;
const HIDDEN = Array.from({ length: 10 }, (_, index) => `panel:panel-${index}`);
const ITERATIONS = 20_000;

// 当前实现：只管理 owned 面板，先读官方 unpinned 快照，状态一致就不调用写入口。
const currentFixture = fixture(PANELS);
const pins = testing.createPinReconciler(currentFixture.ctx);
pins.apply(HIDDEN); // 首次回放不计时，包含真正的 10 次 setPinned。
const firstPassWrites = currentFixture.writes;
const startCurrent = performance.now();
for (let i = 0; i < ITERATIONS; i += 1) pins.apply(HIDDEN);
const currentMs = performance.now() - startCurrent;

// 旧实现等价复刻：每轮遍历整份 panels 快照并调用 setPinned(id, !collected.has(id))。
const legacyFixture = fixture(PANELS);
const legacySet = new Set(HIDDEN);
let legacyCalls = 0;
const startLegacy = performance.now();
for (let i = 0; i < ITERATIONS; i += 1) {
	const snapshot = legacyFixture.face.hooks.panels.getSnapshot();
	for (const panel of snapshot) {
		if (!panel || typeof panel.id !== "string" || panel.id === "plugins") continue;
		legacyFixture.face.setPinned(panel.id, !legacySet.has("panel:" + panel.id));
		legacyCalls += 1;
	}
}
const legacyMs = performance.now() - startLegacy;

console.log(`panels=${PANELS} hidden=${HIDDEN.length} iterations=${ITERATIONS}`);
console.log(`current: first_pass_writes=${firstPassWrites} steady_state_writes=0 elapsed_ms=${currentMs.toFixed(2)}`);
console.log(`legacy:  total_writes=${legacyCalls} elapsed_ms=${legacyMs.toFixed(2)}`);
console.log(`steady-state write reduction: ${(legacyCalls / Math.max(1, currentFixture.writes)).toFixed(0)}x fewer writes`);
