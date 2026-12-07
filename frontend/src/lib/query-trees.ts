import type { TreeNode } from "./types";

/**
 * A label mentions pruning only when it is not a summary count such as
 * "STATION fragments (pruned 2)". The explicit `pruned` flag and prune
 * operators remain the primary signals.
 */
const PRUNE_MARKER = /\bprun(?:e|ed)\b(?!\s+\d+)/i;

export interface TreeStats {
  total: number;
  pruned: number;
  sites: number[];
  fragments: string[];
}

/**
 * A node is considered pruned when the planner flags it explicitly, or when
 * the operator/label carries the agreed `pruned` marker. The UI uses this to
 * dim the node and to count the pruning benefit.
 */
export function isPrunedNode(node: TreeNode): boolean {
  if (!node) return false;
  if (node.pruned === true) return true;
  if (typeof node.operator === "string" && PRUNE_MARKER.test(node.operator)) {
    return true;
  }
  if (typeof node.label === "string" && PRUNE_MARKER.test(node.label)) {
    return true;
  }
  return false;
}

/** Pre-order traversal that tolerates malformed `children` from a peer. */
export function walkTree(
  tree: TreeNode,
  visit: (node: TreeNode) => void,
): void {
  if (!tree) return;
  visit(tree);
  const children = Array.isArray(tree.children) ? tree.children : [];
  for (const child of children) {
    walkTree(child, visit);
  }
}

/** Node/prune counts plus the distinct sites and fragments referenced. */
export function collectTreeStats(tree: TreeNode): TreeStats {
  const stats: TreeStats = { total: 0, pruned: 0, sites: [], fragments: [] };

  walkTree(tree, (node) => {
    stats.total += 1;
    if (isPrunedNode(node)) stats.pruned += 1;
    if (typeof node.site_id === "number" && !stats.sites.includes(node.site_id)) {
      stats.sites.push(node.site_id);
    }
    if (node.fragment_id && !stats.fragments.includes(node.fragment_id)) {
      stats.fragments.push(node.fragment_id);
    }
  });

  return stats;
}

/** Every pruned node in the tree, in pre-order. */
export function findPrunedNodes(tree: TreeNode): TreeNode[] {
  const pruned: TreeNode[] = [];
  walkTree(tree, (node) => {
    if (isPrunedNode(node)) pruned.push(node);
  });
  return pruned;
}
