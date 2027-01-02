// GeneTree: history of the family drawn, for Undo and Redo, and the view of the drawing (pan, zoom).
// Kept in sessionStorage, so that a reload of the
// page finds the family and its history again; one history per page (opts.history: the tool and the patient page, opened one
// after the other in the same tab, do not share their family), else per toolbar (opts.btn_target).
//
//   gtHistory.add(opts)       opts.dataset becomes the newest state (the states that Redo would give are dropped)
//   gtHistory.current(opts)   a copy of the state shown, or null
//   gtHistory.undo(opts)      one state back: a copy of it (the first state stays the first)
//   gtHistory.redo(opts)      one state forward: a copy of it (the newest stays the newest)
//   gtHistory.size(opts)      how many states are kept (0: none)
//   gtHistory.index(opts)     which one is shown, from 1 (0: none); Undo needs index > 1, Redo index < size
//   gtHistory.clear(opts)     the history and the view forgotten, with the rest of the tab's sessionStorage
//                             (the family, the table and the diseases kept for a reload): a new family
//   gtHistory.forget(opts)    the same for this history alone
//   gtHistory.saveView(opts, x, y, k), gtHistory.view(opts) -> [x, y] or [x, y, k]; [null, null] if none
(function(root, factory) {
	var api = factory(function() { try { return root.sessionStorage; } catch(e) { return null; } });
	if(typeof module === 'object' && module.exports) module.exports = api;
	else root.gtHistory = api;
}(typeof window !== 'undefined' ? window : globalThis, function(getStore) {
	var LIMIT = 25;			// states kept: the oldest go first
	var memory = {};		// per toolbar: {states: [JSON strings], at: index of the state shown}, as stored

	function nameOf(opts) { return (opts && (opts.history || opts.btn_target)) || 'pedigree_history'; }
	function key(opts) { return 'GT_HISTORY_' + nameOf(opts); }
	function viewKey(opts) { return 'GT_VIEW_' + nameOf(opts); }

	function read(store, k) {
		try { var v = store && store.getItem(k); return v === null || v === undefined ? null : JSON.parse(v); }
		catch(e) { return null; }
	}
	function write(store, k, v) {
		try { if(store) store.setItem(k, JSON.stringify(v)); }
		catch(e) { /* storage full or refused: the history stays in memory for this page */ }
	}

	function load(opts) {
		var k = key(opts);
		if(!memory[k]) {
			var h = read(getStore(), k);
			var ok = h && Array.isArray(h.states) && h.states.every(function(s) { return typeof s === 'string'; });
			memory[k] = ok ? {states: h.states, at: Math.min(Math.max(h.at | 0, 0), h.states.length - 1)} : {states: [], at: -1};
		}
		return memory[k];
	}
	function save(opts) { write(getStore(), key(opts), load(opts)); }
	function copy(s) { return s === undefined || s === null ? null : JSON.parse(s); }

	function add(opts) {
		if(!opts || !opts.dataset) return;
		var h = load(opts);
		h.states = h.states.slice(0, h.at + 1);
		h.states.push(JSON.stringify(opts.dataset));
		if(h.states.length > LIMIT) h.states = h.states.slice(h.states.length - LIMIT);
		h.at = h.states.length - 1;
		save(opts);
	}
	function current(opts) { var h = load(opts); return copy(h.states[h.at]); }
	function move(opts, step) {
		var h = load(opts);
		if(!h.states.length) return null;
		h.at = Math.min(Math.max(h.at + step, 0), h.states.length - 1);
		save(opts);
		return copy(h.states[h.at]);
	}
	function size(opts) { return load(opts).states.length; }
	function index(opts) { return load(opts).at + 1; }

	function clear(opts) {
		memory = {};
		var store = getStore();
		try { if(store) store.clear(); } catch(e) { /* nothing stored */ }
	}

	// what is kept for this page only, forgotten: the patient's answers erased, the family of the tool left as it is
	function forget(opts) {
		delete memory[key(opts)];
		try { var store = getStore(); if(store) { store.removeItem(key(opts)); store.removeItem(viewKey(opts)); } } catch(e) { /* nothing stored */ }
	}

	function saveView(opts, x, y, k) {
		var v = {};
		if(x !== undefined && x !== null && y !== undefined && y !== null && !(isNaN(x) || isNaN(y))) { v.x = +x; v.y = +y; }
		if(k) v.k = +k;
		write(getStore(), viewKey(opts), v);
	}
	function view(opts) {
		var v = read(getStore(), viewKey(opts));
		if(!v || v.x === undefined || v.y === undefined) return [null, null];
		return v.k ? [v.x, v.y, v.k] : [v.x, v.y];
	}

	return {LIMIT: LIMIT, add: add, current: current, undo: function(opts) { return move(opts, -1); },
		redo: function(opts) { return move(opts, 1); }, size: size, index: index, clear: clear, forget: forget, saveView: saveView, view: view};
}));
