import { describe, expect, it } from "vitest";
import { createRateLimiter } from "./rateLimit";

describe("createRateLimiter", () => {
  it("limits requests during a window and resets afterward", () => {
    const limit = createRateLimiter(2, 1_000);

    expect(limit("client", 0).allowed).toBe(true);
    expect(limit("client", 1).allowed).toBe(true);
    expect(limit("client", 2).allowed).toBe(false);
    expect(limit("other-client", 2).allowed).toBe(true);
    expect(limit("client", 1_000).allowed).toBe(true);
  });
});
