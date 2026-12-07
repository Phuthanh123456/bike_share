import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { TreeNodeView } from "./TreeNodeView";
import type { TreeNode } from "@/lib/types";

const leaf: TreeNode = {
  id: "leaf",
  operator: "relation",
  label: "STATION_1",
  children: [],
  site_id: 1,
  fragment_id: "STATION_1",
};

const parent: TreeNode = {
  id: "parent",
  operator: "union_all",
  label: "STATION fragments",
  children: [leaf],
  site_id: null,
};

const pruned: TreeNode = {
  id: "pruned",
  operator: "relation",
  label: "STATION_2",
  children: [],
  site_id: 2,
  fragment_id: "STATION_2",
  pruned: true,
};

describe("TreeNodeView", () => {
  it("renders operator and label", () => {
    render(<TreeNodeView node={leaf} />);

    expect(screen.getByText("relation")).toBeInTheDocument();
    expect(screen.getByText("STATION_1")).toBeInTheDocument();
  });

  it("shows the owning Site as a badge", () => {
    render(<TreeNodeView node={leaf} />);

    expect(screen.getByText("Site 1")).toBeInTheDocument();
  });

  it("marks pruned fragments", () => {
    render(<TreeNodeView node={pruned} />);

    expect(screen.getByText("pruned")).toBeInTheDocument();
    expect(screen.getByTestId("tree-node")).toHaveAttribute(
      "data-pruned",
      "true",
    );
  });

  it("renders children and collapses them on click", async () => {
    const user = userEvent.setup();
    render(<TreeNodeView node={parent} defaultExpanded />);

    expect(screen.getByText("STATION_1")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /STATION fragments/ }));

    expect(screen.queryByText("STATION_1")).not.toBeInTheDocument();
  });

  it("expands children when collapsed by default", async () => {
    const user = userEvent.setup();
    render(<TreeNodeView node={parent} />);

    expect(screen.queryByText("STATION_1")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /STATION fragments/ }));

    expect(screen.getByText("STATION_1")).toBeInTheDocument();
  });
});
