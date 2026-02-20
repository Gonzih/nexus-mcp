import { describe, it, expect } from "vitest";
import { ok, err } from "../src/types.js";

describe("types", () => {
  describe("ok()", () => {
    it("wraps data in success envelope", () => {
      const result = ok({ balance: 100 });
      expect(result).toEqual({ success: true, data: { balance: 100 } });
    });

    it("wraps string data", () => {
      const result = ok("hello");
      expect(result).toEqual({ success: true, data: "hello" });
    });

    it("wraps null", () => {
      const result = ok(null);
      expect(result).toEqual({ success: true, data: null });
    });

    it("wraps array", () => {
      const result = ok([1, 2, 3]);
      expect(result).toEqual({ success: true, data: [1, 2, 3] });
    });
  });

  describe("err()", () => {
    it("wraps error message", () => {
      const result = err("Not found");
      expect(result).toEqual({
        success: false,
        error: "Not found",
        detail: undefined,
      });
    });

    it("wraps error with detail", () => {
      const result = err("Invalid", "field X required");
      expect(result).toEqual({
        success: false,
        error: "Invalid",
        detail: "field X required",
      });
    });
  });
});
