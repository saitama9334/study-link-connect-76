import { describe, test } from "node:test";
import assert from "node:assert/strict";
const expect = (actual: number) => ({ toBe: (expected: number) => assert.equal(actual, expected) });
import { extractionScore, sourcePercent, planPercent } from "./studyPlanProgress";

const plan = {
  source_progress: { source: 0 },
  ai_plan: { days: [{ tasks: [{ id: "a", sourceId: "source" }, { id: "b", sourceId: "source" }] }] },
  completed_tasks: [] as string[],
};
describe("live Study Plan progress", () => {
  test("source extraction automatically advances the slider", () => {
    expect(sourcePercent(plan, "source", { ingestion_status: "queued", chars: 0 })).toBe(10);
    expect(sourcePercent(plan, "source", { ingestion_status: "processing", chars: 0 })).toBe(25);
    expect(sourcePercent(plan, "source", { ingestion_status: "completed", chars: 500 })).toBe(50);
  });
  test("adding extracted text moves an empty completed source forward", () => {
    expect(extractionScore({ ingestion_status: "completed", chars: 0 })).toBe(0);
    expect(sourcePercent(plan, "source", { ingestion_status: "completed", chars: 1 })).toBe(50);
  });
  test("daily assistant tasks advance their source and the overall plan", () => {
    const sources = new Map([["source", { ingestion_status: "completed", chars: 500 }]]);
    expect(planPercent({ ...plan, completed_tasks: ["a"] }, sources)).toBe(75);
    expect(planPercent({ ...plan, completed_tasks: ["a", "b", "unknown"] }, sources)).toBe(100);
  });
  test("manual progress is retained during regeneration or extraction failure", () => {
    expect(sourcePercent({ ...plan, source_progress: { source: 85 } }, "source", { ingestion_status: "failed", chars: 0 })).toBe(85);
  });
});