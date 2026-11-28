// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextResponse } from "next/server";
import { afterEach, describe, expect, it } from "vitest";
import { SpatialMicroClimateMap } from "@/components/SpatialMicroClimateMap";
import { UrbanAirDashboard } from "@/components/UrbanAirDashboard";
import {
  buildDeterministicCausalInterventions,
  computeFamilyBioDosage,
  simulate24HourTwin
} from "@/domain/physics/aeroTwin";
import {
  hasValidImageMagicBytes,
  SlidingWindowRateLimiter,
  VisionAuditRequestSchema
} from "@/domain/security/guard";
import type { EnvironmentalTelemetry, HouseholdInput } from "@/domain/types";
import { executeWithGuard, extractClientIp } from "@/lib/apiHandler";

afterEach(() => {
  cleanup();
});

const SAMPLE_TELEMETRY: EnvironmentalTelemetry = {
  locationLabel: "Pitampura, New Delhi",
  latitude: 28.7033,
  longitude: 77.1323,
  pm25UgM3: 280,
  pm10UgM3: 410,
  no2Ppb: 72,
  o3Ppb: 31,
  temperatureC: 10.2,
  windSpeedKmh: 3.8,
  boundaryLayerMeters: 195,
  inversionSeverity: "severe",
  source: "deterministic_fallback",
  timestampIso: "2026-11-28T06:00:00.000Z"
};

const SAMPLE_INPUT: HouseholdInput = {
  location: "Pitampura, New Delhi",
  roomVolumeM3: 72,
  windowSealingGrade: "leaky",
  cookingFuel: "lpg_gas_unvented",
  filtration: "none",
  commuteMode: "walk_cycle_peak_road",
  family: [
    { id: "f-1", name: "Dadi", group: "asthmatic_elderly", outdoorHours: 1, indoorHours: 23 }
  ]
};

describe("Binary Magic-Byte Image Guard, Rate Limiter & API Wrapper", () => {
  it("validates genuine PNG, JPEG, and WebP magic bytes and rejects spoofed payloads", () => {
    const validPng = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52, 0x00, 0x00
    ]).toString("base64");

    const validJpeg = Buffer.from([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46,
      0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01
    ]).toString("base64");

    const validWebp = Buffer.concat([
      Buffer.from("RIFF", "ascii"),
      Buffer.from([0x24, 0x00, 0x00, 0x00]),
      Buffer.from("WEBP", "ascii"),
      Buffer.from("VP8 ", "ascii")
    ]).toString("base64");

    const spoofedTextAsPng = Buffer.from("This is not a PNG file at all!").toString("base64");

    expect(hasValidImageMagicBytes(validPng, "image/png")).toBe(true);
    expect(hasValidImageMagicBytes(validJpeg, "image/jpeg")).toBe(true);
    expect(hasValidImageMagicBytes(validWebp, "image/webp")).toBe(true);
    expect(hasValidImageMagicBytes(spoofedTextAsPng, "image/png")).toBe(false);
    expect(hasValidImageMagicBytes("short", "image/png")).toBe(false);

    expect(() =>
      VisionAuditRequestSchema.parse({
        imageBase64: spoofedTextAsPng,
        mimeType: "image/png"
      })
    ).toThrow(/signature/i);
  });

  it("evicts oldest client keys at capacity and handles API wrapper error branches", async () => {
    const limiter = new SlidingWindowRateLimiter(1, 60_000, 2);
    expect(limiter.check("ip-1", 1000).allowed).toBe(true);
    expect(limiter.check("ip-2", 1001).allowed).toBe(true);
    expect(limiter.check("ip-3", 1002).allowed).toBe(true);
    expect(limiter.check("ip-1", 1003).allowed).toBe(true);

    const reqWithIp = new Request("https://example.com/api/test", {
      headers: { "x-forwarded-for": "203.0.113.42, 10.0.0.1" }
    });
    expect(extractClientIp(reqWithIp)).toBe("203.0.113.42");
    expect(extractClientIp(new Request("https://example.com/api/test"))).toBe("local-client");

    const tightLimiter = new SlidingWindowRateLimiter(1, 60_000);
    const okRes = await executeWithGuard(reqWithIp, tightLimiter, async () =>
      NextResponse.json({ ok: true })
    );
    expect(okRes.status).toBe(200);

    const limitedRes = await executeWithGuard(reqWithIp, tightLimiter, async () =>
      NextResponse.json({ ok: true })
    );
    expect(limitedRes.status).toBe(429);

    const openLimiter = new SlidingWindowRateLimiter(10, 60_000);
    const syntaxRes = await executeWithGuard(reqWithIp, openLimiter, async () => {
      throw new SyntaxError("Unexpected token");
    });
    expect(syntaxRes.status).toBe(400);

    const serverErrRes = await executeWithGuard(reqWithIp, openLimiter, async () => {
      throw new Error("Upstream failure");
    });
    expect(serverErrRes.status).toBe(500);
  });
});

describe("Interactive Choice-Impact Simulator & Spatial Micro-Climate Map", () => {
  it("toggles intervention adoption on and off and updates live family bio-dosage", () => {
    const hourlyCurve = simulate24HourTwin(SAMPLE_TELEMETRY, SAMPLE_INPUT);
    const familyDosages = computeFamilyBioDosage(hourlyCurve, SAMPLE_INPUT);
    const interventions = buildDeterministicCausalInterventions(SAMPLE_TELEMETRY, SAMPLE_INPUT);

    render(
      <UrbanAirDashboard
        initial={{
          input: SAMPLE_INPUT,
          telemetry: SAMPLE_TELEMETRY,
          hourlyCurve,
          familyDosages,
          interventions
        }}
      />
    );

    expect(
      screen.getByRole("heading", { level: 2, name: /Hyperlocal Spatial Micro-Climate/i })
    ).toBeDefined();

    const adoptButtons = screen.getAllByRole("button", { name: /Simulate Adopting This Choice/i });
    expect(adoptButtons.length).toBeGreaterThanOrEqual(3);

    fireEvent.click(adoptButtons[0]!);
    expect(screen.getByText(/Choice Adopted in Simulation ✓/i)).toBeDefined();
    expect(screen.getByText(/Simulating 1 Adopted Choice\(s\)/i)).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: /Choice Adopted in Simulation ✓/i }));
    expect(screen.queryByText(/Simulating 1 Adopted Choice\(s\)/i)).toBeNull();
  });

  it("renders green-corridor and filtered-metro spatial exposure estimates", () => {
    const { rerender } = render(
      <SpatialMicroClimateMap telemetry={SAMPLE_TELEMETRY} commuteMode="walk_cycle_green_corridor" />
    );
    expect(screen.getByText(/Active Commute Exposure: ~218 μg\/m³/i)).toBeDefined();

    rerender(<SpatialMicroClimateMap telemetry={SAMPLE_TELEMETRY} commuteMode="metro_filtered" />);
    expect(screen.getByText(/Active Commute Exposure: ~174 μg\/m³/i)).toBeDefined();
  });
});

describe("HouseholdTwinForm Interactive Controls & Prompt Builder Coverage", () => {
  it("updates all household envelope, lifestyle, and family member inputs cleanly", async () => {
    const { buildVisionAuditPrompt } = await import("@/services/genai/prompts");
    expect(buildVisionAuditPrompt("Window sash draft")).toContain("Window sash draft");
    expect(buildVisionAuditPrompt()).not.toContain("User context note:");

    const hourlyCurve = simulate24HourTwin(SAMPLE_TELEMETRY, SAMPLE_INPUT);
    const familyDosages = computeFamilyBioDosage(hourlyCurve, SAMPLE_INPUT);
    const interventions = buildDeterministicCausalInterventions(SAMPLE_TELEMETRY, SAMPLE_INPUT);

    render(
      <UrbanAirDashboard
        initial={{
          input: SAMPLE_INPUT,
          telemetry: SAMPLE_TELEMETRY,
          hourlyCurve,
          familyDosages,
          interventions
        }}
      />
    );

    fireEvent.change(screen.getByLabelText(/Living Zone Volume/i), { target: { value: "95" } });
    fireEvent.change(screen.getByLabelText(/Window Envelope Sealing/i), {
      target: { value: "weatherstripped" }
    });
    fireEvent.change(screen.getByLabelText(/Primary Cooking Fuel/i), {
      target: { value: "induction_electric" }
    });
    fireEvent.change(screen.getByLabelText(/Indoor Air Filtration Setup/i), {
      target: { value: "hepa_h13_single" }
    });
    fireEvent.change(screen.getByLabelText(/Daily Commute & Transit Routine/i), {
      target: { value: "metro_filtered" }
    });
    fireEvent.change(screen.getByLabelText(/Household Routine & Lifestyle Context/i), {
      target: { value: "Evening walk shifted to 2 PM" }
    });

    fireEvent.change(screen.getByLabelText(/Name \/ Label/i), { target: { value: "Dadi Ji" } });
    fireEvent.change(screen.getByLabelText(/Physiology Profile/i), {
      target: { value: "general_adult" }
    });
    fireEvent.change(screen.getByLabelText(/Outdoor Hours \/ Day/i), {
      target: { value: "2.5" }
    });

    expect((screen.getByLabelText(/Living Zone Volume/i) as HTMLInputElement).value).toBe("95");
    expect((screen.getByLabelText(/Name \/ Label/i) as HTMLInputElement).value).toBe("Dadi Ji");
  });
});
