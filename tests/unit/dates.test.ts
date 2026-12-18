import { describe, expect, it } from "vitest";
import {
  addDays,
  dateRange,
  daysBetween,
  localDate,
  puzzleNumber,
  utcDate,
  withinServerWindow,
} from "@/lib/dates";

describe("dates", () => {
  it("adds days across month and year ends", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
  });

  it("counts days between dates", () => {
    expect(daysBetween("2027-01-01", "2027-01-22")).toBe(21);
    expect(daysBetween("2027-01-22", "2027-01-01")).toBe(-21);
  });

  it("numbers puzzles from the launch date", () => {
    expect(puzzleNumber("2027-01-15", "2027-01-15")).toBe(1);
    expect(puzzleNumber("2027-01-15", "2027-01-26")).toBe(12);
  });

  it("uses the local calendar date", () => {
    expect(localDate(new Date(2027, 0, 5, 23, 59))).toBe("2027-01-05");
    expect(localDate(new Date(2027, 11, 31, 0, 1))).toBe("2027-12-31");
  });

  it("gives the UTC date", () => {
    expect(utcDate(new Date("2027-01-05T23:30:00Z"))).toBe("2027-01-05");
  });

  it("accepts dates within ±1 day of the server's UTC date", () => {
    const now = new Date("2027-01-10T12:00:00Z");
    expect(withinServerWindow("2027-01-09", now)).toBe(true);
    expect(withinServerWindow("2027-01-10", now)).toBe(true);
    expect(withinServerWindow("2027-01-11", now)).toBe(true);
    expect(withinServerWindow("2027-01-12", now)).toBe(false);
    expect(withinServerWindow("2027-01-08", now)).toBe(false);
  });

  it("lists a date range inclusive", () => {
    expect(dateRange("2027-01-30", "2027-02-02")).toEqual([
      "2027-01-30",
      "2027-01-31",
      "2027-02-01",
      "2027-02-02",
    ]);
    expect(dateRange("2027-01-02", "2027-01-01")).toEqual([]);
  });
});
