import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import ts from "typescript";

const source = readFileSync(
  new URL("../../src/features/diagnose/scoring.ts", import.meta.url),
  "utf8"
);
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
});
const { buildRecommendationReason, passesSafetyFilter } = await import(
  "data:text/javascript," + encodeURIComponent(outputText)
);

const baseRequest = {
  lightLevel: "any",
  experience: "any",
  careTime: "any",
  safetyTargets: [],
};

test("selected safety filters describe an evidence limit, not a safety guarantee", () => {
  const result = buildRecommendationReason(85, 30, 7, {
    ...baseRequest,
    safetyTargets: ["dog"],
  });
  assert.match(result, /등록된 안전성 점수 기준/);
  assert.match(result, /실제 안전을 보장하지 않습니다/);
  assert.doesNotMatch(result, /안전성 조건도 통과/);
  assert.doesNotMatch(buildRecommendationReason(85, 30, 7, baseRequest), /안전성/);
});

test("copy change does not alter the existing safety filter threshold", () => {
  assert.equal(passesSafetyFilter({ petSafetyScoreDog: 80 }, ["dog"]), true);
  assert.equal(passesSafetyFilter({ petSafetyScoreDog: 79 }, ["dog"]), false);
  assert.equal(passesSafetyFilter({ petSafetyScoreDog: null }, ["dog"]), false);
});
