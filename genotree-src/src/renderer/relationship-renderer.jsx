/**
 * Dynamic relationship renderer with smooth line following
 * Lines update in real-time as nodes are dragged
 * Works with GitHub format (direct parent references)
 */

import React from 'react';
import * as d3 from 'd3';

const NODE_SIZE = 30; // Match symbol_size in PedigreeRenderer

/**
 * Build relationships from GitHub format (direct parent references)
 */
const buildRelationshipsFromGitHub = (individuals) => {
    const relationships = [];
    const processed = new Set();

    individuals.forEach(child => {
        if (child.father && child.mother && !processed.has(child.name)) {
            const siblings = individuals.filter(ind =>
                ind.father === child.father &&
                ind.mother === child.mother
            );
            siblings.forEach(sib => processed.add(sib.name));
            relationships.push({
                id: `rel_${child.father}_${child.mother}`,
                partners: [child.father, child.mother],
                children: siblings.map(sib => ({ id: sib.name }))
            });
        }
    });

    return relationships;
};

/**
 * Render relationships with smooth dynamic lines that follow node movements
 */
export const renderRelationships = (nodes, data) => {
    if (!nodes || nodes.length === 0 || !data || !data.individuals) return [];

    const nodeMap = new Map(nodes.map(n => [n.id, n]));
    const individualMap = new Map(data.individuals.map(i => [i.name, i]));

    const relationships = data.relationships || buildRelationshipsFromGitHub(data.individuals);

    return relationships.map(rel => {
        const p1 = nodeMap.get(rel.partners[0]);
        const p2 = nodeMap.get(rel.partners[1]);

        if (!p1 || !p2) return null;

        const midX = (p1.x + p2.x) / 2;
        const midY = (p1.y + p2.y) / 2;
        const railY = midY + 60;

        const kids = rel.children.map(c => ({ ...c, n: nodeMap.get(c.id) })).filter(k => k.n);

        // Partnership modifiers
        const ind1 = individualMap.get(rel.partners[0]);
        const ind2 = individualMap.get(rel.partners[1]);

        const isConsanguineous = kids.some(k => {
            const ind = individualMap.get(k.id);
            return ind && ind.consanguineous;
        });

        const isAnyDivorced = (ind1?.divorced || ind2?.divorced) === true;
        const isInformal = (ind1?.informal || ind2?.informal) === true;

        const lineStyle = {
            stroke: "#334155",
            strokeWidth: 2,
            fill: "none"
        };

        const partnershipDash = isInformal ? "6 4" : undefined;

        // No children: just draw partnership line
        if (kids.length === 0) {
            return (
                <g key={rel.id}>
                    <line
                        x1={p1.x} y1={p1.y}
                        x2={p2.x} y2={p2.y}
                        {...lineStyle}
                        strokeDasharray={partnershipDash}
                    />
                    {isConsanguineous && (
                        <line
                            x1={p1.x} y1={p1.y + 4}
                            x2={p2.x} y2={p2.y + 4}
                            {...lineStyle}
                        />
                    )}
                    {isAnyDivorced && renderDivorceSlash(midX, midY, lineStyle)}
                </g>
            );
        }

        // Identify twin children
        const mzTwinNames = new Set();
        const dzTwinNames = new Set();
        kids.forEach(k => {
            const ind = individualMap.get(k.id);
            if (ind?.mztwin) mzTwinNames.add(k.id);
            if (ind?.dztwin) dzTwinNames.add(k.id);
        });

        // Build twin rendering elements
        const twinElements = [];
        const processedMzGroups = new Set();
        const processedDzGroups = new Set();

        kids.forEach(k => {
            const ind = individualMap.get(k.id);
            if (!ind) return;

            if (ind.mztwin && !processedMzGroups.has(ind.mztwin)) {
                processedMzGroups.add(ind.mztwin);
                const mzGroup = kids.filter(k2 => individualMap.get(k2.id)?.mztwin === ind.mztwin);
                if (mzGroup.length >= 2) {
                    const twinMidX = mzGroup.reduce((s, k2) => s + k2.n.x, 0) / mzGroup.length;
                    const tops = mzGroup.map(k2 => ({ id: k2.id, x: k2.n.x, y: k2.n.y - NODE_SIZE / 2 }));
                    const avgTopY = tops.reduce((s, t) => s + t.y, 0) / tops.length;
                    const vertexY = (railY + avgTopY) / 2;
                    // Vertical from rail down to shared vertex
                    twinElements.push(
                        <line key={`mz-vert-${ind.mztwin}`} x1={twinMidX} y1={railY} x2={twinMidX} y2={vertexY} {...lineStyle} />
                    );
                    // One oblique from shared vertex to each individual's top
                    for (const top of tops) {
                        twinElements.push(
                            <line key={`mz-obl-${ind.mztwin}-${top.id}`} x1={twinMidX} y1={vertexY} x2={top.x} y2={top.y} {...lineStyle} />
                        );
                    }
                    // Single horizontal bar crossing all obliques at mid-height
                    const barY = (vertexY + avgTopY) / 2;
                    const barXs = tops.map(top => {
                        const span = top.y - vertexY;
                        if (Math.abs(span) < 0.001) return twinMidX;
                        return twinMidX + (top.x - twinMidX) * (barY - vertexY) / span;
                    });
                    twinElements.push(
                        <line key={`mz-bar-${ind.mztwin}`} x1={Math.min(...barXs)} y1={barY} x2={Math.max(...barXs)} y2={barY} {...lineStyle} />
                    );
                }
            }

            if (ind.dztwin && !processedDzGroups.has(ind.dztwin)) {
                processedDzGroups.add(ind.dztwin);
                const dzGroup = kids.filter(k2 => individualMap.get(k2.id)?.dztwin === ind.dztwin);
                if (dzGroup.length >= 2) {
                    const twinMidX = dzGroup.reduce((s, k2) => s + k2.n.x, 0) / dzGroup.length;
                    const avgTopY = dzGroup.reduce((s, k2) => s + k2.n.y - NODE_SIZE / 2, 0) / dzGroup.length;
                    const vertexY = (railY + avgTopY) / 2;
                    twinElements.push(
                        <line key={`dz-vert-${ind.dztwin}`} x1={twinMidX} y1={railY} x2={twinMidX} y2={vertexY} {...lineStyle} />
                    );
                    for (let i = 0; i < dzGroup.length; i++) {
                        for (let j = i + 1; j < dzGroup.length; j++) {
                            const x1 = dzGroup[i].n.x, y1 = dzGroup[i].n.y - NODE_SIZE / 2;
                            const x2 = dzGroup[j].n.x, y2 = dzGroup[j].n.y - NODE_SIZE / 2;
                            const pairMidX = (x1 + x2) / 2;
                            const pairVertexY = (railY + (y1 + y2) / 2) / 2;
                            twinElements.push(
                                <line key={`dz-obl1-${ind.dztwin}-${i}-${j}`} x1={pairMidX} y1={pairVertexY} x2={x1} y2={y1} {...lineStyle} />,
                                <line key={`dz-obl2-${ind.dztwin}-${i}-${j}`} x1={pairMidX} y1={pairVertexY} x2={x2} y2={y2} {...lineStyle} />
                            );
                        }
                    }
                }
            }
        });

        // Rail X span
        const railXPoints = [];
        kids.forEach(k => {
            if (!mzTwinNames.has(k.id) && !dzTwinNames.has(k.id)) {
                railXPoints.push(k.n.x);
            }
        });
        const addedMzGroups = new Set();
        const addedDzGroups = new Set();
        kids.forEach(k => {
            const ind = individualMap.get(k.id);
            if (ind?.mztwin && !addedMzGroups.has(ind.mztwin)) {
                addedMzGroups.add(ind.mztwin);
                const grp = kids.filter(k2 => individualMap.get(k2.id)?.mztwin === ind.mztwin);
                railXPoints.push(grp.reduce((s, k2) => s + k2.n.x, 0) / grp.length);
            }
            if (ind?.dztwin && !addedDzGroups.has(ind.dztwin)) {
                addedDzGroups.add(ind.dztwin);
                const grp = kids.filter(k2 => individualMap.get(k2.id)?.dztwin === ind.dztwin);
                railXPoints.push(grp.reduce((s, k2) => s + k2.n.x, 0) / grp.length);
            }
        });
        const minX = Math.min(midX, ...railXPoints);
        const maxX = Math.max(midX, ...railXPoints);

        return (
            <g key={rel.id}>
                {/* Partnership line */}
                <line
                    x1={p1.x} y1={p1.y}
                    x2={p2.x} y2={p2.y}
                    {...lineStyle}
                    strokeDasharray={partnershipDash}
                />
                {/* Consanguineous double line */}
                {isConsanguineous && (
                    <line x1={p1.x} y1={p1.y + 4} x2={p2.x} y2={p2.y + 4} {...lineStyle} />
                )}
                {/* Divorce slashes */}
                {isAnyDivorced && renderDivorceSlash(midX, midY, lineStyle)}

                {/* Vertical drop from midpoint to rail */}
                <line x1={midX} y1={midY} x2={midX} y2={railY} {...lineStyle} />

                {/* Horizontal rail */}
                <line x1={minX} y1={railY} x2={maxX} y2={railY} {...lineStyle} />

                {/* Drop lines to non-twin children */}
                {kids.map(k => {
                    if (mzTwinNames.has(k.id) || dzTwinNames.has(k.id)) return null;
                    return (
                        <line
                            key={k.id}
                            x1={k.n.x} y1={railY}
                            x2={k.n.x} y2={k.n.y - NODE_SIZE / 2}
                            {...lineStyle}
                        />
                    );
                })}

                {twinElements}
            </g>
        );
    }).filter(Boolean);
};

/**
 * Render two forward-slash marks on a partnership line to indicate divorce
 */
function renderDivorceSlash(midX, midY, style) {
    return (
        <g key="divorce-slash">
            <line
                x1={midX - 6} y1={midY + 6}
                x2={midX - 2} y2={midY - 6}
                {...style}
            />
            <line
                x1={midX} y1={midY + 6}
                x2={midX + 4} y2={midY - 6}
                {...style}
            />
        </g>
    );
}
