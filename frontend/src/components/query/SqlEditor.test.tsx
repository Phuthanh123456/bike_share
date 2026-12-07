import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as React from "react";
import { describe, expect, it, vi } from "vitest";
import { SqlEditor } from "./SqlEditor";

const samples = [
  { label: "All stations", sql: "SELECT * FROM STATION" },
  { label: "San Jose", sql: "SELECT * FROM STATION WHERE city = 'San Jose'" },
];

describe("SqlEditor", () => {
  it("shows the current SQL in a textarea", () => {
    render(
      <SqlEditor
        value="SELECT 1 FROM STATION"
        onChange={() => {}}
        onRun={() => {}}
        samples={samples}
      />,
    );

    expect(screen.getByLabelText("SQL query")).toHaveValue(
      "SELECT 1 FROM STATION",
    );
  });

  it("reports typed SQL changes", async () => {
    const user = userEvent.setup();
    function Harness() {
      const [value, setValue] = React.useState("");
      return (
        <SqlEditor
          value={value}
          onChange={setValue}
          onRun={() => {}}
          samples={samples}
        />
      );
    }

    render(<Harness />);
    const textarea = screen.getByLabelText("SQL query");

    await user.type(textarea, "SELECT 2");

    expect(textarea).toHaveValue("SELECT 2");
  });

  it("replaces the editor content when a sample is chosen", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <SqlEditor
        value=""
        onChange={onChange}
        onRun={() => {}}
        samples={samples}
      />,
    );

    await user.click(screen.getByRole("button", { name: "San Jose" }));

    expect(onChange).toHaveBeenCalledWith(samples[1].sql);
  });

  it("runs the query on Ctrl+Enter", async () => {
    const user = userEvent.setup();
    const onRun = vi.fn();
    render(
      <SqlEditor
        value="SELECT * FROM STATION"
        onChange={() => {}}
        onRun={onRun}
        samples={samples}
      />,
    );

    await user.type(screen.getByLabelText("SQL query"), "{Control>}{Enter}{/Control}");

    expect(onRun).toHaveBeenCalledTimes(1);
  });

  it("shows the keyboard hint", () => {
    render(
      <SqlEditor value="" onChange={() => {}} onRun={() => {}} samples={samples} />,
    );

    expect(screen.getByText(/Ctrl\/Cmd \+ Enter/)).toBeInTheDocument();
  });
});
