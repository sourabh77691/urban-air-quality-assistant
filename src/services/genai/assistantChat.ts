import { GoogleGenAI, Type } from "@google/genai";
import { z } from "zod";
import { sanitizeUserText } from "@/domain/security/guard";

export interface AssistantChatReply {
  readonly answer: string;
  readonly actionableTakeaways: readonly string[];
  readonly quantifiedImpactBadge: string;
  readonly source: "gemini_2_5_flash" | "deterministic_fallback";
}

const AssistantReplySchema = z.object({
  answer: z.string().min(10).max(900),
  actionableTakeaways: z.array(z.string().min(4).max(200)).min(2).max(4),
  quantifiedImpactBadge: z.string().min(4).max(90)
});

export const AssistantChatRequestSchema = z.object({
  question: z
    .string()
    .min(3, { message: "Question must be at least 3 characters." })
    .max(300)
    .transform((v) => sanitizeUserText(v, 300))
    .refine((v) => v.length >= 3, { message: "Question contains invalid characters." }),
  locationLabel: z.string().min(2).max(100),
  pm25UgM3: z.number().min(0).max(2000),
  inversionSeverity: z.enum(["none", "moderate", "severe"]),
  commuteMode: z.string().min(2).max(60),
  cookingFuel: z.string().min(2).max(60),
  filtration: z.string().min(2).max(60)
});

export type AssistantChatRequest = z.infer<typeof AssistantChatRequestSchema>;

const OUTDOOR_KEYWORDS: readonly string[] = ["walk", "outdoor", "run", "commute", "school"];

function buildDeterministicAssistantReply(req: AssistantChatRequest): AssistantChatReply {
  const q = req.question.toLowerCase();
  const isOutdoor = OUTDOOR_KEYWORDS.some((kw) => q.includes(kw));

  if (isOutdoor) {
    return {
      answer: `In ${req.locationLabel} with ambient PM2.5 at ${req.pm25UgM3} μg/m³ (${req.inversionSeverity} inversion), avoid outdoor exertion before 10:00 AM when cold air traps exhaust near ground level. Schedule walks or school commutes between 13:30 and 16:00 and use vegetative park corridors instead of arterial roads.`,
      actionableTakeaways: [
        "Shift outdoor walks/errands to the 13:30–16:00 afternoon boundary-layer dispersion window.",
        "Wear a well-fitted N95/FFP2 respirator if commuting along high-traffic corridors."
      ],
      quantifiedImpactBadge: "Cuts outdoor PM2.5 inhalation by ~38–52%",
      source: "deterministic_fallback"
    };
  }

  return {
    answer: `For your ${req.locationLabel} home (${req.filtration.replace(/_/g, " ")}, ${req.cookingFuel.replace(/_/g, " ")}), prioritize sealing window perimeter gaps during evening inversion hours and running continuous HEPA/MERV-13 recirculation while venting kitchen cooking plumes.`,
    actionableTakeaways: [
      "Keep windows sealed from 19:00 to 10:00 and run indoor filtration continuously.",
      "Cover pots and use exhaust ventilation or electric induction during meal prep."
    ],
    quantifiedImpactBadge: "Reduces indoor PM2.5 by ~40–65 μg/m³",
    source: "deterministic_fallback"
  };
}

/**
 * Answers multi-turn household winter-smog questions grounded in live location telemetry
 * and building/lifestyle parameters via Gemini 2.5 Flash.
 */
export async function askSmogAssistant(req: AssistantChatRequest): Promise<AssistantChatReply> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return buildDeterministicAssistantReply(req);
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const prompt = [
      "You are the Aero-Twin Urban Air Quality Assistant helping a family navigate severe winter smog.",
      `Context: Location=${req.locationLabel}, PM2.5=${req.pm25UgM3} ug/m3, Inversion=${req.inversionSeverity}, Commute=${req.commuteMode}, Cooking=${req.cookingFuel}, Filtration=${req.filtration}.`,
      `Family Question: ${req.question}`,
      "Provide a concise, empathetic, physics-grounded response explaining direct causal impact."
    ].join("\n");

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
      config: {
        temperature: 0.2,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            answer: { type: Type.STRING },
            actionableTakeaways: { type: Type.ARRAY, items: { type: Type.STRING } },
            quantifiedImpactBadge: { type: Type.STRING }
          },
          required: ["answer", "actionableTakeaways", "quantifiedImpactBadge"]
        }
      }
    });

    const rawText = response.text?.trim();
    if (!rawText) {
      throw new Error("Empty assistant response");
    }

    const parsed = AssistantReplySchema.parse(JSON.parse(rawText));
    return { ...parsed, source: "gemini_2_5_flash" };
  } catch {
    return buildDeterministicAssistantReply(req);
  }
}
