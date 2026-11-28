import type {
  CausalIntervention,
  EnvironmentalTelemetry,
  HouseholdInput
} from "@/domain/types";

/**
 * Builds a deterministic, physics-anchored prompt for Gemini 2.5 Pro
 * to synthesize household-specific winter smog interventions.
 */
export function buildCausalPlanPrompt(
  telemetry: EnvironmentalTelemetry,
  input: HouseholdInput,
  deterministicBaseline: readonly CausalIntervention[]
): string {
  return [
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
}

/**
 * Builds the multimodal inspection prompt for Gemini 2.5 Flash.
 */
export function buildVisionAuditPrompt(contextNote?: string): string {
  return [
    "Inspect this indoor air quality image (window seal gap, kitchen stove ventilation, or air purifier filter).",
    contextNote ? `User context note: ${contextNote}` : "",
    "Estimate air leak or filter saturation percentage, severity, ACH penalty, and 2-4 zero-cost immediate IAQ hacks."
  ]
    .filter(Boolean)
    .join("\n");
}
