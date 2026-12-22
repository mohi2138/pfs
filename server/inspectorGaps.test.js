import test from "node:test";
import assert from "node:assert/strict";
import { gapFilterQuery, getPlotGaps } from "./inspectorGaps.js";

test("soil-test gap identifies every test not marked complete", () => {
  const gaps = getPlotGaps({
    soilNutrients: { status: "Yes" },
    phTest: { status: "No" },
    soilSalinity: {},
  });

  assert.deepEqual(gaps[0], {
    code: "missing-soil-test",
    label: "Missing soil test",
    details: ["pH", "Soil salinity"],
  });
});

test("PHI review flags a failed answer or recorded spray without an answer", () => {
  assert.equal(
    getPlotGaps({ agrochemicals: { phiFollowed: "No" } }).some((gap) => gap.code === "phi-review"),
    true,
  );
  assert.equal(
    getPlotGaps({
      agrochemicals: {
        pestRecords: [{ chemical: "Product A", daysBeforeHarvestSprayed: "7" }],
      },
    }).some((gap) => gap.code === "phi-review"),
    true,
  );
  assert.equal(
    getPlotGaps({
      agrochemicals: {
        phiFollowed: "Yes",
        pestRecords: [{ chemical: "Product A", daysBeforeHarvestSprayed: "7" }],
      },
    }).some((gap) => gap.code === "phi-review"),
    false,
  );
  assert.equal(
    getPlotGaps({ agrochemicals: { pestRecords: [{ chemical: "", dateMethod: "" }] } })
      .some((gap) => gap.code === "phi-review"),
    false,
  );
});

test("gap filter queries are scoped to matching soil or PHI records", () => {
  const soilQuery = gapFilterQuery("missing-soil-test");
  const phiQuery = gapFilterQuery("phi-review");

  assert.equal(soilQuery.$or.length, 3);
  assert.equal(phiQuery.$or.length, 2);
  assert.deepEqual(gapFilterQuery("all"), {});
});
