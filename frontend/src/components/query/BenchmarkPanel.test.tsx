import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BenchmarkPanel } from "./BenchmarkPanel";
import { MOCK_BENCHMARK } from "@/mocks/fixtures";

describe("BenchmarkPanel", () => {
  it("renders baseline and optimized columns", () => {
    render(<BenchmarkPanel benchmark={MOCK_BENCHMARK.benchmark!} />);

    expect(screen.getByText("Baseline")).toBeInTheDocument();
    expect(screen.getByText("Optimized")).toBeInTheDocument();
  });

  it("confirms that both plans return the same result set", () => {
    render(<BenchmarkPanel benchmark={MOCK_BENCHMARK.benchmark!} />);

    expect(screen.getByText("Identical result sets")).toBeInTheDocument();
  });

  it("shows the speedup from baseline to optimized", () => {
    // 96.4 ms baseline vs 18.6 ms optimized = 5.18x, rounded to one decimal.
    render(<BenchmarkPanel benchmark={MOCK_BENCHMARK.benchmark!} />);

    expect(screen.getByText("5.2× faster")).toBeInTheDocument();
  });

  it("flags differing result sets", () => {
    render(
      <BenchmarkPanel
        benchmark={{ ...MOCK_BENCHMARK.benchmark!, results_equal: false }}
      />,
    );

    expect(screen.getByText("Result sets differ")).toBeInTheDocument();
  });
});
