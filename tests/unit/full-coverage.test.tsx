// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { POST as postCommunity } from "@/app/api/community/route";
import { GET as getEnvironment } from "@/app/api/environment/route";
import { POST as postVisionAudit } from "@/app/api/vision-audit/route";
import { CommunityMicroGrid } from "@/components/CommunityMicroGrid";
import { FamilyBioDosageTable } from "@/components/FamilyBioDosageTable";
import { HouseholdTwinForm } from "@/components/HouseholdTwinForm";
import { UrbanAirDashboard } from "@/components/UrbanAirDashboard";
import { VisionAuditorPanel } from "@/components/VisionAuditorPanel";
import {
  buildDeterministicCausalInterventions,
  computeFamilyBioDosage,
  simulate24HourTwin
} from "@/domain/physics/aeroTwin";
import type { EnvironmentalTelemetry, HouseholdInput } from "@/domain/types";
import { extractClientIp } from "@/lib/apiHandler";
import { getEnvironmentalTelemetry } from "@/services/environment/telemetry";
import { runMultimodalVisionAudit, TtlLruCache } from "@/services/genai/orchestrator";
import { buildCausalPlanPrompt } from "@/services/genai/prompts";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

const PNG_B64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

const BASE_TELEMETRY: EnvironmentalTelemetry = {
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
  timestampIso: "2026-11-28T06:00:00.000Z"
};

const BASE_INPUT: HouseholdInput = {
  location: "New Delhi",
  roomVolumeM3: 68,
  windowSealingGrade: "standard",
  cookingFuel: "lpg_gas_unvented",
  filtration: "none",
  commuteMode: "two_wheeler_open",
  family: [
    { id: "m-1", name: "Aarav", group: "infant_toddler", outdoorHours: 2, indoorHours: 22 }
  ]
};

describe("100% API, Cache, Telemetry & Physics Branch Coverage", () => {
  it("covers community API error, validation, and rate-limit paths", async () => {
    const badJsonReq = new NextRequest("http://localhost/api/community", {
      method: "POST",
      body: "{bad-json"
    });
    expect((await postCommunity(badJsonReq)).status).toBe(400);

    const invalidZodReq = new NextRequest("http://localhost/api/community", {
      method: "POST",
      headers: { "x-forwarded-for": "198.51.100.10" },
      body: JSON.stringify({
        neighborhood: "X",
        category: "invalid_cat",
        title: "No",
        schedule: "1",
        estimatedCo2SavedKg: -5
      })
    });
    expect((await postCommunity(invalidZodReq)).status).toBe(400);

    vi.spyOn(Array.prototype, "unshift").mockImplementationOnce(() => {
      throw new Error("Simulated storage failure");
    });
    const serverErrReq = new NextRequest("http://localhost/api/community", {
      method: "POST",
      headers: { "x-forwarded-for": "198.51.100.11" },
      body: JSON.stringify({
        neighborhood: "Sector 11",
        category: "smog_alert",
        title: "Evening Construction Dust Alert",
        schedule: "18:00 - 21:00",
        estimatedCo2SavedKg: 5
      })
    });
    expect((await postCommunity(serverErrReq)).status).toBe(500);

    for (let i = 0; i < 40; i += 1) {
      await postCommunity(
        new NextRequest("http://localhost/api/community", {
          method: "POST",
          headers: { "x-forwarded-for": "198.51.100.99" },
          body: "{bad"
        })
      );
    }
    const rateLimited = await postCommunity(
      new NextRequest("http://localhost/api/community", {
        method: "POST",
        headers: { "x-forwarded-for": "198.51.100.99" },
        body: "{bad"
      })
    );
    expect(rateLimited.status).toBe(429);
  });

  it("covers environment validation, vision optional note, cache update, and telemetry AQ failure", async () => {
    const envRes = await getEnvironment(new Request("http://localhost/api/environment?location=a"));
    expect(envRes.status).toBe(400);

    const visionNoNote = await postVisionAudit(
      new Request("http://localhost/api/vision-audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageBase64: PNG_B64, mimeType: "image/png" })
      })
    );
    expect(visionNoNote.status).toBe(200);

    const stoveAudit = await runMultimodalVisionAudit({
      imageBase64: PNG_B64,
      mimeType: "image/png",
      contextNote: "unvented gas stove burner"
    });
    expect(stoveAudit.result.detectedSubject).toBe("kitchen_stove");

    const cache = new TtlLruCache<string>(2, 60_000);
    cache.set("dup", "first");
    cache.set("dup", "second");
    expect(cache.get("dup")).toBe("second");

    expect(
      extractClientIp(new Request("http://localhost", { headers: { "x-forwarded-for": "   " } }))
    ).toBe("local-client");

    const promptNoNotes = buildCausalPlanPrompt(BASE_TELEMETRY, BASE_INPUT, []);
    expect(promptNoNotes).not.toContain("Lifestyle Context:");

    vi.stubEnv("GOOGLE_MAPS_API_KEY", "test-maps-key");
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status: "OK",
            results: [{ formatted_address: "Delhi", geometry: { location: { lat: 28.6, lng: 77.2 } } }]
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(new Response("AQ Down", { status: 503 }));

    const fallbackTel = await getEnvironmentalTelemetry("New Delhi");
    expect(fallbackTel.source).toBe("deterministic_fallback");
  });

  it("covers car_recirculate_ac, metro_filtered, and induction_electric intervention branches", () => {
    const carPlan = buildDeterministicCausalInterventions(BASE_TELEMETRY, {
      ...BASE_INPUT,
      commuteMode: "car_recirculate_ac",
      filtration: "hepa_h13_single",
      cookingFuel: "induction_electric",
      windowSealingGrade: "weatherstripped"
    });
    expect(carPlan.length).toBe(3);

    const metroPlan = buildDeterministicCausalInterventions(BASE_TELEMETRY, {
      ...BASE_INPUT,
      commuteMode: "metro_filtered"
    });
    expect(metroPlan.length).toBe(3);
  });
});

describe("100% UI Component & Edge-State Coverage", () => {
  it("renders all four risk tiers in FamilyBioDosageTable and loading/error states in HouseholdTwinForm", () => {
    render(
      <FamilyBioDosageTable
        adoptedCount={0}
        adoptedReductionRatio={0}
        familyDosages={[
          {
            memberId: "1",
            memberName: "Severe Member",
            group: "infant_toddler",
            inhaledPm25UgDay: 1400,
            effectiveAvgExposureUgM3: 160,
            cigaretteEquivalence: 7.2,
            riskTier: "severe"
          },
          {
            memberId: "2",
            memberName: "High Member",
            group: "pregnant",
            inhaledPm25UgDay: 900,
            effectiveAvgExposureUgM3: 90,
            cigaretteEquivalence: 4.1,
            riskTier: "high"
          },
          {
            memberId: "3",
            memberName: "Moderate Member",
            group: "general_adult",
            inhaledPm25UgDay: 600,
            effectiveAvgExposureUgM3: 50,
            cigaretteEquivalence: 2.2,
            riskTier: "moderate"
          },
          {
            memberId: "4",
            memberName: "Low Member",
            group: "general_adult",
            inhaledPm25UgDay: 250,
            effectiveAvgExposureUgM3: 20,
            cigaretteEquivalence: 0.9,
            riskTier: "low"
          }
        ]}
      />
    );
    expect(screen.getByText("severe")).toBeDefined();
    expect(screen.getByText("high")).toBeDefined();
    expect(screen.getByText("moderate")).toBeDefined();
    expect(screen.getByText("low")).toBeDefined();

    const onVol = vi.fn();
    render(
      <HouseholdTwinForm
        location="Delhi"
        onLocationChange={vi.fn()}
        roomVolumeM3={50}
        onRoomVolumeChange={onVol}
        windowSealingGrade="standard"
        onWindowSealingChange={vi.fn()}
        cookingFuel="induction_electric"
        onCookingFuelChange={vi.fn()}
        filtration="none"
        onFiltrationChange={vi.fn()}
        commuteMode="remote_work"
        onCommuteModeChange={vi.fn()}
        lifestyleNotes=""
        onLifestyleNotesChange={vi.fn()}
        family={BASE_INPUT.family}
        onAddMember={vi.fn()}
        onRemoveMember={vi.fn()}
        onUpdateMember={vi.fn()}
        loading={true}
        errorMsg="Validation failed"
        onSubmit={vi.fn()}
      />
    );
    fireEvent.change(screen.getByLabelText(/Living Zone Volume/i), { target: { value: "0" } });
    expect(onVol).toHaveBeenCalledWith(45);
    expect(screen.getByText("Validation failed")).toBeDefined();
    expect(screen.getByText(/Synthesizing Aero-Twin Plan/i)).toBeDefined();
  });

  it("covers VisionAuditorPanel file upload validation, FileReader, and API failure", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ error: "Vision quota exceeded" }), { status: 429 })
    );

    render(<VisionAuditorPanel />);
    fireEvent.change(screen.getByLabelText(/Inspection Context Note/i), {
      target: { value: "Kitchen hood check" }
    });

    const fileInput = screen.getByLabelText(/Upload Window \/ Stove \/ Filter Photo/i);
    fireEvent.change(fileInput, { target: { files: [] } });

    const badMime = new File(["hello"], "doc.txt", { type: "text/plain" });
    fireEvent.change(fileInput, { target: { files: [badMime] } });
    expect(screen.getByText(/Please upload a JPEG, PNG, or WebP photo/i)).toBeDefined();

    const tinyPng = new File(["x"], "tiny.png", { type: "image/png" });
    fireEvent.change(fileInput, { target: { files: [tinyPng] } });
    await waitFor(() => {
      expect(screen.getByText(/Image file appears empty or corrupted/i)).toBeDefined();
    });

    const validPngFile = new File([new Uint8Array(120)], "valid.png", { type: "image/png" });
    fireEvent.change(fileInput, { target: { files: [validPngFile] } });
    await waitFor(() => {
      expect(screen.getByText(/Vision quota exceeded/i)).toBeDefined();
    });
  });

  it("covers CommunityMicroGrid fetch error, short title validation, and post failure", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response("Server Error", { status: 500 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: "Post rejected" }), { status: 400 })
      );

    render(<CommunityMicroGrid />);
    fireEvent.change(screen.getByLabelText(/Neighborhood \/ Sector/i), {
      target: { value: "Sector 9" }
    });
    fireEvent.change(screen.getByLabelText(/Action Category/i), {
      target: { value: "carpool_pool" }
    });
    fireEvent.change(screen.getByLabelText(/Schedule Window/i), {
      target: { value: "09:00 - 11:00" }
    });

    fireEvent.change(screen.getByLabelText(/Initiative Title/i), { target: { value: "abc" } });
    fireEvent.click(screen.getByRole("button", { name: /Post to Micro-Grid/i }));
    expect(
      screen.getByText(/Enter at least 4 characters for the community initiative title/i)
    ).toBeDefined();

    fireEvent.change(screen.getByLabelText(/Initiative Title/i), {
      target: { value: "Valid EV Pool" }
    });
    fireEvent.click(screen.getByRole("button", { name: /Post to Micro-Grid/i }));
    await waitFor(() => {
      expect(screen.getByText(/Post rejected/i)).toBeDefined();
    });
  });

  it("covers UrbanAirDashboard max 8 family members, multi-member update, and submit error", async () => {
    const hourlyCurve = simulate24HourTwin(BASE_TELEMETRY, BASE_INPUT);
    const familyDosages = computeFamilyBioDosage(hourlyCurve, BASE_INPUT);
    const interventions = buildDeterministicCausalInterventions(BASE_TELEMETRY, BASE_INPUT);

    vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes("/api/community")) {
        return Promise.reject(new Error("Offline"));
      }
      return Promise.resolve(
        new Response(JSON.stringify({ error: "Plan generation failed" }), { status: 500 })
      );
    });

    render(
      <UrbanAirDashboard
        initial={{
          input: BASE_INPUT,
          telemetry: BASE_TELEMETRY,
          hourlyCurve,
          familyDosages,
          interventions
        }}
      />
    );

    const addBtn = screen.getByRole("button", { name: /\+ Add Family Member/i });
    for (let i = 0; i < 8; i += 1) {
      fireEvent.click(addBtn);
    }
    expect(screen.getByText(/8 Members/i)).toBeDefined();

    const nameInputs = screen.getAllByLabelText(/Name \/ Label/i);
    fireEvent.change(nameInputs[1]!, { target: { value: "Updated Member 2" } });

    fireEvent.click(screen.getByRole("button", { name: /Generate Quantified Action Plan/i }));
    await waitFor(() => {
      expect(screen.getByText(/Plan generation failed/i)).toBeDefined();
    });
  });
});

describe("Remaining Edge Branches for 100.00% Statements, Branches, Functions & Lines", () => {
  it("covers default environment query, Geocode HTTP failure, empty Gemini Pro text & empty chart", async () => {
    const { SmogInversionChart } = await import("@/components/SmogInversionChart");
    const { generateTailoredPlan } = await import("@/services/genai/orchestrator");

    const defaultEnvRes = await getEnvironment(new Request("http://localhost/api/environment"));
    expect(defaultEnvRes.status).toBe(200);

    vi.stubEnv("GOOGLE_MAPS_API_KEY", "test-maps-key");
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response("Geocode Error", { status: 500 }));
    const geoFailTel = await getEnvironmentalTelemetry("Mumbai");
    expect(geoFailTel.source).toBe("deterministic_fallback");

    vi.stubEnv("GEMINI_API_KEY", "test-gemini-key");
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({ candidates: [{ content: { parts: [{ text: "   " }] } }] }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );
    const emptyAiPlan = await generateTailoredPlan(BASE_TELEMETRY, {
      ...BASE_INPUT,
      location: "UniqueCityForEmptyResponse"
    });
    expect(emptyAiPlan.aiSource).toBe("deterministic_fallback");

    render(<SmogInversionChart curve={[]} locationLabel="Empty Curve" />);
    expect(screen.getByText(/Empty Curve/i)).toBeDefined();
  });

  it("covers generic API fallbacks and non-Error rejections across UI panels", async () => {
    // 1. VisionAuditorPanel: empty contextNote, 500 without error field, and string rejection
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(JSON.stringify({}), { status: 500 }))
      .mockRejectedValueOnce("network_down");

    render(<VisionAuditorPanel />);
    fireEvent.change(screen.getByLabelText(/Inspection Context Note/i), { target: { value: "   " } });
    fireEvent.click(screen.getByRole("button", { name: /Run Sample Window-Gap Audit/i }));
    await waitFor(() => {
      expect(screen.getByText(/Vision audit request failed\./i)).toBeDefined();
    });

    fireEvent.click(screen.getByRole("button", { name: /Run Sample Window-Gap Audit/i }));
    await waitFor(() => {
      expect(screen.getByText(/Unable to analyze uploaded image\./i)).toBeDefined();
    });
    cleanup();

    // 2. CommunityMicroGrid: 200 without posts, 500 without error field, and string rejection
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(JSON.stringify({}), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({}), { status: 500 }))
      .mockRejectedValueOnce("network_down");

    render(<CommunityMicroGrid />);
    fireEvent.change(screen.getByLabelText(/Initiative Title/i), { target: { value: "Pool One" } });
    fireEvent.click(screen.getByRole("button", { name: /Post to Micro-Grid/i }));
    await waitFor(() => {
      expect(screen.getByText(/Could not publish to micro-grid\./i)).toBeDefined();
    });

    fireEvent.change(screen.getByLabelText(/Initiative Title/i), { target: { value: "Pool Two" } });
    fireEvent.click(screen.getByRole("button", { name: /Post to Micro-Grid/i }));
    await waitFor(() => {
      expect(screen.getByText(/Failed to publish\./i)).toBeDefined();
    });
    cleanup();

    // 3. UrbanAirDashboard: cacheHit true, non-empty lifestyleNotes, 500 without error, string rejection
    const hourlyCurve = simulate24HourTwin(BASE_TELEMETRY, BASE_INPUT);
    const familyDosages = computeFamilyBioDosage(hourlyCurve, BASE_INPUT);
    const interventions = buildDeterministicCausalInterventions(BASE_TELEMETRY, BASE_INPUT);

    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(JSON.stringify({ posts: [] }), { status: 200 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            telemetry: BASE_TELEMETRY,
            hourlyCurve,
            familyDosages,
            interventions,
            meta: {
              aiSource: "gemini_2_5_pro",
              telemetrySource: "live_api",
              cacheHit: true,
              latencyMs: 2.1
            }
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({}), { status: 500 }))
      .mockRejectedValueOnce("network_down");

    render(
      <UrbanAirDashboard
        initial={{
          input: { ...BASE_INPUT, lifestyleNotes: "Morning walk" },
          telemetry: BASE_TELEMETRY,
          hourlyCurve,
          familyDosages,
          interventions
        }}
      />
    );

    const submitBtn = screen.getByRole("button", { name: /Generate Quantified Action Plan/i });
    fireEvent.click(submitBtn);
    await waitFor(() => {
      expect(screen.getByText(/Edge Cache Hit/i)).toBeDefined();
    });

    fireEvent.click(submitBtn);
    await waitFor(() => {
      expect(screen.getByText(/Failed to generate tailored air quality plan\./i)).toBeDefined();
    });

    fireEvent.click(submitBtn);
    await waitFor(() => {
      expect(screen.getByText(/Unable to update digital twin\./i)).toBeDefined();
    });
  });
});

describe("Final 4 Branch Checks for 100.00% Across All Columns", () => {
  it("covers empty leading forwarded IP segment and partial live AQ pollutant fallback", async () => {
    expect(
      extractClientIp(new Request("http://localhost", { headers: { "x-forwarded-for": ", 10.0.0.1" } }))
    ).toBe("local-client");

    vi.stubEnv("GOOGLE_MAPS_API_KEY", "test-maps-key");
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status: "OK",
            results: [{ formatted_address: "Delhi, IN", geometry: { location: { lat: 28.61, lng: 77.21 } } }]
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            pollutants: [{ code: "pm25", concentration: { value: 185.5 } }]
          }),
          { status: 200 }
        )
      );

    const partialLiveTel = await getEnvironmentalTelemetry("New Delhi");
    expect(partialLiveTel.source).toBe("live_api");
    expect(partialLiveTel.pm25UgM3).toBe(185.5);
    expect(partialLiveTel.pm10UgM3).toBe(392);
  });
});
