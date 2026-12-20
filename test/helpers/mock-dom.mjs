export class MockElement {
	constructor(tag, options = {}) {
		this.tagName = String(tag).toUpperCase();
		this.style = { display: options.styleDisplay || "" };
		this.attributes = new Map(Object.entries(options.attributes || {}));
		this.children = [];
		this.parentElement = null;
		this.parentNode = null;
		this.className = options.className || "";
		this.textContent = options.textContent || "";
		this._innerText = options.innerText;
		this._computedDisplay = options.computedDisplay;
		this.isConnected = options.connected !== false;
	}

	getAttribute(name) {
		return this.attributes.has(name) ? this.attributes.get(name) : null;
	}

	setAttribute(name, value) {
		this.attributes.set(name, String(value));
	}

	removeAttribute(name) {
		this.attributes.delete(name);
	}

	hasAttribute(name) {
		return this.attributes.has(name);
	}

	appendChild(child) {
		child.parentElement = this;
		child.parentNode = this;
		this.children.push(child);
		return child;
	}

	remove() {
		if (!this.parentElement) return;
		this.parentElement.children = this.parentElement.children.filter((child) => child !== this);
		this.parentElement = null;
		this.parentNode = null;
		this.isConnected = false;
	}

	get innerText() {
		if (this.style.display === "none") return this.textContent;
		return this._innerText !== undefined ? this._innerText : this.textContent;
	}

	set innerText(value) {
		this._innerText = String(value);
	}
}

export function createComputedStyle() {
	return (el) => ({
		display:
			el && el._computedDisplay !== undefined
				? el._computedDisplay
				: el && el.style && el.style.display
					? el.style.display
					: "block",
	});
}

export function createFooterDocument() {
	const container = new MockElement("div", {
		attributes: { "data-slot": "sidebar.footer.action" },
		styleDisplay: "contents",
	});
	const probe = new MockElement("span", {
		attributes: { "data-dso-probe": "1" },
		styleDisplay: "none",
	});
	const wrap0 = new MockElement("div", { styleDisplay: "contents" });
	const item0 = new MockElement("button", {
		attributes: { "aria-label": "用量 58.8M tokens" },
		styleDisplay: "inline-flex",
		textContent: "用量",
	});
	const wrap1 = new MockElement("div", { styleDisplay: "contents" });
	const item1 = new MockElement("button", {
		attributes: { title: "余额" },
		textContent: "今日 ¥5.05\n余额 ¥54",
		innerText: "今日 ¥5.05\n余额 ¥54",
	});
	wrap0.appendChild(item0);
	wrap1.appendChild(probe);
	wrap1.appendChild(item1);
	container.appendChild(wrap0);
	container.appendChild(wrap1);
	const document = {
		querySelector(selector) {
			if (selector === '[data-slot="sidebar.footer.action"]') return container;
			if (selector === "[data-dso-probe]") return probe;
			return null;
		},
		querySelectorAll(selector) {
			if (selector === '[data-dso-hid="1"]') {
				const out = [];
				const visit = (el) => {
					if (el.getAttribute("data-dso-hid") === "1") out.push(el);
					for (const child of el.children) visit(child);
				};
				visit(container);
				return out;
			}
			return [];
		},
	};
	return { container, probe, wrap0, wrap1, item0, item1, document };
}
