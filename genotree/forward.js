// The former button "Ouvrir dans GenoTree" left the family in the browser for GenoTree, which removed it once read.
// A page of GeneTree still open from before could do it again: nobody reads it any more, so it is removed here.
try { localStorage.removeItem('genetree_to_genotree'); } catch (e) { /* storage blocked: nothing was left */ }
