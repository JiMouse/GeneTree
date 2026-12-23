// Runs js/hpo-suggest.js beside the page (Web Worker), so that typing stays smooth. Reads the catalogue, the
// expressions, the model and its filter from GeneTree's own data/ folder; the text stays in the browser.
// {id, text, lang} → {id, list} (see suggest() in js/hpo-suggest.js) or {id, error}
importScripts('phenotype-core.js', 'hpo-suggest.js');

var data = function (name) { return new URL('../data/' + name, self.location.href).href; };
var get = function (name) { return fetch(data(name)).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status + ' loading ' + name); return r; }); };
var ready = null;
function load() {
  if (!ready) ready = Promise.all([
    GeneTreePhenotype.loadCatalog(data('phenotype-catalog.json')),
    get('hpo-suggest.bin').then(function (r) { return r.arrayBuffer(); }),
    get('hpo-suggest.json').then(function (r) { return r.json(); }),
  ]).then(function (x) { GeneTreeHpoSuggest.init(GeneTreePhenotype, new Int8Array(x[1]), x[2]); });
  return ready;
}

self.onmessage = function (e) {
  var m = e.data;
  load().then(function () { postMessage({ id: m.id, list: GeneTreeHpoSuggest.suggest(m.text, { lang: m.lang }) }); })
    .catch(function (err) { ready = null; postMessage({ id: m.id, error: String(err && err.message || err) }); });
};
