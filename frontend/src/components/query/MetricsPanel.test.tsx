import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MetricsPanel } from "./MetricsPanel";

describe("MetricsPanel", () => {
  it("formats time, bytes and request counts", () => {
    render(
      <MetricsPanel
        metrics={{
          execution_time_ms: 1536,
          network_bytes: 482_213,
          remote_requests: 2,
        }}
        rowCount={10}
        sitesAccessed={[1, 2]}
        fragmentsAccessed={[
          { site_id: 1, fragment_id: "STATION_1" },
          { site_id: 2, fragment_id: "STATION_2" },
        ]}
      />,
    );

    expect(screen.getByText("1.54 s")).toBeInTheDocument();
    expect(screen.getByText("470.9 KB")).toBeInTheDocument();
    expect(screen.getByText("10")).toBeInTheDocument();
    expect(screen.getByText("STATION_1")).toBeInTheDocument();
    expect(screen.getByText("STATION_2")).toBeInTheDocument();
  });

  it("renders em dashes when /explain provides no metrics", () => {
    render(
      <MetricsPanel
        metrics={{
          execution_time_ms: null,
          network_bytes: null,
          remote_requests: null,
        }}
        rowCount={0}
        sitesAccessed={[]}
        fragmentsAccessed={[]}
      />,
    );

    expect(screen.getAllByText("—").length).toBeGreaterThanOrEqual(3);
  });
});
