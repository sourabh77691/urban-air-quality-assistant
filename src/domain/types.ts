export type VulnerabilityGroup =
  | "infant_toddler"
  | "pregnant"
  | "asthmatic_elderly"
  | "outdoor_commuter"
  | "general_adult";

export type WindowSealingGrade = "leaky" | "standard" | "weatherstripped";

export type CookingFuel =
  | "induction_electric"
  | "lpg_gas_vented"
  | "lpg_gas_unvented"
  | "solid_biomass";

export type FiltrationSetup =
  | "none"
  | "diy_corsi_rosenthal"
  | "hepa_h13_single"
  | "hepa_h13_multi";

export type CommuteMode =
  | "walk_cycle_peak_road"
  | "walk_cycle_green_corridor"
  | "two_wheeler_open"
  | "car_recirculate_ac"
  | "metro_filtered"
  | "remote_work";

export interface FamilyMemberProfile {
  readonly id: string;
  readonly name: string;
  readonly group: VulnerabilityGroup;
  readonly outdoorHours: number;
  readonly indoorHours: number;
}

export interface HouseholdInput {
  readonly location: string;
  readonly roomVolumeM3: number;
  readonly windowSealingGrade: WindowSealingGrade;
  readonly cookingFuel: CookingFuel;
  readonly filtration: FiltrationSetup;
  readonly commuteMode: CommuteMode;
  readonly family: readonly FamilyMemberProfile[];
  readonly lifestyleNotes?: string | undefined;
}

export interface EnvironmentalTelemetry {
  readonly locationLabel: string;
  readonly latitude: number;
  readonly longitude: number;
  readonly pm25UgM3: number;
  readonly pm10UgM3: number;
  readonly no2Ppb: number;
  readonly o3Ppb: number;
  readonly temperatureC: number;
  readonly windSpeedKmh: number;
  readonly boundaryLayerMeters: number;
  readonly inversionSeverity: "none" | "moderate" | "severe";
  readonly source: "live_api" | "deterministic_fallback";
  readonly timestampIso: string;
}

export interface HourlySmogPoint {
  readonly hour: number;
  readonly label: string;
  readonly outdoorPm25: number;
  readonly indoorPm25: number;
  readonly boundaryLayerMeters: number;
  readonly inversionActive: boolean;
}

export interface MemberBioDosage {
  readonly memberId: string;
  readonly memberName: string;
  readonly group: VulnerabilityGroup;
  readonly inhaledPm25UgDay: number;
  readonly effectiveAvgExposureUgM3: number;
  readonly cigaretteEquivalence: number;
  readonly riskTier: "low" | "moderate" | "high" | "severe";
}

export interface CausalIntervention {
  readonly id: string;
  readonly category: "low_emission_routine" | "indoor_air_hack" | "sustainable_alternative";
  readonly title: string;
  readonly actionSteps: readonly string[];
  readonly deltaPm25UgM3: number;
  readonly deltaPm25Percent: number;
  readonly deltaCo2eGramsDay: number;
  readonly deltaNoxGramsDay: number;
  readonly cigarettesSavedPerDay: number;
  readonly mechanisticExplanation: string;
  readonly optimalTimeWindow: string;
}

export interface VisionAuditResult {
  readonly detectedSubject: "window_seal" | "kitchen_stove" | "air_purifier_filter" | "indoor_room";
  readonly leakOrSaturationPercent: number;
  readonly severity: "low" | "moderate" | "critical";
  readonly estimatedAchPenalty: number;
  readonly zeroCostHacks: readonly string[];
  readonly estimatedPm25ReductionPercent: number;
  readonly source: "gemini_vision" | "deterministic_fallback";
}

export interface CommunityMicroGridPost {
  readonly id: string;
  readonly neighborhood: string;
  readonly category: "carpool_pool" | "clean_air_shelter" | "smog_alert" | "bulk_delivery_pool";
  readonly title: string;
  readonly schedule: string;
  readonly estimatedCo2SavedKg: number;
  readonly participantsCount: number;
}
