import { layoutNodes } from './pedigree-renderer.js';

export function calculateDirectGitHubLayout(data, setNodes, options = {}) {
    try {
        const nodes = layoutNodes(data, options);
        setNodes(nodes);
        return { success: true, nodes };
    } catch (error) {
        console.error('Error in calculateDirectGitHubLayout:', error);
        return { success: false, error: error.message };
    }
}
