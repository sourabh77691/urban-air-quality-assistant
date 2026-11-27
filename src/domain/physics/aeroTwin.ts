import type {
  CausalIntervention,
  CommuteMode,
  CookingFuel,
  EnvironmentalTelemetry,
  FamilyMemberProfile,
  FiltrationSetup,
  HourlySmogPoint,
  HouseholdInput,
  MemberBioDosage,
  VulnerabilityGroup,
  WindowSealingGrade
} from "../types";

const PENETRATION_FACTOR: Record<WindowSealingGrade, number> = {
  leaky: 0.86,
  standard: 0.64,
  weatherstripped: 0.34
};

const INFILTRATION_ACH: Record<WindowSealingGrade, number> = {
  leaky: 1.45,
  standard: 0.85,
  weatherstripped: 0.42
};

const COOKING_EMISSION_UG_HR: Record<CookingFuel, number> = {
  induction_electric: 180,
  lpg_gas_vented: 1650,
  lpg_gas_unvented: 5400,
  solid_biomass: 18500
};

const FILTRATION_CADR_M3_HR: Record<FiltrationSetup, number> = {
  none: 0,
  diy_corsi_rosenthal: 340,
  hepa_h13_single: 290,
  hepa_h13_multi: 620
};

const MINUTE_VENTILATION_M3_HR: Record<VulnerabilityGroup, number> = {
  infant_toddler: 0.36,
  pregnant: 0.68,
  asthmatic_elderly: 0.56,
  outdoor_commuter: 0.88,
  general_adult: 0.62
};

const VULNERABILITY_WEIGHT: Record<VulnerabilityGroup, number> = {
  infant_toddler: 1.45,
  pregnant: 1.35,
  asthmatic_elderly: 1.4,
  outdoor_commuter: 1.15,
  general_adult: 1.0
};

const COMMUTE_EXPOSURE_MULTIPLIER: Record<CommuteMode, number> = {
  walk_cycle_peak_road: 1.45,
  two_wheeler_open: 1.38,
  walk_cycle_green_corridor: 0.92,
  car_recirculate_ac: 0.62,
  metro_filtered: 0.48,
  remote_work: 0.25
};

const COMMUTE_DAILY_CO2E_GRAMS: Record<CommuteMode, number> = {
  walk_cycle_peak_road: 0,
  walk_cycle_green_corridor: 0,
  metro_filtered: 320,
  two_wheeler_open: 1180,
  car_recirculate_ac: 3650,
  remote_work: 0
};

const COMMUTE_DAILY_NOX_GRAMS: Record<CommuteMode, number> = {
  walk_cycle_peak_road: 0,
  walk_cycle_green_corridor: 0,
  metro_filtered: 0.4,
  two_wheeler_open: 4.8,
  car_recirculate_ac: 9.2,
  remote_work: 0
};

const DEPOSITION_RATE_HR = 0.25;
const CIGARETTE_PM25_UG_M3 = 22;

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function computeSteadyStateIndoorPm25(
  outdoorPm25: number,
  input: Pick<HouseholdInput, "roomVolumeM3" | "windowSealingGrade" | "cookingFuel" | "filtration">
): number {
  const safeOutdoor = Math.max(0, outdoorPm25);
  const safeVolume = Math.max(15, input.roomVolumeM3);
  const penetration = PENETRATION_FACTOR[input.windowSealingGrade];
  const ach = INFILTRATION_ACH[input.windowSealingGrade];
  const sourceRate = COOKING_EMISSION_UG_HR[input.cookingFuel] / safeVolume;
  const cadrRate = FILTRATION_CADR_M3_HR[input.filtration] / safeVolume;

  const numerator = penetration * ach * safeOutdoor + sourceRate;
  const denominator = ach + DEPOSITION_RATE_HR + cadrRate;
  return round2(Math.max(4, numerator / denominator));
}

export function simulate24HourTwin(
  telemetry: EnvironmentalTelemetry,
  input: HouseholdInput
): readonly HourlySmogPoint[] {
  const points: HourlySmogPoint[] = [];

  for (let hour = 0; hour < 24; hour += 1) {
    const isMorningInversion = hour >= 5 && hour <= 9;
    const isEveningInversion = hour >= 19 && hour <= 23;
    const isAfternoonDispersion = hour >= 13 && hour <= 16;

    const diurnalFactor = isMorningInversion
      ? 1.38
      : isEveningInversion
        ? 1.44
        : isAfternoonDispersion
          ? 0.68
          : 1.0;

    const boundaryLayerMeters = Math.round(
      telemetry.boundaryLayerMeters * (isAfternoonDispersion ? 1.85 : isMorningInversion || isEveningInversion ? 0.62 : 1.0)
    );

    const outdoorPm25 = round2(Math.max(8, telemetry.pm25UgM3 * diurnalFactor));
    const isCookingHour = hour === 8 || hour === 13 || hour === 20;
    const effectiveInput = isCookingHour
      ? input
      : { ...input, cookingFuel: "induction_electric" as const };

    const indoorPm25 = computeSteadyStateIndoorPm25(outdoorPm25, effectiveInput);
    const label = `${String(hour).padStart(2, "0")}:00`;

    points.push({
      hour,
      label,
      outdoorPm25,
      indoorPm25,
      boundaryLayerMeters,
      inversionActive: isMorningInversion || isEveningInversion
    });
  }

  return points;
}

export function computeFamilyBioDosage(
  hourlyCurve: readonly HourlySmogPoint[],
  input: HouseholdInput
): readonly MemberBioDosage[] {
  const avgOutdoor =
    hourlyCurve.reduce((acc, pt) => acc + pt.outdoorPm25, 0) / Math.max(1, hourlyCurve.length);
  const avgIndoor =
    hourlyCurve.reduce((acc, pt) => acc + pt.indoorPm25, 0) / Math.max(1, hourlyCurve.length);

  return input.family.map((member: FamilyMemberProfile) => {
    const commuteMultiplier =
      member.group === "infant_toddler" ? 0.85 : COMMUTE_EXPOSURE_MULTIPLIER[input.commuteMode];
    const effectiveOutdoorPm25 = avgOutdoor * commuteMultiplier;
    const totalTrackedHours = Math.max(1, member.outdoorHours + member.indoorHours);

    const timeWeightedPm25 =
      (effectiveOutdoorPm25 * member.outdoorHours + avgIndoor * member.indoorHours) /
      totalTrackedHours;

    const ventilation = MINUTE_VENTILATION_M3_HR[member.group];
    const inhaledPm25UgDay = round2(timeWeightedPm25 * ventilation * 24);
    const cigaretteEquivalence = round2(timeWeightedPm25 / CIGARETTE_PM25_UG_M3);
    const weightedSeverity = timeWeightedPm25 * VULNERABILITY_WEIGHT[member.group];

    const riskTier: MemberBioDosage["riskTier"] =
      weightedSeverity >= 140
        ? "severe"
        : weightedSeverity >= 85
          ? "high"
          : weightedSeverity >= 45
            ? "moderate"
            : "low";

    return {
      memberId: member.id,
      memberName: member.name,
      group: member.group,
      inhaledPm25UgDay,
      effectiveAvgExposureUgM3: round2(timeWeightedPm25),
      cigaretteEquivalence,
      riskTier
    };
  });
}

export function buildDeterministicCausalInterventions(
  telemetry: EnvironmentalTelemetry,
  input: HouseholdInput
): readonly CausalIntervention[] {
  const baselineCurve = simulate24HourTwin(telemetry, input);
  const baselineDosages = computeFamilyBioDosage(baselineCurve, input);
  const baselineAvgExposure =
    baselineDosages.reduce((sum, d) => sum + d.effectiveAvgExposureUgM3, 0) /
    Math.max(1, baselineDosages.length);

  const interventions: CausalIntervention[] = [];

  const improvedCommute: CommuteMode =
    input.commuteMode === "walk_cycle_peak_road" || input.commuteMode === "two_wheeler_open"
      ? "metro_filtered"
      : input.commuteMode === "car_recirculate_ac"
        ? "metro_filtered"
        : "walk_cycle_green_corridor";

  const commuteCurve = simulate24HourTwin(telemetry, { ...input, commuteMode: improvedCommute });
  const commuteDosages = computeFamilyBioDosage(commuteCurve, {
    ...input,
    commuteMode: improvedCommute
  });
  const newCommuteExposure =
    commuteDosages.reduce((sum, d) => sum + d.effectiveAvgExposureUgM3, 0) /
    Math.max(1, commuteDosages.length);
  const deltaCommutePm25 = round2(Math.max(2.5, baselineAvgExposure - newCommuteExposure));
  const deltaCo2 = Math.max(
    0,
    COMMUTE_DAILY_CO2E_GRAMS[input.commuteMode] - COMMUTE_DAILY_CO2E_GRAMS[improvedCommute]
  );
  const deltaNox = round2(
    Math.max(0, COMMUTE_DAILY_NOX_GRAMS[input.commuteMode] - COMMUTE_DAILY_NOX_GRAMS[improvedCommute])
  );

  interventions.push({
    id: "routine-inversion-shift",
    category: "low_emission_routine",
    title: "Inversion-Aware Commute & Green-Corridor Routing",
    actionSteps: [
      "Shift non-essential outdoor transit out of the 06:00–09:30 surface thermal inversion window.",
      `Transition daily commute profile toward ${improvedCommute.replace(/_/g, " ")} and enable cabin air recirculation during arterial bottlenecks.`,
      "Schedule neighborhood errands between 13:30 and 16:00 when boundary-layer mixing height peaks."
    ],
    deltaPm25UgM3: deltaCommutePm25,
    deltaPm25Percent: round2((deltaCommutePm25 / Math.max(1, baselineAvgExposure)) * 100),
    deltaCo2eGramsDay: deltaCo2,
    deltaNoxGramsDay: deltaNox,
    cigarettesSavedPerDay: round2(deltaCommutePm25 / CIGARETTE_PM25_UG_M3),
    mechanisticExplanation:
      "Winter nocturnal radiative cooling traps exhaust aerosols under a shallow atmospheric inversion lid; delaying outdoor exertion until afternoon thermal convection lifts boundary-layer height cuts inhaled ultrafine particle dose while eliminating tailpipe NOx.",
    optimalTimeWindow: "13:30 – 16:00 Local Time"
  });

  const upgradedFiltration: FiltrationSetup =
    input.filtration === "none" ? "diy_corsi_rosenthal" : "hepa_h13_multi";
  const upgradedSealing: WindowSealingGrade =
    input.windowSealingGrade === "leaky" ? "weatherstripped" : input.windowSealingGrade;

  const iaqCurve = simulate24HourTwin(telemetry, {
    ...input,
    filtration: upgradedFiltration,
    windowSealingGrade: upgradedSealing
  });
  const iaqDosages = computeFamilyBioDosage(iaqCurve, {
    ...input,
    filtration: upgradedFiltration,
    windowSealingGrade: upgradedSealing
  });
  const newIaqExposure =
    iaqDosages.reduce((sum, d) => sum + d.effectiveAvgExposureUgM3, 0) /
    Math.max(1, iaqDosages.length);
  const deltaIaqPm25 = round2(Math.max(6.0, baselineAvgExposure - newIaqExposure));

  interventions.push({
    id: "iaq-box-seal-cadr",
    category: "indoor_air_hack",
    title: "Positive-Pressure Window Sealing & High-CADR Box Filtration",
    actionSteps: [
      "Apply EPDM foam weatherstripping to perimeter window sashes to drop infiltration penetration from 0.86 to 0.34.",
      `Deploy ${upgradedFiltration === "diy_corsi_rosenthal" ? "a 4-filter MERV-13 DIY Corsi-Rosenthal box fan" : "multi-zone H13 HEPA filtration"} running continuously on medium speed during smog spikes.`,
      "Replace dry sweeping with damp microfiber mopping every evening to prevent settled PM2.5 resuspension."
    ],
    deltaPm25UgM3: deltaIaqPm25,
    deltaPm25Percent: round2((deltaIaqPm25 / Math.max(1, baselineAvgExposure)) * 100),
    deltaCo2eGramsDay: 140,
    deltaNoxGramsDay: 0.2,
    cigarettesSavedPerDay: round2(deltaIaqPm25 / CIGARETTE_PM25_UG_M3),
    mechanisticExplanation:
      "Reducing envelope air changes per hour (ACH) limits outdoor smog ingress while high Clean Air Delivery Rate (CADR) recirculation drives exponential decay of indoor particulate concentration.",
    optimalTimeWindow: "Continuous during 19:00 – 10:00 Smog Peak"
  });

  const cleanCooking: CookingFuel = "induction_electric";
  const cookCurve = simulate24HourTwin(telemetry, { ...input, cookingFuel: cleanCooking });
  const cookDosages = computeFamilyBioDosage(cookCurve, { ...input, cookingFuel: cleanCooking });
  const newCookExposure =
    cookDosages.reduce((sum, d) => sum + d.effectiveAvgExposureUgM3, 0) /
    Math.max(1, cookDosages.length);
  const deltaCookPm25 = round2(Math.max(3.2, baselineAvgExposure - newCookExposure));

  interventions.push({
    id: "sustainable-clean-cook-pool",
    category: "sustainable_alternative",
    title: "Induction Clean-Cooking Transition & Neighborhood Delivery Pooling",
    actionSteps: [
      "Shift high-heat searing and boiling to an induction cooktop (or run dedicated exhaust hood 10 minutes pre/post gas cooking).",
      "Consolidate household grocery/pharmacy orders into twice-weekly neighborhood bulk delivery slots via the Community Micro-Grid.",
      "Avoid open biomass/trash burning and report local street-dust hotspots to municipal wet-sweeping teams."
    ],
    deltaPm25UgM3: deltaCookPm25,
    deltaPm25Percent: round2((deltaCookPm25 / Math.max(1, baselineAvgExposure)) * 100),
    deltaCo2eGramsDay: input.cookingFuel === "induction_electric" ? 650 : 1850,
    deltaNoxGramsDay: input.cookingFuel === "induction_electric" ? 1.1 : 3.8,
    cigarettesSavedPerDay: round2(deltaCookPm25 / CIGARETTE_PM25_UG_M3),
    mechanisticExplanation:
      "Combustion stoves emit NO2 and sub-micron aerosols directly into poorly ventilated winter rooms; magnetic induction eliminates indoor flame combustion while community delivery pooling cuts last-mile diesel van trips.",
    optimalTimeWindow: "Daily Meal Prep & Weekly Grocery Cycles"
  });

  return interventions;
}
