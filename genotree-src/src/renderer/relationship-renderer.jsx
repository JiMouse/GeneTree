/**
 * Dynamic relationship renderer with smooth line following
 * Lines update in real-time as nodes are dragged
 * Works with GitHub format (direct parent references)
 */

import React from 'react';

import { relationshipGeometry } from './relationship-geometry.js';

/**
 * Render relationships with smooth dynamic lines that follow node movements.
 * The geometry (relationship-geometry.js) is shared with the layout test.
 */
export const renderRelationships = (nodes, data, opts = {}) => {
    const lineStyle = {
        stroke: "#334155",
        strokeWidth: 2,
        fill: "none"
    };

    return relationshipGeometry(nodes, data, opts).map(f => (
        <g key={f.id}>
            {f.segments.map(s => (
                <line
                    key={s.key}
                    x1={s.x1} y1={s.y1}
                    x2={s.x2} y2={s.y2}
                    {...lineStyle}
                    strokeDasharray={s.dashed ? "5 5" : s.kind === 'partner' && f.informal ? "6 4" : undefined}
                />
            ))}
            {/* Divorce slashes */}
            {f.divorced && renderDivorceSlash((f.partners[0].x + f.partners[1].x) / 2, f.midY, lineStyle)}
        </g>
    ));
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
