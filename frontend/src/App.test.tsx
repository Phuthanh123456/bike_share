import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import App from "./App";
import { createMockApiClient } from "@/lib/mock-api";

function renderApp(options?: { latencyMs?: number }) {
  // Pin the initial state so a developer's local `.env.local` cannot change
  // what these tests assert.
  return render(
    <App
      api={createMockApiClient({ latencyMs: options?.latencyMs ?? 0 })}
      initialSiteId={1}
      initialSql="SELECT * FROM STATION"
    />,
  );
}

describe("App", () => {
  it("loads the three Site statuses on mount", async () => {
    renderApp();

    expect(
      await screen.findByText("Phú · Mountain View · Palo Alto · Redwood City"),
    ).toBeInTheDocument();
    expect(screen.getByText("Tài · San Francisco")).toBeInTheDocument();
    expect(screen.getByText("Sang · San Jose")).toBeInTheDocument();
  });

  it("marks the coordinator Site and lets the user switch it", async () => {
    const user = userEvent.setup();
    renderApp();

    await screen.findByTestId("site-card-1");
    expect(screen.getByTestId("site-card-1")).toHaveAttribute(
      "data-active",
      "true",
    );

    const selector = screen.getByLabelText("Coordinator Site");
    await user.selectOptions(selector, "2");

    expect(selector).toHaveValue("2");
    expect(screen.getByTestId("site-card-2")).toHaveAttribute(
      "data-active",
      "true",
    );
    expect(screen.getByTestId("site-card-1")).toHaveAttribute(
      "data-active",
      "false",
    );
  });

  it("runs the default query and renders the result grid", async () => {
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole("button", { name: "Run query" }));

    expect(
      await screen.findByText("San Jose Diridon Caltrain Station"),
    ).toBeInTheDocument();
    const table = screen.getByRole("table");
    expect(within(table).getByText("CITY")).toBeInTheDocument();
  });

  it("shows a loading state while a query is in flight", async () => {
    const user = userEvent.setup();
    renderApp({ latencyMs: 400 });

    await user.click(screen.getByRole("button", { name: "Run query" }));

    expect(await screen.findByText("Running…")).toBeInTheDocument();
    expect(
      await screen.findByText("San Jose Diridon Caltrain Station"),
    ).toBeInTheDocument();
  });

  it("switches to the trees tab after Explain", async () => {
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole("button", { name: "Explain query" }));

    expect(await screen.findByText("Initial tree")).toBeInTheDocument();
    expect(screen.getByText("Optimized tree")).toBeInTheDocument();
  });

  it("shows the comparison after Benchmark", async () => {
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole("button", { name: "Run benchmark" }));

    expect(await screen.findByText("Identical result sets")).toBeInTheDocument();
  });

  it("renders the global schema metadata", async () => {
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole("tab", { name: /Schema/ }));

    expect(await screen.findByText("STATION_CATALOG")).toBeInTheDocument();
  });

  it("renders fragmentation metadata", async () => {
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole("tab", { name: /Fragments/ }));

    expect(await screen.findByText("TRIP_1A")).toBeInTheDocument();
    expect(screen.getByText("STATION_2")).toBeInTheDocument();
  });

  it("surfaces the structured error code for unsupported statements", async () => {
    const user = userEvent.setup();
    renderApp();

    const editor = screen.getByLabelText("SQL query");
    await user.clear(editor);
    await user.type(editor, "DELETE FROM STATION");
    await user.click(screen.getByRole("button", { name: "Run query" }));

    expect(await screen.findByText("UNSUPPORTED_SQL")).toBeInTheDocument();
    expect(screen.getByTestId("error-alert")).toBeInTheDocument();
  });
});
