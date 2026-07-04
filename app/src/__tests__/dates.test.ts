import { todayISODate } from "../lib/dates";

describe("todayISODate", () => {
  it("returns an ISO date without time", () => {
    expect(todayISODate()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
