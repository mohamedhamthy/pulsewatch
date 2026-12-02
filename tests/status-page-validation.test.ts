import assert from "node:assert/strict";
import test from "node:test";
import { statusPageInputSchema, statusPagePatchSchema } from "../lib/validation/status-page";

const validStatusPage = {
  name: "Public services",
  slug: "public-services",
  description: "Service health",
  isPublic: false,
  brandName: "Example",
  brandColor: "#123abc",
  monitorIds: ["monitor-1"],
};

test("validates private status pages, branding, and selected monitor IDs", () => {
  assert.equal(statusPageInputSchema.safeParse(validStatusPage).success, true);
});

test("rejects duplicate monitor selections, unsafe slugs, and malformed branding", () => {
  assert.equal(statusPageInputSchema.safeParse({ ...validStatusPage, monitorIds: ["monitor-1", "monitor-1"] }).success, false);
  assert.equal(statusPageInputSchema.safeParse({ ...validStatusPage, slug: "../private" }).success, false);
  assert.equal(statusPageInputSchema.safeParse({ ...validStatusPage, brandColor: "red" }).success, false);
  assert.equal(statusPagePatchSchema.safeParse({}).success, false);
});
