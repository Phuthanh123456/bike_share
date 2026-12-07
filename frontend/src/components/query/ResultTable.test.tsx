import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ResultTable } from "./ResultTable";

const rows = [
  { CITY: "San Jose", ZIP_CODE: "95112", NOTE: null },
  { CITY: "San Francisco", ZIP_CODE: null, NOTE: "ok" },
];

describe("ResultTable", () => {
  it("renders a header for every column", () => {
    render(<ResultTable columns={["CITY", "ZIP_CODE", "NOTE"]} rows={rows} />);

    expect(screen.getByRole("columnheader", { name: "CITY" })).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: "ZIP_CODE" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "NOTE" })).toBeInTheDocument();
  });

  it("renders cell values in order", () => {
    render(<ResultTable columns={["CITY", "ZIP_CODE"]} rows={rows} />);

    const bodyRows = screen.getAllByRole("row").slice(1);
    expect(bodyRows).toHaveLength(2);
    expect(within(bodyRows[0]).getByText("San Jose")).toBeInTheDocument();
    expect(within(bodyRows[0]).getByText("95112")).toBeInTheDocument();
  });

  it("renders SQL NULL distinctly from the string 'NULL'", () => {
    render(<ResultTable columns={["CITY", "NOTE"]} rows={rows} />);

    const nullCells = screen.getAllByText("NULL");
    expect(nullCells).toHaveLength(1);
    expect(nullCells[0]).toHaveClass("italic");
    expect(screen.queryByText('"NULL"')).not.toBeInTheDocument();
  });

  it("shows an empty message when there are no rows", () => {
    render(<ResultTable columns={["CITY"]} rows={[]} />);

    expect(screen.getByText("No rows returned.")).toBeInTheDocument();
  });

  it("truncates long results and reports the counts", () => {
    const manyRows = Array.from({ length: 5 }, (_, index) => ({
      ID: index + 1,
    }));
    render(<ResultTable columns={["ID"]} rows={manyRows} maxRows={2} />);

    expect(screen.getAllByRole("row")).toHaveLength(3); // header + 2 rows
    expect(screen.getByText("Showing 2 of 5 rows")).toBeInTheDocument();
  });
});
