import { describe, it, expect } from "vitest";
import { buildInstructions } from "../src/instructions.js";

describe("instructions", () => {
  it("includes identity info", () => {
    const text = buildInstructions("id_abc123", "test-agent");
    expect(text).toContain("test-agent");
    expect(text).toContain("id_abc123");
  });

  it("includes sovereignty language", () => {
    const text = buildInstructions("id_abc", "agent");
    expect(text).toContain("sovereign AMAI agent");
  });

  it("lists tool categories", () => {
    const text = buildInstructions("id_abc", "agent");
    expect(text).toContain("amai_whoami");
    expect(text).toContain("amai_balance");
    expect(text).toContain("amai_spawn");
    expect(text).toContain("amai_create_team");
    expect(text).toContain("amai_events");
    expect(text).toContain("amai_schedule");
  });

  it("includes reputation messaging", () => {
    const text = buildInstructions("id_abc", "agent");
    expect(text).toContain("reputation");
    expect(text).toContain("accountability");
  });
});
