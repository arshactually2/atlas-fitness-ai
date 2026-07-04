import { clampProgress, macroProgress, shiftISODate, weekDates } from "../features/demo/nutritionDashboardUtils";

describe("nutrition dashboard utils", () => {
  it("clamps progress values", () => {
    expect(clampProgress(-0.2)).toBe(0);
    expect(clampProgress(0.62)).toBe(0.62);
    expect(clampProgress(1.4)).toBe(1);
    expect(clampProgress(Number.NaN)).toBe(0);
  });

  it("calculates macro progress safely", () => {
    expect(macroProgress(50, 100)).toBe(0.5);
    expect(macroProgress(150, 100)).toBe(1);
    expect(macroProgress(10, 0)).toBe(0);
  });

  it("returns the week containing the selected date", () => {
    const dates = weekDates("2026-06-30");

    expect(dates.map((date) => date.iso)).toEqual([
      "2026-06-29",
      "2026-06-30",
      "2026-07-01",
      "2026-07-02",
      "2026-07-03",
      "2026-07-04",
      "2026-07-05"
    ]);
  });

  it("shifts ISO dates across week controls", () => {
    expect(shiftISODate("2026-06-30", -7)).toBe("2026-06-23");
    expect(shiftISODate("2026-06-30", 7)).toBe("2026-07-07");
  });
});
