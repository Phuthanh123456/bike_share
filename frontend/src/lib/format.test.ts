import { describe, expect, it } from "vitest";
import {
  formatBytes,
  formatCellValue,
  formatDuration,
  formatNumber,
  isNullishCell,
} from "./format";

describe("formatBytes", () => {
  it("returns an em dash for null, undefined and NaN", () => {
    expect(formatBytes(null)).toBe("—");
    expect(formatBytes(undefined)).toBe("—");
    expect(formatBytes(Number.NaN)).toBe("—");
  });

  it("formats values below 1 KB as bytes", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(1023)).toBe("1023 B");
  });

  it("formats kilobytes with one decimal place", () => {
    expect(formatBytes(1024)).toBe("1.0 KB");
    expect(formatBytes(1536)).toBe("1.5 KB");
    expect(formatBytes(10 * 1024)).toBe("10.0 KB");
  });

  it("formats megabytes and gigabytes", () => {
    expect(formatBytes(1024 * 1024)).toBe("1.0 MB");
    expect(formatBytes(1_500_000)).toBe("1.4 MB");
    expect(formatBytes(2 * 1024 ** 3)).toBe("2.0 GB");
  });

  it("never emits negative sizes", () => {
    expect(formatBytes(-100)).toBe("0 B");
  });
});

describe("formatDuration", () => {
  it("returns an em dash for missing values", () => {
    expect(formatDuration(null)).toBe("—");
    expect(formatDuration(undefined)).toBe("—");
  });

  it("formats sub-second durations as whole milliseconds", () => {
    expect(formatDuration(0)).toBe("0 ms");
    expect(formatDuration(42.4)).toBe("42 ms");
    expect(formatDuration(999)).toBe("999 ms");
  });

  it("formats seconds with two decimals below 10 s", () => {
    expect(formatDuration(1000)).toBe("1.00 s");
    expect(formatDuration(1500)).toBe("1.50 s");
  });

  it("formats seconds with one decimal from 10 s upwards", () => {
    expect(formatDuration(12_345)).toBe("12.3 s");
  });

  it("formats minutes for long runs", () => {
    expect(formatDuration(90_000)).toBe("1m 30s");
  });
});

describe("formatNumber", () => {
  it("returns an em dash for missing values", () => {
    expect(formatNumber(null)).toBe("—");
    expect(formatNumber(undefined)).toBe("—");
  });

  it("groups thousands using the en-US locale", () => {
    expect(formatNumber(0)).toBe("0");
    expect(formatNumber(10_000)).toBe("10,000");
    expect(formatNumber(1_234_567)).toBe("1,234,567");
  });
});

describe("formatCellValue", () => {
  it("renders SQL NULL-like values as the NULL marker", () => {
    expect(formatCellValue(null)).toBe("NULL");
  });

  it("renders undefined as an empty string", () => {
    expect(formatCellValue(undefined)).toBe("");
  });

  it("passes strings through untouched", () => {
    expect(formatCellValue("San Jose")).toBe("San Jose");
    expect(formatCellValue("")).toBe("");
  });

  it("renders numbers and booleans", () => {
    expect(formatCellValue(0)).toBe("0");
    expect(formatCellValue(42.5)).toBe("42.5");
    expect(formatCellValue(true)).toBe("true");
    expect(formatCellValue(false)).toBe("false");
  });

  it("serializes objects as compact JSON", () => {
    expect(formatCellValue({ a: 1 })).toBe('{"a":1}');
    expect(formatCellValue([1, 2])).toBe("[1,2]");
  });

  it("renders dates as ISO 8601 strings", () => {
    expect(formatCellValue(new Date("2026-01-02T03:04:05.000Z"))).toBe(
      "2026-01-02T03:04:05.000Z",
    );
  });
});

describe("isNullishCell", () => {
  it("is true only for null", () => {
    expect(isNullishCell(null)).toBe(true);
    expect(isNullishCell(undefined)).toBe(false);
    expect(isNullishCell("")).toBe(false);
    expect(isNullishCell(0)).toBe(false);
  });
});
