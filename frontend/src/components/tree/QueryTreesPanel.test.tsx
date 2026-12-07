import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { QueryTreesPanel } from "./QueryTreesPanel";
import { buildStationTrees } from "@/mocks/fixtures";
import type { QueryResponse, TreeKind } from "@/lib/types";

const trees = buildStationTrees({
  predicateLabel: "city = 'San Jose'",
  prunedSites: [1, 3],
});

const response = trees as unknown as QueryResponse;

describe("QueryTreesPanel", () => {
  it("renders all four tree stages", () => {
    render(<QueryTreesPanel response={response} />);

    for (const title of [
      "Initial tree",
      "Initial optimized tree",
      "Localized tree",
      "Optimized tree",
    ]) {
      expect(screen.getByText(title)).toBeInTheDocument();
    }
  });

  it("reports how many fragments each stage prunes", () => {
    render(<QueryTreesPanel response={response} />);

    const optimizedCard = screen
      .getByText("Optimized tree")
      .closest("[data-tree-stage]");
    expect(optimizedCard).not.toBeNull();
    expect(optimizedCard).toHaveAttribute("data-tree-stage", "optimized_tree");
    expect(
      screen.getAllByText(/2 pruned/).length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("renders the stage identifiers for debugging", () => {
    render(<QueryTreesPanel response={response} />);

    for (const stage of [
      "initial_tree",
      "initial_optimized_tree",
      "localized_tree",
      "optimized_tree",
    ] as TreeKind[]) {
      expect(screen.getByTestId(`tree-stage-${stage}`)).toBeInTheDocument();
    }
  });
});
