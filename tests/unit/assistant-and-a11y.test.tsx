// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { POST as postAssistantChat } from "@/app/api/assistant-chat/route";
import GlobalError from "@/app/error";
import Loading from "@/app/loading";
import NotFound from "@/app/not-found";
import { SmogAssistantChat } from "@/components/SmogAssistantChat";
import { executeWithGuard } from "@/lib/apiHandler";
import { SlidingWindowRateLimiter } from "@/domain/security/guard";
import type { EnvironmentalTelemetry } from "@/domain/types";
import { createCommunityPost } from "@/services/community/repository";
import { askSmogAssistant } from "@/services/genai/assistantChat";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

const TELEMETRY_SAMPLE: EnvironmentalTelemetry = {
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

describe("Conversational GenAI Smog Assistant, Firestore Repo & CSRF/Size Security Guards", () => {
  it("handles live Gemini 2.5 Flash chat, empty response fallback, and indoor/outdoor deterministic replies", async () => {
    const validReq = {
      question: "How do I reduce indoor PM2.5 tonight?",
      locationLabel: "New Delhi, IN",
      pm25UgM3: 248,
      inversionSeverity: "severe" as const,
      commuteMode: "metro_filtered",
      cookingFuel: "induction_electric",
      filtration: "hepa_h13_single"
    };

    vi.stubEnv("GEMINI_API_KEY", "");
    const indoorFallback = await askSmogAssistant(validReq);
    expect(indoorFallback.source).toBe("deterministic_fallback");
    expect(indoorFallback.quantifiedImpactBadge).toContain("PM2.5");

    vi.stubEnv("GEMINI_API_KEY", "test-gemini-key");
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      answer: "Seal sliding balcony sashes and run HEPA medium speed overnight.",
                      actionableTakeaways: ["Seal bottom sash gap", "Run HEPA continuously"],
                      quantifiedImpactBadge: "-48 ug/m3 indoor PM2.5"
                    })
                  }
                ]
              }
            }
          ]
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    const liveReply = await askSmogAssistant(validReq);
    expect(liveReply.source).toBe("gemini_2_5_flash");
    expect(liveReply.answer).toContain("Seal sliding balcony sashes");

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({ candidates: [{ content: { parts: [{ text: "   " }] } }] }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );
    const emptyFallback = await askSmogAssistant({
      ...validReq,
      question: "Is an outdoor walk safe right now?"
    });
    expect(emptyFallback.source).toBe("deterministic_fallback");
  });

  it("enforces POST /api/assistant-chat validation, CSRF cross-site block, and 413 payload limit", async () => {
    const validApiReq = new Request("http://localhost/api/assistant-chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        question: "Best school commute window?",
        locationLabel: "New Delhi, IN",
        pm25UgM3: 248,
        inversionSeverity: "severe",
        commuteMode: "metro_filtered",
        cookingFuel: "induction_electric",
        filtration: "none"
      })
    });
    const okRes = await postAssistantChat(validApiReq);
    expect(okRes.status).toBe(200);

    const csrfReq = new Request("http://localhost/api/assistant-chat", {
      method: "POST",
      headers: { "sec-fetch-site": "cross-site" },
      body: "{}"
    });
    const limiter = new SlidingWindowRateLimiter(10, 60_000);
    const csrfRes = await executeWithGuard(csrfReq, limiter, async () => okRes);
    expect(csrfRes.status).toBe(403);

    const hugeReq = new Request("http://localhost/api/assistant-chat", {
      method: "POST",
      headers: { "content-length": "9999999" },
      body: "{}"
    });
    const hugeRes = await executeWithGuard(hugeReq, limiter, async () => okRes);
    expect(hugeRes.status).toBe(413);
  });

  it("replicates community posts to Cloud Firestore when configured and caps local history at 50", async () => {
    vi.stubEnv("FIRESTORE_PROJECT_ID", "aero-twin-air-assistant");
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(JSON.stringify({ name: "doc-1" }), { status: 200 }));

    for (let i = 0; i < 50; i += 1) {
      await createCommunityPost({
        neighborhood: `Sector ${i}`,
        category: "carpool_pool",
        title: `Morning EV Pool ${i}`,
        schedule: "08:00 - 09:00",
        estimatedCo2SavedKg: 10
      });
    }

    expect(fetchSpy).toHaveBeenCalled();
    const latest = await createCommunityPost({
      neighborhood: "Sector Final",
      category: "clean_air_shelter",
      title: "Community HEPA Library",
      schedule: "09:00 - 12:00",
      estimatedCo2SavedKg: 15
    });
    expect(latest.posts.length).toBe(50);
  });
});

describe("SmogAssistantChat UI & App Router Accessibility Boundaries", () => {
  it("supports quick-prompt clicks, custom questions, validation, and error recovery", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            reply: {
              answer: "Walk between 13:30 and 16:00 when the boundary layer lifts.",
              actionableTakeaways: ["Use park corridor", "Avoid 8 AM peak"],
              quantifiedImpactBadge: "-42% PM2.5 dose",
              source: "gemini_2_5_flash"
            }
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({}), { status: 500 }))
      .mockRejectedValueOnce("offline");

    render(
      <SmogAssistantChat
        telemetry={TELEMETRY_SAMPLE}
        commuteMode="metro_filtered"
        cookingFuel="induction_electric"
        filtration="hepa_h13_single"
      />
    );

    // Short question validation
    fireEvent.click(screen.getByRole("button", { name: /Ask Assistant/i }));
    expect(screen.getByText(/Enter at least 3 characters/i)).toBeDefined();

    // Quick prompt click
    fireEvent.click(
      screen.getByRole("button", { name: /When is the safest time today for an outdoor walk/i })
    );
    await waitFor(() => {
      expect(screen.getByText(/Walk between 13:30 and 16:00/i)).toBeDefined();
    });

    // Custom question 500 error without error field
    const input = screen.getByLabelText(/Ask a custom air quality or daily routine question/i);
    fireEvent.change(input, { target: { value: "Is gas stove exhaust needed?" } });
    fireEvent.click(screen.getByRole("button", { name: /Ask Assistant/i }));
    await waitFor(() => {
      expect(screen.getByText(/Assistant could not generate a response\./i)).toBeDefined();
    });

    // Non-Error network rejection
    fireEvent.change(input, { target: { value: "Check balcony gap" } });
    fireEvent.click(screen.getByRole("button", { name: /Ask Assistant/i }));
    await waitFor(() => {
      expect(screen.getByText(/Unable to reach assistant\./i)).toBeDefined();
    });
  });

  it("renders WCAG-compliant Loading, Error boundary, and 404 NotFound pages", () => {
    render(<Loading />);
    expect(screen.getByRole("status").textContent).toContain("Initializing Aero-Twin");
    cleanup();

    const resetSpy = vi.fn();
    render(<GlobalError error={new Error("Boundary test failure")} reset={resetSpy} />);
    expect(screen.getByRole("alert").textContent).toContain("Boundary test failure");
    fireEvent.click(screen.getByRole("button", { name: /Reload Digital Twin/i }));
    expect(resetSpy).toHaveBeenCalledTimes(1);
    cleanup();

    render(<NotFound />);
    expect(screen.getByRole("heading", { level: 1, name: /Micro-Climate Zone Not Found/i })).toBeDefined();
  });
});

describe("Family Action Plan Clipboard Export (100% Branch Coverage)", () => {
  it("copies all or adopted interventions with and without navigator.clipboard", async () => {
    const { CausalActionPlanSection } = await import("@/components/CausalActionPlanSection");
    const sampleItems = [
      {
        id: "i-1",
        category: "low_emission_routine" as const,
        title: "Afternoon Dispersion Walk",
        actionSteps: ["Walk at 2 PM", "Use park path"],
        deltaPm25UgM3: 18,
        deltaPm25Percent: 25,
        deltaCo2eGramsDay: 400,
        deltaNoxGramsDay: 1.2,
        cigarettesSavedPerDay: 0.82,
        mechanisticExplanation: "Boundary layer lifts in afternoon.",
        optimalTimeWindow: "13:30 - 16:00"
      }
    ];

    Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
    const { rerender } = render(
      <CausalActionPlanSection
        interventions={sampleItems}
        activeCategory="all"
        onCategoryChange={vi.fn()}
        adoptedIds={new Set()}
        onToggleAdopt={vi.fn()}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: /Copy Family Action Plan/i }));
    expect(screen.getByText(/Copied Action Plan ✓/i)).toBeDefined();

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true
    });
    rerender(
      <CausalActionPlanSection
        interventions={sampleItems}
        activeCategory="all"
        onCategoryChange={vi.fn()}
        adoptedIds={new Set(["i-1"])}
        onToggleAdopt={vi.fn()}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: /Copied Action Plan ✓/i }));
    expect(writeText).toHaveBeenCalledTimes(1);
  });
});
