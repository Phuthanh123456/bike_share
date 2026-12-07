import { describe, expect, it } from "vitest";
import {
  collectTreeStats,
  findPrunedNodes,
  isPrunedNode,
  walkTree,
} from "./query-trees";
import type { TreeNode } from "./types";

function node(overrides: Partial<TreeNode> & { id: string }): TreeNode {
  return {
    operator: "select",
    label: "label",
    children: [],
    site_id: null,
    ...overrides,
  };
}

const sampleTree: TreeNode = node({
  id: "root",
  operator: "union_all",
  label: "UNION ALL",
  children: [
    node({
      id: "s1",
      label: "STATION_1",
      site_id: 1,
      fragment_id: "STATION_1",
    }),
    node({
      id: "s2",
      operator: "pruned",
      label: "STATION_2 pruned by city",
      site_id: 2,
      fragment_id: "STATION_2",
      pruned: true,
    }),
    node({
      id: "s3",
      label: "STATION_3",
      site_id: 3,
      fragment_id: "STATION_3",
      children: [
        node({ id: "leaf", operator: "project", label: "station_id" }),
      ],
    }),
  ],
});

describe("isPrunedNode", () => {
  it("returns true when the explicit pruned flag is set", () => {
    expect(isPrunedNode(node({ id: "a", pruned: true }))).toBe(true);
  });

  it("returns true when the operator is a prune marker", () => {
    expect(isPrunedNode(node({ id: "a", operator: "prune" }))).toBe(true);
    expect(isPrunedNode(node({ id: "a", operator: "pruned" }))).toBe(true);
    expect(isPrunedNode(node({ id: "a", operator: "PRUNED" }))).toBe(true);
  });

  it("returns true when the label carries the pruned marker", () => {
    expect(
      isPrunedNode(node({ id: "a", label: "STATION_2 [pruned]" })),
    ).toBe(true);
    expect(
      isPrunedNode(node({ id: "a", label: "station_2 PRUNED" })),
    ).toBe(true);
  });

  it("returns false for a regular node", () => {
    expect(isPrunedNode(node({ id: "a", label: "STATION_1" }))).toBe(false);
  });

  it("does not treat a summary label with a prune count as a pruned node", () => {
    expect(
      isPrunedNode(
        node({ id: "summary", label: "STATION fragments (pruned 2)" }),
      ),
    ).toBe(false);
  });
});

describe("walkTree", () => {
  it("visits nodes in pre-order", () => {
    const visited: string[] = [];
    walkTree(sampleTree, (current) => {
      visited.push(current.id);
    });

    expect(visited).toEqual(["root", "s1", "s2", "s3", "leaf"]);
  });

  it("handles a node with an unexpectedly missing children array", () => {
    const broken = { ...node({ id: "root" }), children: undefined } as unknown as TreeNode;
    const visited: string[] = [];
    expect(() =>
      walkTree(broken, (current) => visited.push(current.id)),
    ).not.toThrow();
    expect(visited).toEqual(["root"]);
  });
});

describe("collectTreeStats", () => {
  it("counts nodes, pruned nodes, unique sites and unique fragments", () => {
    const stats = collectTreeStats(sampleTree);

    expect(stats.total).toBe(5);
    expect(stats.pruned).toBe(1);
    expect(stats.sites).toEqual([1, 2, 3]);
    expect(stats.fragments).toEqual(["STATION_1", "STATION_2", "STATION_3"]);
  });

  it("returns empty collections for a leaf without metadata", () => {
    const stats = collectTreeStats(node({ id: "lonely", operator: "project" }));
    expect(stats).toEqual({ total: 1, pruned: 0, sites: [], fragments: [] });
  });
});

describe("findPrunedNodes", () => {
  it("returns only the pruned nodes of the tree", () => {
    const pruned = findPrunedNodes(sampleTree);
    expect(pruned.map((current) => current.id)).toEqual(["s2"]);
  });

  it("returns an empty array when nothing is pruned", () => {
    expect(findPrunedNodes(node({ id: "safe" }))).toEqual([]);
  });
});
