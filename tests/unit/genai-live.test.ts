import { afterEach, describe, expect, it, vi } from "vitest";
import { validateHouseholdInput, VisionAuditRequestSchema } from "@/domain/security/guard";
import { getEnvironmentalTelemetry } from "@/services/environment/telemetry";
import { generateTailoredPlan, runMultimodalVisionAudit } from "@/services/genai/orchestrator";

const generateContentMock = vi.fn();

vi.mock("@google/genai", () => {
  class GoogleGenAI {
    public readonly models = {
      generateContent: generateContentMock
    };
  }
  return {
    GoogleGenAI,
    Type: {
      ARRAY: "ARRAY",
      OBJECT: "OBJECT",
      STRING: "STRING",
      NUMBER: "NUMBER"
    }
  };
});

afterEach(() => {
  vi.unstubAllEnvs();
  generateContentMock.mockReset();
});

describe("Gemini 2.5 Pro & Flash Live Orchestration Paths", () => {
  it("parses structured JSON interventions from Gemini 2.5 Pro and falls back on error", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-key");
    const telemetry = await getEnvironmentalTelemetry("Beijing");
    const input = validateHouseholdInput({
      location: "Beijing",
      roomVolumeM3: 75,
      windowSealingGrade: "standard",
      cookingFuel: "induction_electric",
      filtration: "hepa_h13_single",
      commuteMode: "metro_filtered",
      lifestyleNotes: "Evening commute along ring road",
      family: [
        { id: "m1", name: "Lin", group: "general_adult", outdoorHours: 2, indoorHours: 22 }
      ]
    });

    generateContentMock.mockResolvedValueOnce({
      text: JSON.stringify([
        {
          id: "ai-routine-1",
          category: "low_emission_routine",
          title: "Afternoon Boundary-Layer Errand Shift",
          actionSteps: ["Shift outdoor errands to 14:00", "Use filtered subway lines"],
          deltaPm25UgM3: 18.5,
          deltaPm25Percent: 24,
          deltaCo2eGramsDay: 420,
          deltaNoxGramsDay: 1.2,
          cigarettesSavedPerDay: 0.84,
          mechanisticExplanation: "Afternoon solar heating deepens the mixing layer and disperses surface smog.",
          optimalTimeWindow: "13:30 - 16:00"
        },
        {
          id: "ai-iaq-2",
          category: "indoor_air_hack",
          title: "Continuous H13 Recirculation & Damp Mopping",
          actionSteps: ["Run HEPA on medium continuously", "Wet mop floors before bed"],
          deltaPm25UgM3: 26.2,
          deltaPm25Percent: 34,
          deltaCo2eGramsDay: 110,
          deltaNoxGramsDay: 0.1,
          cigarettesSavedPerDay: 1.19,
          mechanisticExplanation: "High CADR recirculation removes infiltrating fine particles exponentially.",
          optimalTimeWindow: "19:00 - 09:00"
        },
        {
          id: "ai-alt-3",
          category: "sustainable_alternative",
          title: "Consolidated Community Grocery Delivery",
          actionSteps: ["Pool weekly orders with neighbors", "Avoid peak diesel van windows"],
          deltaPm25UgM3: 6.4,
          deltaPm25Percent: 9,
          deltaCo2eGramsDay: 950,
          deltaNoxGramsDay: 2.4,
          cigarettesSavedPerDay: 0.29,
          mechanisticExplanation: "Reduces hyperlocal diesel particulate emissions in residential lanes.",
          optimalTimeWindow: "Weekly"
        }
      ])
    });

    const livePlan = await generateTailoredPlan(telemetry, input);
    expect(livePlan.aiSource).toBe("gemini_2_5_pro");
    expect(livePlan.interventions).toHaveLength(3);

    // Verify graceful fallback when Gemini throws
    const fallbackInput = validateHouseholdInput({
      ...input,
      location: "Lahore",
      roomVolumeM3: 82
    });
    const lahoreTelemetry = await getEnvironmentalTelemetry("Lahore");
    generateContentMock.mockRejectedValueOnce(new Error("Service unavailable"));

    const fallbackPlan = await generateTailoredPlan(lahoreTelemetry, fallbackInput);
    expect(fallbackPlan.aiSource).toBe("deterministic_fallback");
    expect(fallbackPlan.interventions).toHaveLength(3);
  });

  it("analyzes room/filter images via Gemini 2.5 Flash Vision and falls back on empty output", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-key");
    const reqPayload = VisionAuditRequestSchema.parse({
      imageBase64: "UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAwA0JaQAA3AA/vuUAAA=",
      mimeType: "image/webp",
      contextNote: "Bedroom window frame gap"
    });

    generateContentMock.mockResolvedValueOnce({
      text: JSON.stringify({
        detectedSubject: "window_seal",
        leakOrSaturationPercent: 64,
        severity: "moderate",
        estimatedAchPenalty: 0.52,
        zeroCostHacks: [
          "Seal bottom sill with a rolled damp towel during evening inversion",
          "Apply removable painter tape over sash seams"
        ],
        estimatedPm25ReductionPercent: 38
      })
    });

    const liveVision = await runMultimodalVisionAudit(reqPayload);
    expect(liveVision.result.source).toBe("gemini_vision");
    expect(liveVision.result.leakOrSaturationPercent).toBe(64);

    // Empty text triggers deterministic fallback
    const emptyPayload = VisionAuditRequestSchema.parse({
      imageBase64: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
      mimeType: "image/png",
      contextNote: "Kitchen gas burner"
    });
    generateContentMock.mockResolvedValueOnce({ text: "" });

    const fallbackVision = await runMultimodalVisionAudit(emptyPayload);
    expect(fallbackVision.result.source).toBe("deterministic_fallback");
    expect(fallbackVision.result.detectedSubject).toBe("kitchen_stove");
  });
});
