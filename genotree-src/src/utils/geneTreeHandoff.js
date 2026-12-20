/**
 * A tree passed from GeneTree's tool (tool.html, button "Ouvrir dans GenoTree", js/main_front.js).
 *
 * GeneTree leaves the rows of its table (as in GeneTree_data_*.json) in localStorage under
 * "genetree_to_genotree", with the time, and opens genotree/tool.html?from=genetree in a new tab.
 * They are read once and removed at once, whatever happens next, so that a patient's family does not
 * stay in the browser. Rows left more than two minutes (a tab that never opened) are not read.
 */
export const HANDOFF_KEY = 'genetree_to_genotree';
export const HANDOFF_MAX_AGE_MS = 2 * 60 * 1000;

/** The rows passed by GeneTree, or null. Removes them, and ?from=genetree from the address. */
export function takeGeneTreeHandoff({ storage = globalThis.localStorage, location = globalThis.location,
  history = globalThis.history, now = Date.now() } = {}) {
  let params;
  try { params = new URLSearchParams(location?.search || ''); } catch { return null; }
  if (params.get('from') !== 'genetree') return null;
  // the address no longer asks for it: a reload does not look again
  try {
    params.delete('from');
    const q = params.toString();
    history?.replaceState?.(null, '', location.pathname + (q ? '?' + q : '') + (location.hash || ''));
  } catch { /* address left as is */ }
  let raw = null;
  try { raw = storage?.getItem(HANDOFF_KEY); storage?.removeItem(HANDOFF_KEY); } catch { return null; }
  if (!raw) return null;
  try {
    const box = JSON.parse(raw);
    if (!box || !Array.isArray(box.rows) || !box.rows.length) return null;
    if (typeof box.at !== 'number' || now - box.at > HANDOFF_MAX_AGE_MS || now < box.at - HANDOFF_MAX_AGE_MS) return null;
    return box.rows;
  } catch { return null; }
}
