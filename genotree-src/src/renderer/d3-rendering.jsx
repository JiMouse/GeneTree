import { PedigreeRenderer } from './pedigree-renderer.js';

export function calculateDirectGitHubLayout(data, setNodes, options = {}) {
    try {
        const renderer = new PedigreeRenderer(data, {
            width: 1200,
            height: 800,
            symbol_size: options.symbol_size ?? 36,
            sortByBirthOrder: options.sortByBirthOrder ?? false,
        });
        renderer.calculatePositions();

        const nodes = [];
        for (const [name, pos] of renderer.nodePositions) {
            nodes.push({ id: name, x: pos.x, y: pos.y, individual: pos.individual });
        }

        setNodes(nodes);
        return { success: true, nodes };
    } catch (error) {
        console.error('Error in calculateDirectGitHubLayout:', error);
        return { success: false, error: error.message };
    }
}
