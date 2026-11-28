import { Type, type Schema } from "@google/genai";
import { z } from "zod";

export const CausalInterventionSchema = z.object({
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

export const PlanArraySchema = z.array(CausalInterventionSchema).min(3).max(6);

export const VisionAuditOutputSchema = z.object({
  detectedSubject: z.enum(["window_seal", "kitchen_stove", "air_purifier_filter", "indoor_room"]),
  leakOrSaturationPercent: z.number().min(0).max(100),
  severity: z.enum(["low", "moderate", "critical"]),
  estimatedAchPenalty: z.number().min(0).max(3),
  zeroCostHacks: z.array(z.string().min(4).max(220)).min(2).max(5),
  estimatedPm25ReductionPercent: z.number().min(5).max(85)
});

export const PLAN_RESPONSE_SCHEMA: Schema = {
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
};

export const VISION_RESPONSE_SCHEMA: Schema = {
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
};
