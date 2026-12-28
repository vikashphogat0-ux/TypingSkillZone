import test from "node:test";
import assert from "node:assert/strict";
import { familyForCode, renderCategories, renderFamilyFilters } from "../frontend/app/catalogue.js";

test("new catalogue recognises only the seven approved exam families", () => {
  const allowed = [
    "AIIMS_CRE_LDC_EN", "AHC_RO_EN", "CAPF_DIRECT_2023_CRPF_HCM_EN",
    "DELHI_POLICE_HCM_EN", "SSC_CHSL_2026_LDC_JSA_EN", "RRB_NTPC_2025_CBTST_EN",
    "UP_POLICE_ASI_CLERK_EN"
  ];
  assert.deepEqual(allowed.map(familyForCode), [
    "AIIMS", "AHC", "CAPF", "DELHI_POLICE", "SSC", "RRB_NTPC", "UP_POLICE"
  ]);
  assert.equal(familyForCode("UNLISTED_EXAM_EN"), null);
});

test("catalogue groups are collapsed by default and render real family emblems", () => {
  const profiles = [
    { code: "AIIMS_CRE_LDC_EN", name: "AIIMS CRE LDC English", language: "English", status: "active", duration_minutes: 15, passing_wpm: 35 },
    { code: "CAPF_DIRECT_2023_CRPF_HCM_EN", name: "CRPF HCM English", language: "English", status: "active", duration_minutes: 10, passing_wpm: 35 },
    { code: "CAPF_JOINT_HCM_EN", name: "Joint CAPF HCM English", language: "English", status: "active" },
    { code: "UNLISTED_EXAM_EN", name: "Unlisted profile", language: "English", status: "active" }
  ];
  const html = renderCategories(profiles, { base: "/rebuild" });
  assert.equal((html.match(/<details class="category"/g) || []).length, 2);
  assert.match(html, /aiims-new-delhi\.webp/);
  assert.match(html, /crpf\.webp/);
  assert.match(html, /bsf\.webp/);
  assert.doesNotMatch(html, /Unlisted profile/);
  assert.doesNotMatch(html, /open>/);
});

test("family filters expose only active approved families", () => {
  const profiles = [
    { code: "SSC_CHSL_2026_LDC_JSA_EN" },
    { code: "UP_POLICE_ASI_CLERK_EN" },
    { code: "UNLISTED_EXAM_EN" }
  ];
  const html = renderFamilyFilters(profiles);
  assert.match(html, /Staff Selection Commission/);
  assert.match(html, /Uttar Pradesh Police/);
  assert.doesNotMatch(html, /Other/);
});
