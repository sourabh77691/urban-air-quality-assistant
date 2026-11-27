import { describe, expect, it } from "vitest";
import {
  buildDeterministicCausalInterventions,
  computeFamilyBioDosage,
  computeSteadyStateIndoorPm25,
  simulate24HourTwin
} from "@/domain/physics/aeroTwin";
import type { EnvironmentalTelemetry, HouseholdInput } from "@/domain/types";

const SAMPLE_TELEMETRY: EnvironmentalTelemetry = {
  locationLabel: "New Delhi, IN",
  latitude: 28.6139,
  longitude: 77.209,
  pm25UgM3: 240,
  pm10UgM3: 380,
  no2Ppb: 65,
  o3Ppb: 32,
  temperatureC: 11,
  windSpeedKmh: 4,
  boundaryLayerMeters: 210,
  inversionSeverity: "severe",
  source: "deterministic_fallback",
  timestampIso: "2026-11-27T15:00:00.000Z"
};

const BASE_HOUSEHOLD: HouseholdInput = {
  location: "New Delhi",
  roomVolumeM3: 65,
  windowSealingGrade: "leaky",
  cookingFuel: "lpg_gas_unvented",
  filtration: "none",
  commuteMode: "two_wheeler_open",
  family: [
    { id: "m1", name: "Child", group: "infant_toddler", outdoorHours: 2, indoorHours: 22 },
    { id: "m2", name: "Commuter", group: "outdoor_commuter", outdoorHours: 5, indoorHours: 19 },
    { id: "m3", name: "Senior", group: "asthmatic_elderly", outdoorHours: 1, indoorHours: 23 }
  ]
};

describe("Aero-Twin Environmental & IAQ Physics Engine", () => {
  it("reduces steady-state indoor PM2.5 when sealing windows and adding HEPA filtration", () => {
    const unfilteredLeaky = computeSteadyStateIndoorPm25(240, {
      roomVolumeM3: 65,
      windowSealingGrade: "leaky",
      cookingFuel: "lpg_gas_unvented",
      filtration: "none"
    });

    const filteredSealed = computeSteadyStateIndoorPm25(240, {
      roomVolumeM3: 65,
      windowSealingGrade: "weatherstripped",
      cookingFuel: "induction_electric",
      filtration: "hepa_h13_multi"
    });

    expect(filteredSealed).toBeLessThan(unfilteredLeaky * 0.25);
    expect(filteredSealed).toBeGreaterThanOrEqual(4);
  });

  it("models 24-hour thermal inversion peaks and afternoon dispersion troughs", () => {
    const curve = simulate24HourTwin(SAMPLE_TELEMETRY, BASE_HOUSEHOLD);
    expect(curve).toHaveLength(24);

    const morningInversion = curve[8];
    const afternoonDispersion = curve[14];
    expect(morningInversion).toBeDefined();
    expect(afternoonDispersion).toBeDefined();

    if (morningInversion && afternoonDispersion) {
      expect(morningInversion.inversionActive).toBe(true);
      expect(afternoonDispersion.inversionActive).toBe(false);
      expect(morningInversion.outdoorPm25).toBeGreaterThan(afternoonDispersion.outdoorPm25);
      expect(afternoonDispersion.boundaryLayerMeters).toBeGreaterThan(
        morningInversion.boundaryLayerMeters
      );
    }
  });

  it("computes personalized bio-dosage and cigarette equivalence across vulnerability groups", () => {
    const curve = simulate24HourTwin(SAMPLE_TELEMETRY, BASE_HOUSEHOLD);
    const dosages = computeFamilyBioDosage(curve, BASE_HOUSEHOLD);

    expect(dosages).toHaveLength(3);
    for (const d of dosages) {
      expect(d.inhaledPm25UgDay).toBeGreaterThan(0);
      expect(d.cigaretteEquivalence).toBeGreaterThan(1);
      expect(["high", "severe"]).toContain(d.riskTier);
    }
  });

  it("generates three causal interventions with quantified PM2.5 and CO2e deltas", () => {
    const interventions = buildDeterministicCausalInterventions(SAMPLE_TELEMETRY, BASE_HOUSEHOLD);
    expect(interventions).toHaveLength(3);

    const categories = interventions.map((i) => i.category);
    expect(categories).toEqual([
      "low_emission_routine",
      "indoor_air_hack",
      "sustainable_alternative"
    ]);

    for (const item of interventions) {
      expect(item.deltaPm25UgM3).toBeGreaterThan(0);
      expect(item.deltaPm25Percent).toBeGreaterThan(0);
      expect(item.cigarettesSavedPerDay).toBeGreaterThan(0);
      expect(item.actionSteps.length).toBeGreaterThanOrEqual(2);
    }
  });
});
