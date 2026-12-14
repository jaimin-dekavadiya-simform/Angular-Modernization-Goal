import { El as signal$1, _u as SIGNAL, hu as linkedSignalUpdateFn, mu as linkedSignalSetFn, pu as createLinkedSignal, vu as createComputed, yu as createSignal } from "./core-AQ9_ENH7.js";
// node_modules/@angular/aria/fesm2022/_violations-chunk.mjs
function computed(computation) {
	const computed = createComputed(computation);
	computed[SIGNAL].debugName = "";
	return computed;
}
function signal(initialValue) {
	const [get, set, update] = createSignal(initialValue);
	get[SIGNAL].debugName = "";
	return Object.assign(get, {
		set,
		update,
		asReadonly: () => get
	});
}
function linkedSignal(sourceFn) {
	const getter = createLinkedSignal(sourceFn, (s) => s);
	getter[SIGNAL].debugName = "";
	return Object.assign(getter, {
		set: (v) => linkedSignalSetFn(getter[SIGNAL], v),
		update: (updater) => linkedSignalUpdateFn(getter[SIGNAL], updater),
		asReadonly: () => getter
	});
}
function sortDirectives(a, b) {
	return (a.element.compareDocumentPosition(b.element) & Node.DOCUMENT_POSITION_PRECEDING) > 0 ? 1 : -1;
}
var SortedCollection = class {
	_items = /* @__PURE__ */ new Set();
	_sortedItems = signal$1([]);
	_observer;
	orderedItems = this._sortedItems.asReadonly();
	register(item) {
		if (!this._items.has(item)) {
			this._items.add(item);
			this._sortedItems.set(this._getSortedItems());
		}
	}
	unregister(item) {
		if (this._items.has(item)) {
			this._items.delete(item);
			this._sortedItems.set(this._getSortedItems());
		}
	}
	startObserving(element) {
		this.stopObserving();
		this._observer = new MutationObserver((mutations) => {
			if (mutations.some((m) => m.addedNodes.length || m.removedNodes.length)) {
				const newItems = this._getSortedItems();
				const currentItems = this._sortedItems();
				if (newItems.length !== currentItems.length || newItems.some((item, index) => currentItems[index] !== item)) this._sortedItems.set(newItems);
			}
		});
		this._observer.observe(element, {
			childList: true,
			subtree: true,
			attributes: false
		});
	}
	stopObserving() {
		this._observer?.disconnect();
		this._observer = void 0;
	}
	_getSortedItems() {
		return Array.from(this._items).sort(sortDirectives);
	}
};
function reportViolations(violations, element) {
	if (violations.length) {
		console.warn("Violations found on element: %o:", element);
		violations.forEach((violation) => {
			console.warn(violation);
		});
	}
}
// node_modules/@angular/aria/fesm2022/_list-navigation-chunk.mjs
var ListFocus = class {
	inputs;
	prevActiveItem = signal(void 0);
	prevActiveIndex = computed(() => {
		return this.prevActiveItem() ? this.inputs.items().indexOf(this.prevActiveItem()) : -1;
	});
	activeIndex = computed(() => {
		return this.inputs.activeItem() ? this.inputs.items().indexOf(this.inputs.activeItem()) : -1;
	});
	constructor(inputs) {
		this.inputs = inputs;
	}
	isListDisabled() {
		return this.inputs.disabled() || this.inputs.items().every((i) => i.disabled());
	}
	getActiveDescendant() {
		if (this.isListDisabled()) return;
		if (this.inputs.focusMode() === "roving") return;
		return this.inputs.activeItem()?.id() ?? void 0;
	}
	getListTabIndex() {
		if (this.isListDisabled()) return 0;
		return this.inputs.focusMode() === "activedescendant" ? 0 : -1;
	}
	getItemTabIndex(item) {
		if (this.isListDisabled()) return -1;
		if (this.inputs.focusMode() === "activedescendant") return -1;
		return this.inputs.activeItem() === item ? 0 : -1;
	}
	focus(item, opts) {
		if (this.isListDisabled() || !this.isFocusable(item)) return false;
		this.prevActiveItem.set(this.inputs.activeItem());
		this.inputs.activeItem.set(item);
		if (opts?.focusElement || opts?.focusElement === void 0) {
			if (this.inputs.focusMode() === "roving") item.element()?.focus();
		}
		return true;
	}
	sync(item) {
		if (!item || item === this.inputs.activeItem()) return false;
		return this.focus(item, { focusElement: false });
	}
	isFocusable(item) {
		return !item.disabled() || this.inputs.softDisabled();
	}
};
var ListNavigation = class {
	inputs;
	constructor(inputs) {
		this.inputs = inputs;
	}
	goto(item, opts) {
		return item ? this.inputs.focusManager.focus(item, opts) : false;
	}
	next(opts) {
		return this._advance(1, opts);
	}
	peekNext(opts) {
		return this._peek(1, opts);
	}
	prev(opts) {
		return this._advance(-1, opts);
	}
	peekPrev(opts) {
		return this._peek(-1, opts);
	}
	first(opts) {
		const item = this.peekFirst(opts);
		return item ? this.goto(item, opts) : false;
	}
	last(opts) {
		const item = this.peekLast(opts);
		return item ? this.goto(item, opts) : false;
	}
	peekFirst(opts) {
		return (opts?.items ?? this.inputs.items()).find((i) => this.inputs.focusManager.isFocusable(i));
	}
	peekLast(opts) {
		const items = opts?.items ?? this.inputs.items();
		for (let i = items.length - 1; i >= 0; i--) if (this.inputs.focusManager.isFocusable(items[i])) return items[i];
	}
	_advance(delta, opts) {
		const item = this._peek(delta, opts);
		return item ? this.goto(item, opts) : false;
	}
	_peek(delta, opts) {
		const items = opts?.items ?? this.inputs.items();
		const itemCount = items.length;
		const activeItem = this.inputs.focusManager.inputs.activeItem();
		const startIndex = opts?.items && activeItem ? items.indexOf(activeItem) : this.inputs.focusManager.activeIndex();
		const step = (i) => this.inputs.wrap() ? (i + delta + itemCount) % itemCount : i + delta;
		for (let i = step(startIndex); i !== startIndex && i < itemCount && i >= 0; i = step(i)) if (this.inputs.focusManager.isFocusable(items[i])) return items[i];
	}
};
// node_modules/@angular/aria/fesm2022/_keyboard-event-manager-chunk.mjs
var Modifier;
(function(Modifier) {
	Modifier[Modifier["None"] = 0] = "None";
	Modifier[Modifier["Ctrl"] = 1] = "Ctrl";
	Modifier[Modifier["Shift"] = 2] = "Shift";
	Modifier[Modifier["Alt"] = 4] = "Alt";
	Modifier[Modifier["Meta"] = 8] = "Meta";
	Modifier["Any"] = "Any";
})(Modifier || (Modifier = {}));
var EventManager = class {
	configs = [];
	handle(event) {
		for (const config of this.configs) if (config.matcher(event)) {
			config.handler(event);
			if (config.preventDefault) event.preventDefault();
			if (config.stopPropagation) event.stopPropagation();
		}
	}
};
function getModifiers(event) {
	return (+event.ctrlKey && Modifier.Ctrl) | (+event.shiftKey && Modifier.Shift) | (+event.altKey && Modifier.Alt) | (+event.metaKey && Modifier.Meta);
}
function hasModifiers(event, modifiers) {
	const eventModifiers = getModifiers(event);
	const modifiersList = Array.isArray(modifiers) ? modifiers : [modifiers];
	if (modifiersList.includes(Modifier.Any)) return true;
	return modifiersList.some((modifiers) => eventModifiers === modifiers);
}
var KeyboardEventManager = class extends EventManager {
	options = {
		ignoreRepeat: true,
		preventDefault: true,
		stopPropagation: true
	};
	on(...args) {
		const { modifiers, key, handler, options } = this._normalizeInputs(...args);
		this.configs.push({
			handler,
			matcher: (event) => this._isMatch(event, key, modifiers, options),
			...this.options,
			...options
		});
		return this;
	}
	_normalizeInputs(...args) {
		const withModifiers = Array.isArray(args[0]) || Object.hasOwn(Modifier, args[0]);
		const modifiers = withModifiers ? args[0] : Modifier.None;
		return {
			key: withModifiers ? args[1] : args[0],
			handler: withModifiers ? args[2] : args[1],
			modifiers,
			options: (withModifiers ? args[3] : args[2]) ?? {}
		};
	}
	_isMatch(event, key, modifiers, options) {
		if (event.key == null || !hasModifiers(event, modifiers)) return false;
		if (event.repeat && options?.ignoreRepeat !== false) return false;
		if (key instanceof RegExp) return key.test(event.key);
		return (typeof key === "string" ? key : key()).toLowerCase() === event.key.toLowerCase();
	}
};
// node_modules/@angular/aria/fesm2022/_click-event-manager-chunk.mjs
function isFakeClick(event) {
	return event.detail === 0 && event.screenX === 0 && event.screenY === 0;
}
function isProgrammaticClick(event) {
	return !event.isTrusted;
}
var ClickEventManager = class extends EventManager {
	options = {
		preventDefault: false,
		stopPropagation: false
	};
	on(...args) {
		const { handler, modifiers } = this._normalizeInputs(...args);
		this.configs.push({
			handler,
			matcher: (event) => this._isMatch(event, modifiers),
			...this.options
		});
		return this;
	}
	_normalizeInputs(...args) {
		if (args.length === 2) return {
			modifiers: args[0],
			handler: args[1]
		};
		return {
			modifiers: Modifier.None,
			handler: args[0]
		};
	}
	_isMatch(event, modifiers) {
		return (isProgrammaticClick(event) || !isFakeClick(event)) && hasModifiers(event, modifiers);
	}
};
export { ListNavigation as a, linkedSignal as c, ListFocus as i, reportViolations as l, KeyboardEventManager as n, SortedCollection as o, Modifier as r, computed as s, ClickEventManager as t, signal as u };
