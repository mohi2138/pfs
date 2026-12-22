const hasValue = (value) => {
  if (Array.isArray(value)) return value.some(hasValue);
  if (value && typeof value === "object") return Object.values(value).some(hasValue);
  return value !== undefined && value !== null && String(value).trim() !== "";
};

const hasSprayEvidence = (agrochemicals = {}) =>
  (Array.isArray(agrochemicals.pestRecords) ? agrochemicals.pestRecords : []).some((record) =>
    ["chemical", "dateMethod", "daysBeforeHarvestSprayed"].some((key) => hasValue(record?.[key])),
  );

export const getPlotGaps = (plot = {}) => {
  const gaps = [];
  const missingSoilTests = [
    ["soilNutrients", "Soil nutrients"],
    ["phTest", "pH"],
    ["soilSalinity", "Soil salinity"],
  ]
    .filter(([key]) => plot[key]?.status !== "Yes")
    .map(([, label]) => label);

  if (missingSoilTests.length) {
    gaps.push({
      code: "missing-soil-test",
      label: "Missing soil test",
      details: missingSoilTests,
    });
  }

  const agrochemicals = plot.agrochemicals || {};
  const phiFollowed = String(agrochemicals.phiFollowed || "").trim();
  if (phiFollowed === "No" || (hasSprayEvidence(agrochemicals) && phiFollowed !== "Yes")) {
    gaps.push({
      code: "phi-review",
      label: "PHI review needed",
      details: [phiFollowed === "No" ? "PHI marked as not followed" : "Spray recorded without a PHI answer"],
    });
  }

  return gaps;
};

export const gapFilterQuery = (gap) => {
  if (gap === "missing-soil-test") {
    return {
      $or: [
        { "soilNutrients.status": { $ne: "Yes" } },
        { "phTest.status": { $ne: "Yes" } },
        { "soilSalinity.status": { $ne: "Yes" } },
      ],
    };
  }

  if (gap === "phi-review") {
    const recordedSpray = {
      $elemMatch: {
        $or: [
          { chemical: { $exists: true, $nin: ["", null] } },
          { dateMethod: { $exists: true, $nin: ["", null] } },
          { daysBeforeHarvestSprayed: { $exists: true, $nin: ["", null] } },
        ],
      },
    };
    return {
      $or: [
        { "agrochemicals.phiFollowed": "No" },
        {
          "agrochemicals.phiFollowed": { $nin: ["Yes", "No"] },
          "agrochemicals.pestRecords": recordedSpray,
        },
      ],
    };
  }

  return {};
};

export const validGapFilters = new Set(["all", "missing-soil-test", "phi-review"]);
