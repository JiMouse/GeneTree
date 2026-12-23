#!/usr/bin/env python3
"""Trains the small model that proposes HPO signs in a free text (js/hpo-suggest.js).

It learns from two files of GeneTree only, no patient text:
  data/phenotype-catalog.json   the names and synonyms of HPO, French and English
  data/hpo-expressions.txt      the expressions written by hand
Two names of the same sign are brought close, those of other signs pushed away. A name is the sum of the
vectors of its words and pieces of words (3 to 5 letters), so a word never seen still has a vector.

  pip install torch numpy
  python3 scripts/train-hpo-suggest.py                      -> data/hpo-suggest.bin (about 10 minutes on a laptop)
  python3 scripts/train-hpo-suggest.py --half 0 --out DIR   leaves out half of the expressions: to measure, and to
                                                            train the filter (scripts/train-hpo-suggest-filter.mjs)
A new expression in data/hpo-expressions.txt is used at once, without training again: training again every few
hundred expressions is enough.
"""
import argparse, json, os, random, re, time, unicodedata, zlib
import numpy as np, torch, torch.nn as nn

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
ap = argparse.ArgumentParser()
ap.add_argument('--out', default=os.path.join(ROOT, 'data'))
ap.add_argument('--half', type=int, choices=[0, 1])
ap.add_argument('--steps', type=int, default=4000)
A = ap.parse_args()
DIM, BUCKETS, BATCH = 64, 1 << 16, 512
random.seed(0); np.random.seed(0); torch.manual_seed(0)

# the same as in js/hpo-suggest.js
STOP = set('de du des la le les l d a au aux et of the an in un une to en'.split())
def norm(s):
    s = unicodedata.normalize('NFD', s.lower().replace('œ', 'oe'))
    return ' '.join(re.findall('[a-z0-9]+', ''.join(c for c in s if not unicodedata.combining(c))))
def pieces(s):
    out = []
    for w in s.split():
        if w in STOP: continue
        out.append(zlib.crc32(('w' + w).encode()) % BUCKETS)
        x = '<' + w + '>'
        out += [zlib.crc32(x[i:i + n].encode()) % BUCKETS for n in (3, 4, 5) for i in range(len(x) - n + 1)]
    return out or [0]

def expressions():
    """(code, phrase, half): the half is drawn from the phrase, the same in the .mjs script"""
    for line in open(os.path.join(ROOT, 'data/hpo-expressions.txt'), encoding='utf8'):
        m = re.match(r'HP:(\d{7}) [^=]*= (.+)$', line.strip())
        if m:
            for p in m[2].split(';'):
                p = p.strip().strip('"«» ')
                if p: yield m[1], norm(p), zlib.crc32(norm(p).encode()) & 1

cat = json.load(open(os.path.join(ROOT, 'data/phenotype-catalog.json'), encoding='utf8'))['hpo']
names = {c: list(dict.fromkeys(filter(None, map(norm, [e.get('en') or ''] + (e.get('sEn') or []) + [e.get('fr') or ''] + (e.get('sFr') or []))))) for c, e in cat.items()}
kids = {}
for c, e in cat.items():
    for p in e.get('p') or []: kids.setdefault(p, []).append(c)
hand = []
for c, p, half in expressions():
    if c in names and p and half != A.half and p not in names[c]: names[c].append(p); hand.append(c)
used = {b for l in names.values() for s in l for b in pieces(s)}
print(len(names), 'signs,', sum(map(len, names.values())), 'names, of which', len(hand), 'by hand;', len(used), 'pieces')

def typo(s):
    if random.random() > .3 or len(s) < 6: return s
    i, r = random.randrange(1, len(s) - 1), random.random()
    return s[:i] + s[i + 1:] if r < .35 else s[:i] + s[i + 1] + s[i] + s[i + 2:] if r < .7 else s[:i] + s[i] + s[i:]

class Model(nn.Module):
    def __init__(self):
        super().__init__()
        self.e, self.w = nn.EmbeddingBag(BUCKETS, DIM, mode='sum'), nn.Embedding(BUCKETS, 1)
        nn.init.normal_(self.e.weight, std=.1); nn.init.zeros_(self.w.weight)
    def forward(self, lists):
        flat = torch.tensor([i for l in lists for i in l]); at = torch.tensor(np.cumsum([0] + [len(l) for l in lists[:-1]]))
        return nn.functional.normalize(self.e(flat, at, per_sample_weights=torch.exp(self.w(flat)).squeeze(1)), dim=1)

model = Model(); opt = torch.optim.Adam(model.parameters(), lr=1e-2)
sched = torch.optim.lr_scheduler.OneCycleLR(opt, 1e-2, total_steps=A.steps)
several = [c for c in names if len(names[c]) > 1]; hand = [c for c in hand if len(names[c]) > 1]
groups = [[c for c in l if len(names[c]) > 1] for l in kids.values()]; groups = [g for g in groups if len(g) > 2]
t0 = time.time()
for step in range(A.steps):
    codes = random.sample(several, BATCH // 2 - 32) + random.sample(hand, 32)
    while len(codes) < BATCH:                     # close signs side by side: the ones to tell apart
        g = random.choice(groups); codes += random.sample(g, min(6, len(g)))
    codes = list(dict.fromkeys(codes))[:BATCH]
    pairs = [random.sample(names[c], 2) for c in codes]
    sim = model([pieces(typo(a)) for a, _ in pairs]) @ model([pieces(b) for _, b in pairs]).T * 20
    want = torch.arange(len(codes))
    loss = nn.functional.cross_entropy(sim, want) + nn.functional.cross_entropy(sim.T, want)
    opt.zero_grad(); loss.backward(); opt.step(); sched.step()
    if step % 500 == 0: print(step, round(loss.item(), 3), round(time.time() - t0), 's', flush=True)

v = (model.e.weight * torch.exp(model.w.weight)).detach().numpy()
for b in set(range(BUCKETS)) - used: v[b] = 0     # a piece no name has: nothing learnt, no weight
scale = np.percentile(np.abs(v[sorted(used)]), 99.9)
q = np.clip(np.round(v / scale * 127), -127, 127).astype('int8')
name = 'hpo-suggest.bin' if A.half is None else f'hpo-suggest-{A.half}.bin'
os.makedirs(A.out, exist_ok=True); q.tofile(os.path.join(A.out, name)); print('written', name, q.nbytes, 'bytes')
