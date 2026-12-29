// An earlier version of the tool left the family in the browser for another page, which removed it once read.
// A page still open from before could do it again: nobody reads it any more, so it is removed here.
try { localStorage.removeItem('genetree_to_genotree'); } catch (e) { /* storage blocked: nothing was left */ }
