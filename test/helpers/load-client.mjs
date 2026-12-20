import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const clientPath = path.resolve(here, "../../lib/client.js");

const jsx = (type, props, key) => ({ type, props: props || {}, key });

export function loadClient(options = {}) {
	let registration;
	const timers = { ...options.timers };
	const windowObject = {
		__ModuleLoader__: {
			load(value) {
				registration = value;
			},
		},
	};
	const sandbox = {
		console,
		setTimeout: timers.setTimeout || setTimeout,
		clearTimeout: timers.clearTimeout || clearTimeout,
		setInterval: timers.setInterval || setInterval,
		clearInterval: timers.clearInterval || clearInterval,
		window: windowObject,
		__DSH_SIDEBAR_OVERFLOW_TEST__: true,
		...(options.globals || {}),
	};
	const context = vm.createContext(sandbox);
	vm.runInContext(fs.readFileSync(clientPath, "utf8"), context, { filename: clientPath });
	if (!registration) throw new Error("client.js did not register with window.__ModuleLoader__");
	const react = options.react || {};
	const factoryRequire = (id) => {
		if (id === "react/jsx-runtime") return { jsx, jsxs: jsx, Fragment: Symbol.for("Fragment") };
		if (id === "react") return react;
		throw new Error(`unexpected require: ${id}`);
	};
	const exports = registration.factory(factoryRequire);
	if (!exports.__testing) throw new Error("test hook missing from client exports");
	return { exports, testing: exports.__testing, context, registration };
}

// 极简 hooks 运行时：只实现本插件用到的 useState / useEffect / useLayoutEffect。
// 不执行 effect，专门用于检查一次渲染出的树；事件处理器中的 setState 会更新
// 对应 hook 槽，随后手动 rerender 即可观察状态变化。
export function createStaticReact() {
	let hooks = [];
	let cursor = 0;
	const slot = (initial) => {
		const index = cursor;
		cursor += 1;
		if (!(index in hooks)) hooks[index] = { value: typeof initial === "function" ? initial() : initial };
		return hooks[index];
	};
	const react = {
		useState(initial) {
			const hook = slot(initial);
			return [
				hook.value,
				(next) => {
					hook.value = typeof next === "function" ? next(hook.value) : next;
				},
			];
		},
		useEffect() {
			cursor += 1;
		},
		useLayoutEffect() {
			cursor += 1;
		},
	};
	return { react, resetCursor: () => (cursor = 0) };
}

function expand(node) {
	if (node === null || node === undefined || typeof node === "boolean") return null;
	if (typeof node === "string" || typeof node === "number") return String(node);
	if (Array.isArray(node)) return node.map(expand);
	if (typeof node.type === "function") return expand(node.type({ ...node.props, key: node.key }));
	const props = { ...node.props };
	if ("children" in props) props.children = expand(props.children);
	return { type: node.type, props, key: node.key };
}

export function mountComponent(reactRuntime, Component, props) {
	let currentProps = props;
	const render = () => {
		reactRuntime.resetCursor();
		return expand({ type: Component, props: currentProps, key: undefined });
	};
	return {
		get tree() {
			return render();
		},
		render,
		rerender(nextProps = currentProps) {
			currentProps = nextProps;
			return render();
		},
	};
}

export function walkHost(tree, visit) {
	if (tree === null || tree === undefined) return;
	if (Array.isArray(tree)) {
		for (const item of tree) walkHost(item, visit);
		return;
	}
	if (typeof tree !== "object") return;
	visit(tree);
	walkHost(tree.props && tree.props.children, visit);
}

export function textOf(tree) {
	if (tree === null || tree === undefined) return "";
	if (typeof tree === "string" || typeof tree === "number") return String(tree);
	if (Array.isArray(tree)) return tree.map(textOf).join("");
	if (typeof tree === "object") return textOf(tree.props && tree.props.children);
	return "";
}

export function findNode(tree, predicate) {
	let found;
	walkHost(tree, (node) => {
		if (!found && predicate(node)) found = node;
	});
	return found;
}

export function findAll(tree, predicate) {
	const found = [];
	walkHost(tree, (node) => {
		if (predicate(node)) found.push(node);
	});
	return found;
}
