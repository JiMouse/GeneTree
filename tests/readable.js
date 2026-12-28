// Run in a page (page.evaluate): used by tests/tool-page/theme.js and tests/patient-page/theme.js.
// What can be read badly, outside the drawing: a text with a contrast under 4.5 (3 for a large one, WCAG AA), a part left pale
module.exports = () => {
  const rgba = c => { const m = c.match(/[\d.]+/g).map(Number); return [m[0], m[1], m[2], m.length > 3 ? m[3] : 1]; };
  const over = (a, b) => [0, 1, 2].map(i => a[i] * a[3] + b[i] * (1 - a[3])).concat(1);
  const lum = c => { const f = c.slice(0, 3).map(x => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * f[0] + .7152 * f[1] + .0722 * f[2]; };
  const behind = e => {
    const all = [];
    for (let n = e; n; n = n.parentElement) { all.push(rgba(getComputedStyle(n).backgroundColor)); if (all[all.length - 1][3] === 1) break; }
    return all.reverse().reduce((under, c) => over(c, under), [255, 255, 255, 1]);
  };
  const name = e => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/).join('.') : '');
  const found = new Set();
  for (const e of document.querySelectorAll('body *')) {
    const r = e.getBoundingClientRect(), s = getComputedStyle(e);
    if (e.closest('svg, .se-pre-con, :disabled, .disabled') || r.width < 2 || r.height < 2 || r.right < 0 || s.visibility === 'hidden' || +s.opacity < .1) continue;
    const field = /^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName) && !/^(checkbox|radio|range|color|file)$/.test(e.type);
    const back = behind(e);
    if (field || [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) {
      const [a, b] = [lum(over(rgba(s.color), back)), lum(back)].sort((x, y) => y - x), c = (a + .05) / (b + .05);
      const large = parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.6 && +s.fontWeight >= 700);
      if (c < (large ? 3 : 4.5)) found.add(`${c.toFixed(1)} ${name(e)} "${(e.textContent || e.value || '').trim().slice(0, 30)}"`);
    }
    // (the samples of the colours of the diseases are as on the drawing; the lines of the menu button are on the navy bar)
    if (rgba(s.backgroundColor)[3] > .5 && lum(back) > .4 && !e.matches('.nm-dot, .nd-dot, .gt-colour-swatch, .icon-bar')) found.add('pale: ' + name(e));
  }
  return [...found];
};
