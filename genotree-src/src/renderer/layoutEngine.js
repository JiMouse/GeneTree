// GeneTree's layout engine (../../../js/layout.js, also used by tool.html): imported for its effect,
// it sets globalThis.pedigree_layout. One engine for both tools; GeneTree's tests cover it
// (tests/tool-page/layout_engine.js).
import '../../../js/layout.js';

export default globalThis.pedigree_layout;
