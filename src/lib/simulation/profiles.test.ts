import { describe, expect, it } from "vitest";
import { componentCatalog } from "@/lib/catalog/components";
import { resolveNode, sanitizeOverrides } from "./presets";
import { baseOf, knownIds, profileFor, publishedIds } from "./profiles";

const all = componentCatalog.map((item) => ({
  ...item,
  profile: profileFor(item.id, item.category),
  base: baseOf(item.id, item.category),
}));
const base = (id: string) => all.find((item) => item.id === id)!.base;

describe("behaviour profiles", () => {
  it("cover every component in the catalog, once each", () => {
    expect([...knownIds].sort()).toEqual(
      componentCatalog.map((item) => item.id).sort(),
    );
  });

  it("only publish limits for components that exist", () => {
    const known = new Set(knownIds);
    expect(publishedIds.filter((id) => !known.has(id))).toEqual([]);
  });

  it("say where every number comes from", () => {
    for (const { profile } of all) {
      expect(profile.estimate).toMatch(/^\S.*\.$/);
      if (!profile.source) continue;
      expect(profile.source.says).toMatch(/^[A-Z0-9].*\.$/);
      expect(profile.source.url).toMatch(/^https:\/\/\S+$/);
    }
  });

  it("say how each load balancer notices that a server is down", () => {
    for (const { profile, id } of all) {
      expect(!!profile.checks, id).toBe(profile.preset === "loadBalancer");
      if (!profile.checks) continue;
      expect(profile.checks.says).toMatch(/^[A-Z].*\.$/);
      expect(profile.checks.url).toMatch(/^https:\/\/\S+$/);
    }
    expect(base("aws-alb")).toMatchObject({ takesOver: true, noticeS: 45, returnS: 135 });
    expect(base("haproxy")).toMatchObject({ noticeS: 5, returnS: 3 });
    expect(base("api-gateway").takesOver).toBe(false);
  });

  it("stay inside the limits a setting can have", () => {
    for (const { profile } of all) {
      // No capacity of its own, for what is limited by how many it runs at once.
      const { capacity, ...others } = profile.defaults;
      const { oneWriter, ...rest } = capacity === Infinity ? others : profile.defaults;
      expect(oneWriter ?? true).toBe(true);
      expect(sanitizeOverrides({ ...profile.defaults })).toEqual(rest);
    }
  });

  it("run a whole number of requests at a time, at least one", () => {
    for (const { id, base } of all) {
      if (!Number.isFinite(base.capacity) || base.latencyMs === 0) continue;
      expect((base.capacity * base.latencyMs) / 1000, id).toBeGreaterThanOrEqual(1 - 1e-9);
    }
  });

  it("give servers somewhere to wait, and refuse at once where there is a quota", () => {
    expect(base("api-server").buffer).toBe(511);
    expect(base("aws-lambda").buffer).toBe(0);
    expect(base("dynamodb").buffer).toBe(0);
  });

  it("tell things of the same type apart", () => {
    const capacity = ["postgresql", "dynamodb", "cassandra", "snowflake"].map(
      (id) => base(id).capacity,
    );
    expect(new Set(capacity).size).toBe(4);
  });

  it("fall back to something general for a component people add themselves", () => {
    expect(profileFor("my-own-thing", "database")).toBe(
      profileFor("sql-database", "database"),
    );
  });

  it("let a setting win over the default, even when it turns it off", () => {
    const { preset, defaults } = profileFor("stripe", "integrations");
    const stripe = (overrides = {}) =>
      resolveNode({ id: "stripe", preset, defaults, overrides });
    expect(stripe().rateLimit).toBe(100);
    expect(stripe({ rateLimit: undefined }).rateLimit).toBe(100);
    expect(stripe({ rateLimit: 0 }).rateLimit).toBe(0);
  });
});
