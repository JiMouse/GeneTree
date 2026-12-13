import { layoutNodes } from './pedigree-renderer.js';

export function calculateDirectGitHubLayout(data, setNodes, options = {}) {
    try {
        // people moved by hand: an offset from their automatic place (data._positions), so that they
        // follow the family when it changes and the move is part of the history (Undo/Redo)
        const moves = (data && data._positions) || {};
        const nodes = layoutNodes(data, options).map(n => {
            const m = moves[n.id];
            const auto = { autoX: n.x, autoY: n.y };
            if (!m || !isFinite(m.dx) || !isFinite(m.dy)) return { ...n, ...auto };
            return { ...n, ...auto, x: n.x + m.dx, y: n.y + m.dy };
        });
        setNodes(nodes);
        return { success: true, nodes };
    } catch (error) {
        console.error('Error in calculateDirectGitHubLayout:', error);
        return { success: false, error: error.message };
    }
}
