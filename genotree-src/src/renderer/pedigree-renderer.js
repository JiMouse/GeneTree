/**
 * Pedigree layout: node (x, y) positions only; rendering is handled by React components.
 *
 * By default the positions come from GeneTree's layered engine (js/layout.js, also used by tool.html):
 * generations, the order of each generation chosen to avoid crossings (twins side by side, then, when
 * sortByBirthOrder is on, the eldest on the left; the man on the left of his wife), each family under
 * its parents. With options.duplicate (on unless false), a person whose own family is drawn far from their
 * partner's may be drawn twice when that avoids a crossing (Bennett): the copy stands in the sibship, the
 * line from the parents ends on it, and a dashed line joins it to the person (node.ghost).
 * options.engine = 'legacy' gives back GenoTree's former bottom-up placement.
 */
import pedigreeLayout from './layoutEngine.js';
import { drawnIndividuals } from '../utils/geneTreeFormat.js';

// gaps of the layered engine, in its units (unit = 2.5 symbols): partners, siblings, two families
export const SPACING = { partner: 1.2, sibling: 1.2, family: 2.2 };

const DEFAULT_OPTIONS = {
    width: 1200, height: 800, symbol_size: 30,
};

export class PedigreeRenderer {
    constructor(dataset, options = {}) {
        this.options = { ...DEFAULT_OPTIONS, ...options };
        this.dataset = dataset.individuals || dataset;

        this.individuals = new Map();
        this.nodePositions = new Map();
        this.partnerships = [];
        this.generationGroups = new Map();

        for (const ind of this.dataset) {
            this.individuals.set(ind.name, ind);
        }
    }

    isPartnershipConsanguineous(p1, p2) {
        // Check if any children of this partnership are marked as consanguineous
        return this.dataset.some(ind => {
            const isChildOfPartnership = (ind.father === p1 && ind.mother === p2) || 
                                       (ind.father === p2 && ind.mother === p1);
            return isChildOfPartnership && ind.consanguineous;
        });
    }

    calculateGenerations() {
        const generations = new Map();
        
        // Assign founders to generation 0
        for (const ind of this.dataset) {
            if (ind.top_level || (!ind.mother && !ind.father)) {
                generations.set(ind.name, 0);
            }
        }

        // Assign children based on parent generations
        let changed = true;
        let maxIterations = this.dataset.length;
        let iteration = 0;

        while (changed && iteration < maxIterations) {
            changed = false;
            iteration++;

            for (const ind of this.dataset) {
                if (generations.has(ind.name)) continue;

                const motherGen = ind.mother ? generations.get(ind.mother) : undefined;
                const fatherGen = ind.father ? generations.get(ind.father) : undefined;

                if (motherGen !== undefined && fatherGen !== undefined) {
                    const childGen = Math.max(motherGen, fatherGen) + 1;
                    generations.set(ind.name, childGen);
                    changed = true;
                } else if (ind.mother && motherGen !== undefined && !ind.father) {
                    generations.set(ind.name, motherGen + 1);
                    changed = true;
                } else if (ind.father && fatherGen !== undefined && !ind.mother) {
                    generations.set(ind.name, fatherGen + 1);
                    changed = true;
                }
            }
        }

        for (const ind of this.dataset) {
            if (!generations.has(ind.name)) {
                throw new Error(
                    `Validation failed: Individual "${ind.name}" could not be assigned a generation. ` +
                    'Check for invalid parent references or circular relationships.',
                );
            }
        }

        return generations;
    }

    buildPartnerships() {
        const partnershipMap = new Map();

        for (const ind of this.dataset) {
            if (ind.mother && ind.father) {
                const key = [ind.mother, ind.father].sort().join('-');
                if (!partnershipMap.has(key)) {
                    partnershipMap.set(key, {
                        partner1: ind.father, partner2: ind.mother, children: []
                    });
                }
                partnershipMap.get(key).children.push(ind.name);
            }
        }

        this.partnerships = Array.from(partnershipMap.values());
    }

    /**
     * Recursively shift a person AND all their ancestors up by `delta` generations.
     * Tracks visited names to avoid infinite loops.
     */
    shiftWithAncestors(name, delta, generations, visited = new Set()) {
        if (visited.has(name) || delta <= 0) return;
        visited.add(name);
        const current = generations.get(name);
        if (current === undefined) return;
        generations.set(name, current + delta);
        const ind = this.individuals.get(name);
        if (!ind) return;
        if (ind.mother) this.shiftWithAncestors(ind.mother, delta, generations, visited);
        if (ind.father) this.shiftWithAncestors(ind.father, delta, generations, visited);
    }

    alignPartnerGenerations(generations) {
        let changed = true;
        const maxIterations = this.dataset.length * 2;
        let iteration = 0;

        while (changed && iteration < maxIterations) {
            changed = false;
            iteration++;

            for (const partnership of this.partnerships) {
                const g1 = generations.get(partnership.partner1);
                const g2 = generations.get(partnership.partner2);
                if (g1 === undefined || g2 === undefined) continue;
                if (g1 === g2) continue;

                const p1 = this.individuals.get(partnership.partner1);
                const p2 = this.individuals.get(partnership.partner2);
                if (!p1 || !p2) continue;

                // Required generation = max(parent_gens) + 1, or current gen if no parents
                const p1ParentGen = Math.max(
                    p1.mother ? (generations.get(p1.mother) ?? -1) : -1,
                    p1.father ? (generations.get(p1.father) ?? -1) : -1,
                );
                const p2ParentGen = Math.max(
                    p2.mother ? (generations.get(p2.mother) ?? -1) : -1,
                    p2.father ? (generations.get(p2.father) ?? -1) : -1,
                );
                const p1Req = p1ParentGen >= 0 ? p1ParentGen + 1 : g1;
                const p2Req = p2ParentGen >= 0 ? p2ParentGen + 1 : g2;
                const target = Math.max(p1Req, p2Req);

                // Move p1 up to target if needed (shift ancestors too)
                const currentG1 = generations.get(partnership.partner1);
                if (currentG1 < target) {
                    const delta = target - currentG1;
                    const visited = new Set();
                    this.shiftWithAncestors(partnership.partner1, delta, generations, visited);
                    for (const name of visited) {
                        this.adjustDescendantsGeneration(name, generations.get(name), generations);
                    }
                    changed = true;
                }

                // Re-read g2 (may have changed if p2 is an ancestor of p1)
                const currentG2 = generations.get(partnership.partner2);
                if (currentG2 < target) {
                    const delta = target - currentG2;
                    const visited = new Set();
                    this.shiftWithAncestors(partnership.partner2, delta, generations, visited);
                    for (const name of visited) {
                        this.adjustDescendantsGeneration(name, generations.get(name), generations);
                    }
                    changed = true;
                }
            }
        }

        return generations;
    }

    adjustDescendantsGeneration(parentName, parentGen, generations) {
        for (const ind of this.dataset) {
            if (ind.mother === parentName || ind.father === parentName) {
                const currentGen = generations.get(ind.name);
                const expectedGen = parentGen + 1;

                if (currentGen !== expectedGen) {
                    generations.set(ind.name, expectedGen);
                    this.adjustDescendantsGeneration(ind.name, expectedGen, generations);
                }
            }
        }
    }

    calculatePositions() {
        if (this.options.engine === 'legacy') return this.calculatePositionsLegacy();
        return this.calculatePositionsLayered();
    }

    calculatePositionsLayered() {
        const { width, height, symbol_size } = this.options;
        const padding = symbol_size * 2;
        // a "SansEnfant" mark of a couple that has a child after all is not drawn
        const people = drawnIndividuals(this.dataset);
        this.buildPartnerships();
        const year = new Date().getFullYear();
        const birth = (ind) => {
            const y = parseInt(ind.yob, 10), a = parseInt(ind.age, 10);
            return !isNaN(y) ? y : (!isNaN(a) ? year - a : undefined);
        };
        const L = pedigreeLayout.compute(people.map(ind => ({
            name: ind.name, sex: ind.sex, father: ind.father, mother: ind.mother,
            // the engine puts the eldest on the left when it knows the years of birth
            yob: this.options.sortByBirthOrder ? birth(ind) : undefined,
            mztwin: ind.mztwin, dztwin: ind.dztwin, proband: ind.proband,
        })), {
            partner: SPACING.partner, sibling: SPACING.sibling, family: SPACING.family,
            duplicate: this.options.duplicate !== false,   // a person drawn twice (Bennett), when that avoids a crossing
        });
        this.layout = L;

        // one unit of the engine: 1.2 units between siblings = 3 symbols, as GenoTree's former spacing
        const unit = symbol_size * 2.5;
        const maxVertical = Math.round(symbol_size * 200 / 30); // scales with symbol_size (200px at default 30)
        const verticalSpacing = Math.min(maxVertical, (height - 2 * padding) / Math.max(L.ngen - 1, 1));
        const genGroups = new Map();
        for (const ind of people) {
            const gen = L.gen[ind.name] ?? 0;
            if (!genGroups.has(gen)) genGroups.set(gen, []);
            genGroups.get(gen).push(ind);
            this.nodePositions.set(ind.name, {
                individual: ind, x: padding + (L.x[ind.name] ?? 0) * unit, y: padding + gen * verticalSpacing, generation: gen,
            });
        }
        this.generationGroups = genGroups;

        // people drawn twice: where the copy stands, in its sibship
        this.ghosts = new Map();
        for (const [name, g] of Object.entries(L.ghosts || {})) {
            if (this.nodePositions.has(name) && g && g.x !== undefined)
                this.ghosts.set(name, { x: padding + g.x * unit, y: padding + g.gen * verticalSpacing });
        }
        // centred with the copies
        const xs = [...this.nodePositions.values(), ...this.ghosts.values()].map(p => p.x);
        this.centerOffset = xs.length ? (width - (Math.max(...xs) - Math.min(...xs))) / 2 - Math.min(...xs) : 0;
        for (const p of this.nodePositions.values()) p.x += this.centerOffset;
        for (const g of this.ghosts.values()) g.x += this.centerOffset;
        for (const [name, g] of this.ghosts) this.nodePositions.get(name).ghost = g;

        // where the line to the children leaves each couple, as a fraction of the way from the father to
        // the mother (half way, except when someone stands between them): kept when a partner is dragged
        for (const [key, xDrop] of Object.entries(L.drop || {})) {
            const [f, m] = key.split('|');
            const pf = this.nodePositions.get(f), pm = this.nodePositions.get(m);
            if (!pf || !pm || pf.x === pm.x) continue;
            const t = (padding + xDrop * unit + this.centerOffset - pf.x) / (pm.x - pf.x);
            if (Math.abs(t - 0.5) > 0.01) (pf.drops ||= {})[m] = t;
        }
    }

    calculatePositionsLegacy() {
        // Step 1: Layer assignment
        let generations = this.calculateGenerations();
        this.buildPartnerships();
        generations = this.alignPartnerGenerations(generations);

        // Normalize generations so the minimum is 0
        // (alignPartnerGenerations may inflate generation numbers)
        const minGen = Math.min(...Array.from(generations.values()));
        if (minGen > 0) {
            for (const [name, gen] of generations) {
                generations.set(name, gen - minGen);
            }
        }

        const { width, height, symbol_size } = this.options;
        const padding = symbol_size * 2;

        // Build generation groups
        const genGroups = new Map();
        for (const ind of this.dataset) {
            const gen = generations.get(ind.name);
            if (!genGroups.has(gen)) genGroups.set(gen, []);
            genGroups.get(gen).push(ind);
        }
        this.generationGroups = genGroups;

        const maxGen = Math.max(...Array.from(generations.values()));
        const numGens = maxGen + 1;
        const maxVertical = Math.round(symbol_size * 200 / 30); // scales with symbol_size (200px at default 30)
        const verticalSpacing = Math.min(maxVertical, (height - 2 * padding) / Math.max(numGens - 1, 1));

        // Step 2: Top-down X assignment
        const xPos = new Map();
        for (let gen = 0; gen <= maxGen; gen++) {
            this._assignXForGeneration(gen, genGroups, generations, xPos, symbol_size, padding);
        }

        // Step 3: Populate nodePositions
        for (const ind of this.dataset) {
            const gen = generations.get(ind.name);
            const x = xPos.get(ind.name) ?? padding;
            const y = padding + gen * verticalSpacing;
            this.nodePositions.set(ind.name, { individual: ind, x, y, generation: gen });
        }

        // Step 4: Center and validate
        this.centerDiagramOnCanvas(width);
        this.validateNoOverlappingPositions();
    }

    _assignXForGeneration(gen, genGroups, generations, xPos, symbol_size, padding) {
        const SPOUSE_SPACING = symbol_size * 3;
        const SIBLING_SPACING = symbol_size * 3;
        const FAMILY_SPACING = symbol_size * 5;
        const MIN_SPACING = symbol_size * 2.5;

        const inds = genGroups.get(gen) || [];
        if (inds.length === 0) return;

        // Sort: children of known partnerships first (they anchor sibling blocks),
        // then founders/solos. This prevents a founder-spouse from creating a stray
        // couple block before the sibling group that would absorb it as an inline spouse.
        inds.sort((a, b) => {
            const aChild = this.partnerships.some(p => p.children.includes(a.name) && generations.get(a.name) === gen) ? 0 : 1;
            const bChild = this.partnerships.some(p => p.children.includes(b.name) && generations.get(b.name) === gen) ? 0 : 1;
            return aChild - bChild;
        });

        const processed = new Set();
        const blocks = [];

        for (const ind of inds) {
            if (processed.has(ind.name)) continue;

            // Is this individual a child of a known partnership?
            const parentP = this.partnerships.find(p =>
                p.children.includes(ind.name) && generations.get(ind.name) === gen
            );

            if (parentP) {
                // Collect all siblings in this generation
                const siblings = parentP.children.filter(c => generations.get(c) === gen);
                siblings.forEach(s => processed.add(s));

                // Collect spouses of siblings in this generation (but not siblings themselves).
                // For each sibling: one current (right) spouse + any ex-partners (left).
                const extraMembers = [];      // right (current) spouse per sibling
                const leftExtraMembers = [];  // left (ex) spouses per sibling
                for (const sib of siblings) {
                    const allSpousePs = this.partnerships.filter(p =>
                        (p.partner1 === sib || p.partner2 === sib) &&
                        generations.get(p.partner1) === gen &&
                        generations.get(p.partner2) === gen &&
                        !siblings.includes(p.partner1 === sib ? p.partner2 : p.partner1)
                    );

                    const unprocessedSpouseNames = allSpousePs
                        .map(ps => ps.partner1 === sib ? ps.partner2 : ps.partner1)
                        .filter(name => {
                            if (processed.has(name)) return false;
                            // Don't inline spouses who are themselves children of a known partnership —
                            // they'll be placed in their own sibling group and connected via a couple line.
                            return !this.partnerships.some(pp =>
                                pp.children.includes(name) && generations.get(name) === gen
                            );
                        });

                    if (unprocessedSpouseNames.length === 0) continue;

                    // Right spouse: first non-divorced; fallback to last in list
                    const rightSpouseName =
                        unprocessedSpouseNames.find(name => !this.individuals.get(name)?.divorced)
                        ?? unprocessedSpouseNames[unprocessedSpouseNames.length - 1];

                    extraMembers.push({ sib, spouseName: rightSpouseName });
                    processed.add(rightSpouseName);

                    for (const exName of unprocessedSpouseNames) {
                        if (exName === rightSpouseName) continue;
                        leftExtraMembers.push({ sib, spouseName: exName });
                        processed.add(exName);
                    }
                }

                // Anchor: midpoint of parent positions (computed first because the sort uses it).
                const p1x = xPos.get(parentP.partner1);
                const p2x = xPos.get(parentP.partner2);
                const anchorX = (p1x !== undefined && p2x !== undefined) ? (p1x + p2x) / 2 : null;

                // Sort siblings to avoid couple-line crossings:
                //   partner to the RIGHT (inline or in a rightward sibling block) → sibling goes LAST
                //   partner to the LEFT (in a leftward sibling block)             → sibling goes FIRST
                const inlinedNames = new Set([
                    ...extraMembers.map(e => e.spouseName),
                    ...leftExtraMembers.map(e => e.spouseName),
                ]);
                const getSiblingScore = (sib) => {
                    if (extraMembers.some(e => e.sib === sib) ||
                        leftExtraMembers.some(e => e.sib === sib)) return 1;
                    for (const p of this.partnerships) {
                        const partner = p.partner1 === sib ? p.partner2
                            : p.partner2 === sib ? p.partner1 : null;
                        if (!partner || siblings.includes(partner) || inlinedNames.has(partner)) continue;
                        // External partner: compare block anchors to decide direction.
                        const extParentP = this.partnerships.find(pp => pp.children.includes(partner));
                        if (extParentP && anchorX !== null) {
                            const ax = xPos.get(extParentP.partner1);
                            const bx = xPos.get(extParentP.partner2);
                            if (ax !== undefined && bx !== undefined) {
                                return (ax + bx) / 2 > anchorX ? 1 : -1;
                            }
                        }
                        return 1; // unknown direction → default to rightmost
                    }
                    return 0;
                };
                // Birth order key: yob ascending (oldest first), then age descending, else stable
                const getBirthKey = (name) => {
                    const ind = this.individuals.get(name);
                    if (!ind) return Infinity;
                    if (ind.yob != null) return ind.yob;
                    if (ind.age != null) return -ind.age;
                    return Infinity;
                };

                siblings.sort((a, b) => {
                    const scoreDiff = getSiblingScore(a) - getSiblingScore(b);
                    if (scoreDiff !== 0) return scoreDiff;
                    if (this.options.sortByBirthOrder) return getBirthKey(a) - getBirthKey(b);
                    return 0;
                });

                blocks.push({ type: 'siblings', siblings, extraMembers, leftExtraMembers, anchorX, parentP });
            } else {
                // No parent partnership in this gen → founding couple (possibly multi-partner) or solo
                processed.add(ind.name);

                // Collect ALL partnerships of this individual at this generation
                const allPartnerships = this.partnerships.filter(p =>
                    (p.partner1 === ind.name || p.partner2 === ind.name) &&
                    generations.get(p.partner1) === gen &&
                    generations.get(p.partner2) === gen
                );

                const unprocessedPartners = allPartnerships
                    .map(ps => ps.partner1 === ind.name ? ps.partner2 : ps.partner1)
                    .filter(name => !processed.has(name));

                if (unprocessedPartners.length > 0) {
                    // Right (current) partner: first non-divorced; fallback to last in list
                    const rightName =
                        unprocessedPartners.find(name => !this.individuals.get(name)?.divorced)
                        ?? unprocessedPartners[unprocessedPartners.length - 1];
                    const leftPartners = unprocessedPartners.filter(name => name !== rightName);

                    processed.add(rightName);
                    for (const lp of leftPartners) processed.add(lp);

                    blocks.push({ type: 'couple', ind: ind.name, partner: rightName, leftPartners, anchorX: null });
                } else {
                    blocks.push({ type: 'solo', ind: ind.name, anchorX: null });
                }
            }
        }

        // Sort: blocks with known anchorX ascending; founders (anchorX=null) go LEFT
        blocks.sort((a, b) => {
            if (a.anchorX === null && b.anchorX === null) return 0;
            if (a.anchorX === null) return -1;
            if (b.anchorX === null) return 1;
            return a.anchorX - b.anchorX;
        });

        // Place blocks left to right
        let currentX = padding;
        for (const block of blocks) {
            const blockWidth = this._computeBlockWidth(block, SPOUSE_SPACING, SIBLING_SPACING);
            // For founder blocks (no anchor), use subtree width to ensure enough space
            let effectiveWidth = blockWidth;
            if (block.anchorX === null && gen === 0) {
                const blockNames = block.type === 'solo'
                    ? [block.ind]
                    : block.type === 'couple'
                        ? [block.ind, block.partner, ...(block.leftPartners || [])]
                        : [...block.siblings, ...(block.extraMembers || []).map(e => e.spouseName), ...(block.leftExtraMembers || []).map(e => e.spouseName)];
                const subtreeWidth = this._estimateSubtreeWidth(blockNames, null, symbol_size);
                effectiveWidth = Math.max(blockWidth, subtreeWidth);
            }
            const desiredStart = block.anchorX !== null
                ? block.anchorX - blockWidth / 2
                : currentX;
            const actualStart = Math.max(desiredStart, currentX);
            this._placeBlock(block, actualStart, xPos, SPOUSE_SPACING, SIBLING_SPACING);
            currentX = actualStart + effectiveWidth + FAMILY_SPACING;
        }

        // Enforce minimum spacing within this generation
        this._enforceGenSpacing(gen, generations, xPos, MIN_SPACING);

        // Adjust parent positions to center above their newly-placed children
        if (gen > 0) {
            this._adjustParentsAboveChildren(gen, generations, xPos, MIN_SPACING);
        }
    }

    _computeBlockWidth(block, SPOUSE_SPACING, SIBLING_SPACING) {
        if (block.type === 'solo') return 0;
        if (block.type === 'couple') {
            const leftCount = block.leftPartners ? block.leftPartners.length : 0;
            return SPOUSE_SPACING * (1 + leftCount);
        }
        // siblings block: space between siblings + space for each in-gen spouse (right + left)
        const n = block.siblings.length;
        const extraCount = block.extraMembers ? block.extraMembers.length : 0;
        const leftExtraCount = block.leftExtraMembers ? block.leftExtraMembers.length : 0;
        return Math.max(0, (n - 1) * SIBLING_SPACING + (extraCount + leftExtraCount) * SPOUSE_SPACING);
    }

    _placeBlock(block, startX, xPos, SPOUSE_SPACING, SIBLING_SPACING) {
        if (block.type === 'solo') {
            xPos.set(block.ind, startX);
            return;
        }
        if (block.type === 'couple') {
            const leftPartners = block.leftPartners || [];
            const ind1 = this.individuals.get(block.ind);
            const [mainLeft, mainRight] = (ind1 && ind1.sex === 'M')
                ? [block.ind, block.partner]
                : [block.partner, block.ind];
            let x = startX;
            // Place ex-partners left-to-right (furthest left = last in array)
            for (let i = leftPartners.length - 1; i >= 0; i--) {
                xPos.set(leftPartners[i], x);
                x += SPOUSE_SPACING;
            }
            xPos.set(mainLeft, x);
            xPos.set(mainRight, x + SPOUSE_SPACING);
            return;
        }
        // siblings block
        let x = startX;
        for (const sib of block.siblings) {
            // Place left (ex) spouses before the sibling, furthest left = last in filtered array
            const leftExtras = block.leftExtraMembers
                ? block.leftExtraMembers.filter(e => e.sib === sib)
                : [];
            for (let i = leftExtras.length - 1; i >= 0; i--) {
                xPos.set(leftExtras[i].spouseName, x);
                x += SPOUSE_SPACING;
            }

            const extra = block.extraMembers ? block.extraMembers.find(e => e.sib === sib) : null;
            if (extra) {
                const sibInd = this.individuals.get(sib);
                if (sibInd && sibInd.sex === 'M') {
                    // Male sibling on left, right spouse on right
                    xPos.set(sib, x);
                    xPos.set(extra.spouseName, x + SPOUSE_SPACING);
                    x += SPOUSE_SPACING;
                } else {
                    // Female sibling: male spouse to the left, sibling shifted right
                    xPos.set(extra.spouseName, x);
                    xPos.set(sib, x + SPOUSE_SPACING);
                    x += SPOUSE_SPACING;
                }
            } else {
                xPos.set(sib, x);
            }
            x += SIBLING_SPACING;
        }
    }

    _enforceGenSpacing(gen, generations, xPos, minSpacing) {
        const positions = [];
        for (const [name, x] of xPos) {
            if (generations.get(name) === gen) {
                positions.push({ name, x });
            }
        }
        if (positions.length < 2) return;
        positions.sort((a, b) => a.x - b.x);
        for (let i = 1; i < positions.length; i++) {
            if (positions[i].x - positions[i - 1].x < minSpacing) {
                positions[i].x = positions[i - 1].x + minSpacing;
                xPos.set(positions[i].name, positions[i].x);
            }
        }
    }

    _adjustParentsAboveChildren(childGen, generations, xPos, minSpacing) {
        const parentGen = childGen - 1;

        // Snapshot of parent-gen positions for conflict detection
        const parentPositions = [];
        for (const [name, x] of xPos) {
            if (generations.get(name) === parentGen) {
                parentPositions.push({ name, x });
            }
        }
        parentPositions.sort((a, b) => a.x - b.x);

        for (const partnership of this.partnerships) {
            const p1Gen = generations.get(partnership.partner1);
            const p2Gen = generations.get(partnership.partner2);
            if (p1Gen !== parentGen || p2Gen !== parentGen) continue;

            const childrenInChildGen = partnership.children.filter(c => generations.get(c) === childGen);
            if (childrenInChildGen.length === 0) continue;

            const childXs = childrenInChildGen.map(c => xPos.get(c)).filter(x => x !== undefined);
            if (childXs.length === 0) continue;

            const childMidX = childXs.reduce((a, b) => a + b, 0) / childXs.length;
            const p1x = xPos.get(partnership.partner1);
            const p2x = xPos.get(partnership.partner2);
            if (p1x === undefined || p2x === undefined) continue;

            const shift = childMidX - (p1x + p2x) / 2;
            if (Math.abs(shift) < 1) continue;

            const newP1x = p1x + shift;
            const newP2x = p2x + shift;

            let hasConflict = false;
            for (const { name, x } of parentPositions) {
                if (name === partnership.partner1 || name === partnership.partner2) continue;
                if (Math.abs(x - newP1x) < minSpacing || Math.abs(x - newP2x) < minSpacing) {
                    hasConflict = true;
                    break;
                }
            }

            if (!hasConflict) {
                xPos.set(partnership.partner1, newP1x);
                xPos.set(partnership.partner2, newP2x);
                for (const p of parentPositions) {
                    if (p.name === partnership.partner1) p.x = newP1x;
                    if (p.name === partnership.partner2) p.x = newP2x;
                }
            }
        }
    }

    /**
     * Validate that no two individuals occupy the same position
     * This prevents rendering bugs where symbols overlap
     */
    validateNoOverlappingPositions() {
        const positions = Array.from(this.nodePositions.values());

        for (let i = 0; i < positions.length; i++) {
            for (let j = i + 1; j < positions.length; j++) {
                const pos1 = positions[i];
                const pos2 = positions[j];

                if (pos1.x === pos2.x && pos1.y === pos2.y) {
                    throw new Error(
                        `Position overlap detected: "${pos1.individual.name}" and "${pos2.individual.name}" ` +
                        `are both positioned at (${pos1.x}, ${pos1.y}). ` +
                        `This indicates a bug in the positioning algorithm.`,
                    );
                }
            }
        }
    }

    /**
     * Estimate the minimum horizontal width needed for the subtree rooted at a
     * given set of individuals (a founder couple or solo).
     * Counts descendant leaf-nodes × spacing, halving branches shared with
     * another founder block (where a child has a parent outside this subtree).
     */
    _estimateSubtreeWidth(rootNames, generations, symbol_size) {
        const SPACING = symbol_size * 3;

        // Pre-compute all descendants reachable from rootNames
        const ownDescendants = new Set(rootNames);
        const queue = [...rootNames];
        while (queue.length > 0) {
            const current = queue.shift();
            for (const ind of this.dataset) {
                if ((ind.father === current || ind.mother === current) && !ownDescendants.has(ind.name)) {
                    ownDescendants.add(ind.name);
                    queue.push(ind.name);
                }
            }
        }

        const countLeaves = (names) => {
            if (names.length === 0) return 0;
            let total = 0;
            // Collect all children across all names, deduplicated, tracking shared status
            const childShared = new Map(); // childName → isShared
            for (const name of names) {
                const children = this.dataset.filter(ind => ind.father === name || ind.mother === name);
                if (children.length === 0) {
                    total += 1; // leaf node
                } else {
                    for (const child of children) {
                        if (!childShared.has(child.name)) {
                            const isShared =
                                (child.father && !ownDescendants.has(child.father)) ||
                                (child.mother && !ownDescendants.has(child.mother));
                            childShared.set(child.name, isShared);
                        }
                    }
                }
            }
            // Recurse on own vs shared children separately
            const ownChildren = [];
            const sharedChildren = [];
            for (const [name, shared] of childShared) {
                (shared ? sharedChildren : ownChildren).push(name);
            }
            if (ownChildren.length > 0) total += countLeaves(ownChildren);
            if (sharedChildren.length > 0) total += countLeaves(sharedChildren) * 0.5;
            return total;
        };
        const leaves = countLeaves(rootNames);
        return Math.max(0, (leaves - 1) * SPACING);
    }

    centerDiagramOnCanvas(canvasWidth) {
        const positions = Array.from(this.nodePositions.values());
        if (positions.length === 0) return;

        const minX = Math.min(...positions.map(p => p.x));
        const maxX = Math.max(...positions.map(p => p.x));
        const diagramWidth = maxX - minX;
        const offset = (canvasWidth - diagramWidth) / 2 - minX;
        this.centerOffset = offset;
        
        for (const pos of positions) {
            pos.x += offset;
        }
    }

}

/**
 * The nodes drawn by PedigreeCanvas: { id, x, y, individual, drops?, ghost? } (drops: where the line to the
 * children leaves the couple, see calculatePositionsLayered). Used by d3-rendering.jsx and test-layout.mjs.
 */
export function layoutNodes(data, options = {}) {
    const renderer = new PedigreeRenderer(data, {
        width: 1200,
        height: 800,
        symbol_size: options.symbol_size ?? 36,
        sortByBirthOrder: options.sortByBirthOrder ?? false,
        engine: options.engine,
        duplicate: options.duplicate,
    });
    renderer.calculatePositions();
    const nodes = [];
    for (const [name, pos] of renderer.nodePositions) {
        const node = { id: name, x: pos.x, y: pos.y, individual: pos.individual };
        if (pos.drops) node.drops = pos.drops;
        if (pos.ghost) node.ghost = { ...pos.ghost };   // the copy of a person drawn twice (Bennett)
        nodes.push(node);
    }
    return nodes;
}
