// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CommunityMicroGrid } from "@/components/CommunityMicroGrid";
import { UrbanAirDashboard } from "@/components/UrbanAirDashboard";
import { VisionAuditorPanel } from "@/components/VisionAuditorPanel";
import {
  buildDeterministicCausalInterventions,
  computeFamilyBioDosage,
  simulate24HourTwin
} from "@/domain/physics/aeroTwin";
import type { EnvironmentalTelemetry, HouseholdInput } from "@/domain/types";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const MOCK_TELEMETRY: EnvironmentalTelemetry = {
  locationLabel: "New Delhi, IN",
  latitude: 28.6139,
  longitude: 77.209,
  pm25UgM3: 248,
  pm10UgM3: 392,
  no2Ppb: 68,
  o3Ppb: 34,
  temperatureC: 11.5,
  windSpeedKmh: 4.2,
  boundaryLayerMeters: 210,
  inversionSeverity: "severe",
  source: "deterministic_fallback",
  timestampIso: "2026-11-27T15:00:00.000Z"
};

const MOCK_INPUT: HouseholdInput = {
  location: "New Delhi",
  roomVolumeM3: 68,
  windowSealingGrade: "standard",
  cookingFuel: "lpg_gas_unvented",
  filtration: "none",
  commuteMode: "two_wheeler_open",
  family: [
    { id: "m-1", name: "Aarav (Child)", group: "infant_toddler", outdoorHours: 2, indoorHours: 22 }
  ]
};

describe("UrbanAirDashboard, VisionAuditorPanel & CommunityMicroGrid", () => {
  it("supports family roster editing, category filtering, and live plan recalculation", async () => {
    const hourlyCurve = simulate24HourTwin(MOCK_TELEMETRY, MOCK_INPUT);
    const familyDosages = computeFamilyBioDosage(hourlyCurve, MOCK_INPUT);
    const interventions = buildDeterministicCausalInterventions(MOCK_TELEMETRY, MOCK_INPUT);

    vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes("/api/community")) {
        return Promise.resolve(new Response(JSON.stringify({ posts: [] }), { status: 200 }));
      }
      return Promise.resolve(
        new Response(
          JSON.stringify({
            telemetry: { ...MOCK_TELEMETRY, locationLabel: "London, UK", pm25UgM3: 46 },
            hourlyCurve,
            familyDosages,
            interventions,
            meta: {
              aiSource: "gemini_2_5_pro",
              telemetrySource: "live_api",
              cacheHit: false,
              latencyMs: 12.4
            }
          }),
          { status: 200 }
        )
      );
    });

    render(
      <UrbanAirDashboard
        initial={{
          input: MOCK_INPUT,
          telemetry: MOCK_TELEMETRY,
          hourlyCurve,
          familyDosages,
          interventions
        }}
      />
    );

    expect(
      screen.getByRole("heading", { level: 1, name: /Urban Air Quality Assistant/i })
    ).toBeDefined();

    const alertBanner = screen.getByRole("alert");
    expect(alertBanner.getAttribute("aria-live")).toBe("assertive");

    // Add and remove a family member
    fireEvent.click(screen.getByRole("button", { name: /\+ Add Family Member/i }));
    expect(screen.getByText(/2 Members/i)).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: /Remove Member 2/i }));
    expect(screen.getByText(/1 Members/i)).toBeDefined();

    // Filter causal cards
    const iaqFilterBtn = screen.getByRole("button", { name: /Indoor Air Hacks/i });
    fireEvent.click(iaqFilterBtn);
    expect(iaqFilterBtn.getAttribute("aria-pressed")).toBe("true");

    // Update location and submit form
    fireEvent.change(screen.getByLabelText(/City or Neighborhood/i), {
      target: { value: "London" }
    });
    fireEvent.click(screen.getByRole("button", { name: /Generate Quantified Action Plan/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain("London, UK");
    });
  });

  it("runs multimodal vision audit and renders zero-cost IAQ hacks", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          result: {
            detectedSubject: "window_seal",
            leakOrSaturationPercent: 62,
            severity: "moderate",
            estimatedAchPenalty: 0.58,
            zeroCostHacks: ["Roll a damp towel along the window sill gap"],
            estimatedPm25ReductionPercent: 39,
            source: "gemini_vision"
          }
        }),
        { status: 200 }
      )
    );

    render(<VisionAuditorPanel />);
    fireEvent.click(screen.getByRole("button", { name: /Run Sample Window-Gap Audit/i }));

    await waitFor(() => {
      expect(screen.getByText(/Immediate Zero-Cost IAQ Hacks/i)).toBeDefined();
      expect(screen.getByText(/Roll a damp towel along the window sill gap/i)).toBeDefined();
    });
  });

  it("loads and publishes neighborhood initiatives in CommunityMicroGrid", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            posts: [
              {
                id: "g-1",
                neighborhood: "Pitampura",
                category: "clean_air_shelter",
                title: "Filtered Community Hall",
                schedule: "08:00 - 11:00",
                estimatedCo2SavedKg: 15,
                participantsCount: 12
              }
            ]
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            posts: [
              {
                id: "g-2",
                neighborhood: "Pitampura Block B",
                category: "carpool_pool",
                title: "Morning School EV Pool",
                schedule: "Daily 07:30 – 10:30",
                estimatedCo2SavedKg: 12.5,
                participantsCount: 1
              }
            ]
          }),
          { status: 201 }
        )
      );

    render(<CommunityMicroGrid />);
    await waitFor(() => {
      expect(screen.getByText(/Filtered Community Hall/i)).toBeDefined();
    });

    fireEvent.change(screen.getByLabelText(/Initiative Title/i), {
      target: { value: "Morning School EV Pool" }
    });
    fireEvent.click(screen.getByRole("button", { name: /Post to Micro-Grid/i }));

    await waitFor(() => {
      expect(screen.getByText(/Published to neighborhood micro-grid\./i)).toBeDefined();
    });
  });
});
