import { GoogleGenAI, Type } from "@google/genai";
import { z } from "zod";
import { buildDeterministicCausalInterventions } from "@/domain/physics/aeroTwin";
import type {
  CausalIntervention,
  EnvironmentalTelemetry,
  HouseholdInput,
  VisionAuditResult
} from "@/domain/types";

interface CacheEntry<T> {
  readonly value: T;
  readonly expiresAtMs: number;
}

export class TtlLruCache<T> {
  private readonly store = new Map<string, CacheEntry<T>>();

  constructor(
    private readonly maxEntries: number,
    private readonly ttlMs: number
  ) {}

  public get(key: string, nowMs = Date.now()): T | undefined {
    const entry = this.store.get(key);
    if (!entry) {
      return undefined;
    }
    if (entry.expiresAtMs <= nowMs) {
      this.store.delete(key);
      return undefined;
    }
    this.store.delete(key);
    this.store.set(key, entry);
    return entry.value;
  }

  public set(key: string, value: T, nowMs = Date.now()): void {
    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }
    this.store.set(key, { value, expiresAtMs: nowMs + this.ttlMs });
  }
}

const planCache = new TtlLruCache<readonly CausalIntervention[]>(128, 10 * 60 * 1000);
const visionCache = new TtlLruCache<VisionAuditResult>(64, 10 * 60 * 1000);

const CausalInterventionSchema = z.object({
  id: z.string().min(1).max(60),
  category: z.enum(["low_emission_routine", "indoor_air_hack", "sustainable_alternative"]),
  title: z.string().min(4).max(120),
  actionSteps: z.array(z.string().min(4).max(240)).min(2).max(5),
  deltaPm25UgM3: z.number().min(0.1).max(500),
  deltaPm25Percent: z.number().min(1).max(95),
  deltaCo2eGramsDay: z.number().min(0).max(20000),
  deltaNoxGramsDay: z.number().min(0).max(200),
  cigarettesSavedPerDay: z.number().min(0.05).max(25),
  mechanisticExplanation: z.string().min(10).max(450),
  optimalTimeWindow: z.string().min(3).max(80)
});

const PlanArraySchema = z.array(CausalInterventionSchema).min(3).max(6);

const VisionAuditOutputSchema = z.object({
  detectedSubject: z.enum(["window_seal", "kitchen_stove", "air_purifier_filter", "indoor_room"]),
  leakOrSaturationPercent: z.number().min(0).max(100),
  severity: z.enum(["low", "moderate", "critical"]),
  estimatedAchPenalty: z.number().min(0).max(3),
  zeroCostHacks: z.array(z.string().min(4).max(220)).min(2).max(5),
  estimatedPm25ReductionPercent: z.number().min(5).max(85)
});

function buildPlanCacheKey(telemetry: EnvironmentalTelemetry, input: HouseholdInput): string {
  const familySig = input.family
    .map((m) => `${m.group}:${m.outdoorHours}:${m.indoorHours}`)
    .join("|");
  return [
    telemetry.locationLabel.toLowerCase(),
    Math.round(telemetry.pm25UgM3),
    input.roomVolumeM3,
    input.windowSealingGrade,
    input.cookingFuel,
    input.filtration,
    input.commuteMode,
    familySig,
    input.lifestyleNotes ?? ""
  ].join("::");
}

export async function generateTailoredPlan(
  telemetry: EnvironmentalTelemetry,
  input: HouseholdInput
): Promise<{
  readonly interventions: readonly CausalIntervention[];
  readonly aiSource: "gemini_2_5_pro" | "deterministic_fallback";
  readonly cacheHit: boolean;
}> {
  const cacheKey = buildPlanCacheKey(telemetry, input);
  const cached = planCache.get(cacheKey);
  if (cached) {
    return { interventions: cached, aiSource: "gemini_2_5_pro", cacheHit: true };
  }

  const deterministicBaseline = buildDeterministicCausalInterventions(telemetry, input);
  const apiKey = process.env.GEMINI_API_KEY?.trim();

  if (!apiKey) {
    planCache.set(cacheKey, deterministicBaseline);
    return { interventions: deterministicBaseline, aiSource: "deterministic_fallback", cacheHit: false };
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const prompt = [
      "You are an atmospheric physicist and indoor air quality specialist.",
      "Generate 3 hyper-localized, mathematically grounded winter smog interventions for this household.",
      `Location: ${telemetry.locationLabel} | Outdoor PM2.5: ${telemetry.pm25UgM3} ug/m3 | NO2: ${telemetry.no2Ppb} ppb | Boundary Layer: ${telemetry.boundaryLayerMeters}m (${telemetry.inversionSeverity} inversion).`,
      `Home Envelope: ${input.roomVolumeM3} m3, window sealing=${input.windowSealingGrade}, cooking=${input.cookingFuel}, filtration=${input.filtration}, commute=${input.commuteMode}.`,
      `Family Profiles: ${JSON.stringify(input.family)}.`,
      input.lifestyleNotes ? `Lifestyle Context: ${input.lifestyleNotes}.` : "",
      `Physics Baseline Reference (keep numerical deltas calibrated near these physical bounds): ${JSON.stringify(deterministicBaseline)}.`,
      "Return exactly 3 items covering: low_emission_routine, indoor_air_hack, and sustainable_alternative."
    ]
      .filter(Boolean)
      .join("\n");

    const response = await ai.models.generateContent({
      model: "gemini-2.5-pro",
      contents: prompt,
      config: {
        temperature: 0.2,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING },
              category: {
                type: Type.STRING,
                enum: ["low_emission_routine", "indoor_air_hack", "sustainable_alternative"]
              },
              title: { type: Type.STRING },
              actionSteps: { type: Type.ARRAY, items: { type: Type.STRING } },
              deltaPm25UgM3: { type: Type.NUMBER },
              deltaPm25Percent: { type: Type.NUMBER },
              deltaCo2eGramsDay: { type: Type.NUMBER },
              deltaNoxGramsDay: { type: Type.NUMBER },
              cigarettesSavedPerDay: { type: Type.NUMBER },
              mechanisticExplanation: { type: Type.STRING },
              optimalTimeWindow: { type: Type.STRING }
            },
            required: [
              "id",
              "category",
              "title",
              "actionSteps",
              "deltaPm25UgM3",
              "deltaPm25Percent",
              "deltaCo2eGramsDay",
              "deltaNoxGramsDay",
              "cigarettesSavedPerDay",
              "mechanisticExplanation",
              "optimalTimeWindow"
            ]
          }
        }
      }
    });

    const rawText = response.text?.trim();
    if (!rawText) {
      throw new Error("Empty response from Gemini 2.5 Pro");
    }

    const parsed = PlanArraySchema.parse(JSON.parse(rawText));
    planCache.set(cacheKey, parsed);
    return { interventions: parsed, aiSource: "gemini_2_5_pro", cacheHit: false };
  } catch {
    planCache.set(cacheKey, deterministicBaseline);
    return { interventions: deterministicBaseline, aiSource: "deterministic_fallback", cacheHit: false };
  }
}

function buildFallbackVisionAudit(contextNote?: string): VisionAuditResult {
  const note = (contextNote ?? "").toLowerCase();
  const isFilter = note.includes("filter") || note.includes("purifier") || note.includes("hepa");
  const isStove = note.includes("stove") || note.includes("kitchen") || note.includes("gas");

  if (isFilter) {
    return {
      detectedSubject: "air_purifier_filter",
      leakOrSaturationPercent: 74,
      severity: "moderate",
      estimatedAchPenalty: 0.45,
      zeroCostHacks: [
        "Vacuum the outer mesh pre-filter gently outdoors to restore 22% airflow CADR immediately.",
        "Move the purifier at least 40 cm away from curtains and corners to eliminate intake recirculation."
      ],
      estimatedPm25ReductionPercent: 34,
      source: "deterministic_fallback"
    };
  }

  if (isStove) {
    return {
      detectedSubject: "kitchen_stove",
      leakOrSaturationPercent: 68,
      severity: "critical",
      estimatedAchPenalty: 0.65,
      zeroCostHacks: [
        "Use back burners directly beneath the exhaust capture zone and cover pots with tight lids.",
        "Crack a single kitchen-adjacent window 3 cm while running the exhaust fan to create directional negative pressure."
      ],
      estimatedPm25ReductionPercent: 46,
      source: "deterministic_fallback"
    };
  }

  return {
    detectedSubject: "window_seal",
    leakOrSaturationPercent: 62,
    severity: "moderate",
    estimatedAchPenalty: 0.58,
    zeroCostHacks: [
      "Place a tightly rolled damp towel along the bottom window sill gap during peak evening inversion hours.",
      "Apply removable painter's tape or EPDM foam strip along vertical sash seams before nightfall."
    ],
    estimatedPm25ReductionPercent: 39,
    source: "deterministic_fallback"
  };
}

export async function runMultimodalVisionAudit(params: {
  readonly imageBase64: string;
  readonly mimeType: "image/jpeg" | "image/png" | "image/webp";
  readonly contextNote?: string | undefined;
}): Promise<{ readonly result: VisionAuditResult; readonly cacheHit: boolean }> {
  const cacheKey = `${params.mimeType}:${params.imageBase64.slice(0, 96)}:${params.contextNote ?? ""}`;
  const cached = visionCache.get(cacheKey);
  if (cached) {
    return { result: cached, cacheHit: true };
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    const fallback = buildFallbackVisionAudit(params.contextNote);
    visionCache.set(cacheKey, fallback);
    return { result: fallback, cacheHit: false };
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const prompt = [
      "Inspect this indoor air quality image (window seal gap, kitchen stove ventilation, or air purifier filter).",
      params.contextNote ? `User context note: ${params.contextNote}` : "",
      "Estimate air leak or filter saturation percentage, severity, ACH penalty, and 2-4 zero-cost immediate IAQ hacks."
    ]
      .filter(Boolean)
      .join("\n");

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: [
        {
          inlineData: {
            data: params.imageBase64,
            mimeType: params.mimeType
          }
        },
        prompt
      ],
      config: {
        temperature: 0.1,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            detectedSubject: {
              type: Type.STRING,
              enum: ["window_seal", "kitchen_stove", "air_purifier_filter", "indoor_room"]
            },
            leakOrSaturationPercent: { type: Type.NUMBER },
            severity: { type: Type.STRING, enum: ["low", "moderate", "critical"] },
            estimatedAchPenalty: { type: Type.NUMBER },
            zeroCostHacks: { type: Type.ARRAY, items: { type: Type.STRING } },
            estimatedPm25ReductionPercent: { type: Type.NUMBER }
          },
          required: [
            "detectedSubject",
            "leakOrSaturationPercent",
            "severity",
            "estimatedAchPenalty",
            "zeroCostHacks",
            "estimatedPm25ReductionPercent"
          ]
        }
      }
    });

    const rawText = response.text?.trim();
    if (!rawText) {
      throw new Error("Empty vision response");
    }

    const validated = VisionAuditOutputSchema.parse(JSON.parse(rawText));
    const result: VisionAuditResult = { ...validated, source: "gemini_vision" };
    visionCache.set(cacheKey, result);
    return { result, cacheHit: false };
  } catch {
    const fallback = buildFallbackVisionAudit(params.contextNote);
    visionCache.set(cacheKey, fallback);
    return { result: fallback, cacheHit: false };
  }
}
