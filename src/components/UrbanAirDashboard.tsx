"use client";

import { useMemo, useState } from "react";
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
} from "@/domain/types";
import { CommunityMicroGrid } from "./CommunityMicroGrid";
import { SmogInversionChart } from "./SmogInversionChart";
import { VisionAuditorPanel } from "./VisionAuditorPanel";

export interface InitialDashboardState {
  readonly input: HouseholdInput;
  readonly telemetry: EnvironmentalTelemetry;
  readonly hourlyCurve: readonly HourlySmogPoint[];
  readonly familyDosages: readonly MemberBioDosage[];
  readonly interventions: readonly CausalIntervention[];
}

interface PlanApiResponse {
  readonly telemetry: EnvironmentalTelemetry;
  readonly hourlyCurve: readonly HourlySmogPoint[];
  readonly familyDosages: readonly MemberBioDosage[];
  readonly interventions: readonly CausalIntervention[];
  readonly meta: {
    readonly aiSource: string;
    readonly telemetrySource: string;
    readonly cacheHit: boolean;
    readonly latencyMs: number;
  };
  readonly error?: string;
}

export function UrbanAirDashboard({ initial }: { readonly initial: InitialDashboardState }) {
  const [location, setLocation] = useState(initial.input.location);
  const [roomVolumeM3, setRoomVolumeM3] = useState(initial.input.roomVolumeM3);
  const [windowSealingGrade, setWindowSealingGrade] = useState<WindowSealingGrade>(
    initial.input.windowSealingGrade
  );
  const [cookingFuel, setCookingFuel] = useState<CookingFuel>(initial.input.cookingFuel);
  const [filtration, setFiltration] = useState<FiltrationSetup>(initial.input.filtration);
  const [commuteMode, setCommuteMode] = useState<CommuteMode>(initial.input.commuteMode);
  const [lifestyleNotes, setLifestyleNotes] = useState(initial.input.lifestyleNotes ?? "");
  const [family, setFamily] = useState<readonly FamilyMemberProfile[]>(initial.input.family);

  const [telemetry, setTelemetry] = useState<EnvironmentalTelemetry>(initial.telemetry);
  const [hourlyCurve, setHourlyCurve] = useState<readonly HourlySmogPoint[]>(initial.hourlyCurve);
  const [familyDosages, setFamilyDosages] = useState<readonly MemberBioDosage[]>(
    initial.familyDosages
  );
  const [interventions, setInterventions] = useState<readonly CausalIntervention[]>(
    initial.interventions
  );

  const [activeCategory, setActiveCategory] = useState<
    "all" | CausalIntervention["category"]
  >("all");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [engineMeta, setEngineMeta] = useState("Deterministic Physics + Ready for Live Synthesis");

  const filteredInterventions = useMemo(() => {
    if (activeCategory === "all") {
      return interventions;
    }
    return interventions.filter((item) => item.category === activeCategory);
  }, [activeCategory, interventions]);

  const totalImpacts = useMemo(() => {
    return interventions.reduce(
      (acc, item) => ({
        pm25: Math.round((acc.pm25 + item.deltaPm25UgM3) * 10) / 10,
        co2e: Math.round(acc.co2e + item.deltaCo2eGramsDay),
        cigs: Math.round((acc.cigs + item.cigarettesSavedPerDay) * 100) / 100
      }),
      { pm25: 0, co2e: 0, cigs: 0 }
    );
  }, [interventions]);

  function addFamilyMember() {
    if (family.length >= 8) {
      return;
    }
    const nextIdx = family.length + 1;
    setFamily([
      ...family,
      {
        id: `member-${Date.now()}-${nextIdx}`,
        name: `Member ${nextIdx}`,
        group: "general_adult",
        outdoorHours: 3,
        indoorHours: 21
      }
    ]);
  }

  function removeFamilyMember(id: string) {
    if (family.length <= 1) {
      return;
    }
    setFamily(family.filter((m) => m.id !== id));
  }

  function updateFamilyMember(
    id: string,
    patch: Partial<Pick<FamilyMemberProfile, "name" | "group" | "outdoorHours">>
  ) {
    setFamily(
      family.map((m) => {
        if (m.id !== id) {
          return m;
        }
        const nextOutdoor =
          patch.outdoorHours !== undefined ? Math.min(18, Math.max(0, patch.outdoorHours)) : m.outdoorHours;
        return {
          ...m,
          ...patch,
          outdoorHours: nextOutdoor,
          indoorHours: Math.max(1, 24 - nextOutdoor)
        };
      })
    );
  }

  async function handleRecalculate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setErrorMsg(null);

    try {
      const payload: HouseholdInput = {
        location: location.trim(),
        roomVolumeM3,
        windowSealingGrade,
        cookingFuel,
        filtration,
        commuteMode,
        family,
        ...(lifestyleNotes.trim() ? { lifestyleNotes: lifestyleNotes.trim() } : {})
      };

      const response = await fetch("/api/generate-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      const data = (await response.json()) as PlanApiResponse;
      if (!response.ok) {
        throw new Error(data.error ?? "Failed to generate tailored air quality plan.");
      }

      setTelemetry(data.telemetry);
      setHourlyCurve(data.hourlyCurve);
      setFamilyDosages(data.familyDosages);
      setInterventions(data.interventions);
      setEngineMeta(
        `AI: ${data.meta.aiSource} | Telemetry: ${data.meta.telemetrySource} | ${
          data.meta.cacheHit ? "Edge Cache Hit" : "Fresh Synthesis"
        } (${data.meta.latencyMs}ms)`
      );
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Unable to update digital twin.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <header className="border-b border-slate-800 pb-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-emerald-300">
              Aero-Twin Bio-Dosage &amp; Micro-Climate Engine
            </p>
            <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-slate-50 sm:text-4xl">
              Urban Air Quality Assistant
            </h1>
            <p className="mt-2 max-w-3xl text-base text-slate-200">
              Navigate severe winter smog and thermal inversions with physics-calibrated indoor air
              quality hacks, low-emission daily routines, and quantified family exposure reductions.
            </p>
          </div>

          <nav aria-label="Quick section navigation" className="flex flex-wrap gap-2">
            <a
              href="#household-twin-form"
              className="rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-bold text-slate-100 hover:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400"
            >
              Household Twin
            </a>
            <a
              href="#bio-dosage-section"
              className="rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-bold text-slate-100 hover:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400"
            >
              Family Bio-Dosage
            </a>
            <a
              href="#causal-plans-section"
              className="rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-bold text-slate-100 hover:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400"
            >
              Causal Impact Plans
            </a>
          </nav>
        </div>

        {/* Severe Winter Smog Live Alert Banner */}
        <div
          role="alert"
          aria-live="assertive"
          className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-400/70 bg-slate-900 px-5 py-3.5"
        >
          <div className="flex items-center gap-3">
            <span className="inline-flex rounded-lg bg-rose-400 px-2.5 py-1 text-xs font-extrabold uppercase text-slate-950">
              {telemetry.inversionSeverity} Inversion
            </span>
            <p className="text-sm font-semibold text-slate-50">
              {telemetry.locationLabel}: Outdoor PM2.5 at{" "}
              <span className="font-extrabold text-rose-300">{telemetry.pm25UgM3} μg/m³</span>{" "}
              (Boundary Layer Lid: {telemetry.boundaryLayerMeters}m, Wind: {telemetry.windSpeedKmh} km/h)
            </p>
          </div>
          <span className="text-xs font-semibold text-emerald-300">{engineMeta}</span>
        </div>
      </header>

      <main id="main-content" className="mt-8 space-y-8">
        {/* Top Metrics Strip */}
        <section aria-label="Ambient air quality telemetry" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-700 bg-slate-900 p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-200">Ambient PM2.5</p>
            <p className="mt-2 text-3xl font-extrabold text-rose-300">
              {telemetry.pm25UgM3} <span className="text-base font-semibold">μg/m³</span>
            </p>
            <p className="mt-1 text-xs text-slate-200">PM10: {telemetry.pm10UgM3} μg/m³</p>
          </div>

          <div className="rounded-2xl border border-slate-700 bg-slate-900 p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-200">
              Traffic NO₂ &amp; Surface O₃
            </p>
            <p className="mt-2 text-3xl font-extrabold text-amber-300">
              {telemetry.no2Ppb} <span className="text-base font-semibold">ppb NO₂</span>
            </p>
            <p className="mt-1 text-xs text-slate-200">Ozone: {telemetry.o3Ppb} ppb</p>
          </div>

          <div className="rounded-2xl border border-slate-700 bg-slate-900 p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-200">
              Potential PM2.5 Reduction
            </p>
            <p className="mt-2 text-3xl font-extrabold text-emerald-300">
              -{totalImpacts.pm25} <span className="text-base font-semibold">μg/m³</span>
            </p>
            <p className="mt-1 text-xs text-slate-200">
              Saves ~{totalImpacts.cigs} cigarette-equiv/day
            </p>
          </div>

          <div className="rounded-2xl border border-slate-700 bg-slate-900 p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-200">
              Daily Emissions Avoided
            </p>
            <p className="mt-2 text-3xl font-extrabold text-sky-300">
              -{totalImpacts.co2e} <span className="text-base font-semibold">g CO₂e</span>
            </p>
            <p className="mt-1 text-xs text-slate-200">Combined household &amp; transit shifts</p>
          </div>
        </section>

        {/* Household & Lifestyle Digital Twin Form */}
        <section
          id="household-twin-form"
          aria-labelledby="twin-config-heading"
          className="rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-lg"
        >
          <h2 id="twin-config-heading" className="text-xl font-bold text-slate-50">
            Configure Household Envelope, Lifestyle &amp; Family Roster
          </h2>
          <p className="mt-1 text-sm text-slate-200">
            Customize your city, building airtightness, cooking fuel, filtration, and household
            vulnerability profiles to recalculate personalized inhaled bio-dosage and causal plans.
          </p>

          <form onSubmit={(e) => void handleRecalculate(e)} className="mt-5 space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label htmlFor="location-input" className="block text-sm font-semibold text-slate-100">
                  City or Neighborhood
                </label>
                <input
                  id="location-input"
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  required
                  minLength={2}
                  maxLength={100}
                  className="mt-1.5 w-full rounded-xl border border-slate-600 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-50 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                />
              </div>

              <div>
                <label htmlFor="room-volume-input" className="block text-sm font-semibold text-slate-100">
                  Living Zone Volume (m³)
                </label>
                <input
                  id="room-volume-input"
                  type="number"
                  min={15}
                  max={1500}
                  value={roomVolumeM3}
                  onChange={(e) => setRoomVolumeM3(Number(e.target.value) || 45)}
                  required
                  className="mt-1.5 w-full rounded-xl border border-slate-600 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-50 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                />
              </div>

              <div>
                <label htmlFor="window-seal-select" className="block text-sm font-semibold text-slate-100">
                  Window Envelope Sealing
                </label>
                <select
                  id="window-seal-select"
                  value={windowSealingGrade}
                  onChange={(e) => setWindowSealingGrade(e.target.value as WindowSealingGrade)}
                  className="mt-1.5 w-full rounded-xl border border-slate-600 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-50 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                >
                  <option value="leaky">Leaky Wooden / Older Sliding Frames (ACH 1.45)</option>
                  <option value="standard">Standard Double-Glazed Windows (ACH 0.85)</option>
                  <option value="weatherstripped">EPDM Weatherstripped Airtight Seal (ACH 0.42)</option>
                </select>
              </div>

              <div>
                <label htmlFor="cooking-fuel-select" className="block text-sm font-semibold text-slate-100">
                  Primary Cooking Fuel
                </label>
                <select
                  id="cooking-fuel-select"
                  value={cookingFuel}
                  onChange={(e) => setCookingFuel(e.target.value as CookingFuel)}
                  className="mt-1.5 w-full rounded-xl border border-slate-600 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-50 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                >
                  <option value="induction_electric">Magnetic Induction / Electric</option>
                  <option value="lpg_gas_vented">LPG / PNG Gas with Chimney Exhaust</option>
                  <option value="lpg_gas_unvented">LPG / PNG Gas without Exhaust Hood</option>
                  <option value="solid_biomass">Solid Biomass / Wood / Coal</option>
                </select>
              </div>

              <div>
                <label htmlFor="filtration-select" className="block text-sm font-semibold text-slate-100">
                  Indoor Air Filtration Setup
                </label>
                <select
                  id="filtration-select"
                  value={filtration}
                  onChange={(e) => setFiltration(e.target.value as FiltrationSetup)}
                  className="mt-1.5 w-full rounded-xl border border-slate-600 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-50 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                >
                  <option value="none">No Active Filtration (0 CADR)</option>
                  <option value="diy_corsi_rosenthal">DIY MERV-13 Corsi-Rosenthal Box (340 m³/h)</option>
                  <option value="hepa_h13_single">Single Room H13 HEPA Purifier (290 m³/h)</option>
                  <option value="hepa_h13_multi">Multi-Zone H13 HEPA System (620 m³/h)</option>
                </select>
              </div>

              <div>
                <label htmlFor="commute-mode-select" className="block text-sm font-semibold text-slate-100">
                  Daily Commute &amp; Transit Routine
                </label>
                <select
                  id="commute-mode-select"
                  value={commuteMode}
                  onChange={(e) => setCommuteMode(e.target.value as CommuteMode)}
                  className="mt-1.5 w-full rounded-xl border border-slate-600 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-50 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                >
                  <option value="walk_cycle_peak_road">Walk / Cycle Along Arterial Traffic</option>
                  <option value="two_wheeler_open">Open Two-Wheeler / Scooter</option>
                  <option value="walk_cycle_green_corridor">Walk / Cycle via Park Green Corridor</option>
                  <option value="car_recirculate_ac">Car with Recirculated Cabin Filter</option>
                  <option value="metro_filtered">Filtered Metro / Electric Rail</option>
                  <option value="remote_work">Remote Work / School From Home</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="lifestyle-notes-input" className="block text-sm font-semibold text-slate-100">
                Household Routine &amp; Lifestyle Context (Optional)
              </label>
              <input
                id="lifestyle-notes-input"
                type="text"
                maxLength={240}
                value={lifestyleNotes}
                onChange={(e) => setLifestyleNotes(e.target.value)}
                placeholder="e.g., Morning school drop-off at 08:00, elderly parent with asthma, ground-floor apartment"
                className="mt-1.5 w-full rounded-xl border border-slate-600 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-50 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400"
              />
            </div>

            {/* Family Roster Editor */}
            <div className="rounded-xl border border-slate-700 bg-slate-950 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-100">
                  Family Vulnerability &amp; Exposure Roster ({family.length} Members)
                </h3>
                <button
                  type="button"
                  onClick={addFamilyMember}
                  className="rounded-lg border border-emerald-400 px-3 py-1.5 text-xs font-bold text-emerald-300 hover:bg-emerald-400 hover:text-slate-950 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                >
                  + Add Family Member
                </button>
              </div>

              <div className="mt-3 space-y-3">
                {family.map((member) => (
                  <div
                    key={member.id}
                    className="grid items-end gap-3 rounded-xl border border-slate-800 bg-slate-900 p-3 sm:grid-cols-4"
                  >
                    <div>
                      <label
                        htmlFor={`member-name-${member.id}`}
                        className="block text-xs font-semibold text-slate-200"
                      >
                        Name / Label
                      </label>
                      <input
                        id={`member-name-${member.id}`}
                        type="text"
                        value={member.name}
                        onChange={(e) => updateFamilyMember(member.id, { name: e.target.value })}
                        required
                        className="mt-1 w-full rounded-lg border border-slate-600 bg-slate-950 px-3 py-2 text-sm text-slate-50 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor={`member-group-${member.id}`}
                        className="block text-xs font-semibold text-slate-200"
                      >
                        Physiology Profile
                      </label>
                      <select
                        id={`member-group-${member.id}`}
                        value={member.group}
                        onChange={(e) =>
                          updateFamilyMember(member.id, {
                            group: e.target.value as VulnerabilityGroup
                          })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-600 bg-slate-950 px-3 py-2 text-sm text-slate-50 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                      >
                        <option value="infant_toddler">Infant / Toddler (High Sensitivity)</option>
                        <option value="pregnant">Pregnant Family Member</option>
                        <option value="asthmatic_elderly">Asthmatic / Senior Adult</option>
                        <option value="outdoor_commuter">Daily Outdoor Commuter / Student</option>
                        <option value="general_adult">General Adult</option>
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor={`member-hours-${member.id}`}
                        className="block text-xs font-semibold text-slate-200"
                      >
                        Outdoor Hours / Day ({member.indoorHours}h indoor)
                      </label>
                      <input
                        id={`member-hours-${member.id}`}
                        type="number"
                        min={0}
                        max={18}
                        step={0.5}
                        value={member.outdoorHours}
                        onChange={(e) =>
                          updateFamilyMember(member.id, {
                            outdoorHours: Number(e.target.value)
                          })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-600 bg-slate-950 px-3 py-2 text-sm text-slate-50 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                      />
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => removeFamilyMember(member.id)}
                        disabled={family.length <= 1}
                        aria-label={`Remove ${member.name}`}
                        className="rounded-lg border border-rose-400/60 px-3 py-2 text-xs font-bold text-rose-300 hover:bg-rose-400 hover:text-slate-950 focus:outline-none focus:ring-2 focus:ring-rose-400 disabled:opacity-40"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {errorMsg ? (
              <p
                role="alert"
                className="rounded-xl border border-rose-400 bg-slate-950 p-3 text-sm font-semibold text-rose-300"
              >
                {errorMsg}
              </p>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-4">
              <p className="text-xs text-slate-200">
                All calculations use a single-zone mass-balance box model + Berkeley Earth PM2.5 equivalence.
              </p>
              <button
                type="submit"
                disabled={loading}
                className="rounded-xl bg-emerald-400 px-6 py-3 text-sm font-extrabold text-slate-950 shadow-md transition hover:bg-emerald-300 focus:outline-none focus:ring-2 focus:ring-white disabled:opacity-50"
              >
                {loading ? "Synthesizing Aero-Twin Plan..." : "Generate Quantified Action Plan"}
              </button>
            </div>
          </form>
        </section>

        {/* 24-Hour Smog Inversion Chart */}
        <SmogInversionChart curve={hourlyCurve} locationLabel={telemetry.locationLabel} />

        {/* Multi-Generational Family Bio-Dosage Matrix */}
        <section
          id="bio-dosage-section"
          aria-labelledby="bio-dosage-heading"
          className="rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-lg"
        >
          <h2 id="bio-dosage-heading" className="text-xl font-bold text-slate-50">
            Family Inhaled Bio-Dosage &amp; Cigarette-Equivalence Matrix
          </h2>
          <p className="mt-1 text-sm text-slate-200">
            Personalized daily particulate dose weighted by minute-ventilation physiology, outdoor
            transit exposure, and indoor infiltration attenuation.
          </p>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-700 text-xs uppercase tracking-wider text-slate-200">
                  <th scope="col" className="py-3 pr-4">Family Member</th>
                  <th scope="col" className="py-3 pr-4">Vulnerability Group</th>
                  <th scope="col" className="py-3 pr-4">Effective Avg PM2.5</th>
                  <th scope="col" className="py-3 pr-4">Inhaled Dose / Day</th>
                  <th scope="col" className="py-3 pr-4">Cigarette Equiv.</th>
                  <th scope="col" className="py-3">Physiological Risk</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {familyDosages.map((dosage) => (
                  <tr key={dosage.memberId} className="text-slate-100">
                    <td className="py-3.5 pr-4 font-bold text-slate-50">{dosage.memberName}</td>
                    <td className="py-3.5 pr-4 capitalize">
                      {dosage.group.replace(/_/g, " ")}
                    </td>
                    <td className="py-3.5 pr-4 font-semibold text-amber-300">
                      {dosage.effectiveAvgExposureUgM3} μg/m³
                    </td>
                    <td className="py-3.5 pr-4 font-bold text-slate-50">
                      {dosage.inhaledPm25UgDay} μg/day
                    </td>
                    <td className="py-3.5 pr-4 font-semibold text-rose-300">
                      {dosage.cigaretteEquivalence} / day
                    </td>
                    <td className="py-3.5">
                      <span
                        className={`inline-block rounded-lg px-2.5 py-1 text-xs font-extrabold uppercase ${
                          dosage.riskTier === "severe"
                            ? "bg-rose-400 text-slate-950"
                            : dosage.riskTier === "high"
                              ? "bg-amber-300 text-slate-950"
                              : dosage.riskTier === "moderate"
                                ? "bg-sky-300 text-slate-950"
                                : "bg-emerald-400 text-slate-950"
                        }`}
                      >
                        {dosage.riskTier}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Causal Impact Intervention Cards */}
        <section
          id="causal-plans-section"
          aria-labelledby="causal-plans-heading"
          className="rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-lg"
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 id="causal-plans-heading" className="text-xl font-bold text-slate-50">
                Causal Choice-Impact Action Plan
              </h2>
              <p className="mt-1 text-sm text-slate-200">
                Tailored low-emission routines, indoor air quality hacks, and sustainable alternatives
                with verified exposure and emission deltas.
              </p>
            </div>

            <div role="group" aria-label="Filter interventions by category" className="flex flex-wrap gap-2">
              {(
                [
                  { id: "all", label: "All Interventions" },
                  { id: "low_emission_routine", label: "Low-Emission Routines" },
                  { id: "indoor_air_hack", label: "Indoor Air Hacks" },
                  { id: "sustainable_alternative", label: "Sustainable Alternatives" }
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={activeCategory === tab.id}
                  onClick={() => setActiveCategory(tab.id)}
                  className={`rounded-xl px-3.5 py-2 text-xs font-bold transition focus:outline-none focus:ring-2 focus:ring-emerald-400 ${
                    activeCategory === tab.id
                      ? "bg-emerald-400 text-slate-950"
                      : "border border-slate-700 bg-slate-950 text-slate-100 hover:border-emerald-400"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-6 grid gap-5 lg:grid-cols-3">
            {filteredInterventions.map((item) => (
              <article
                key={item.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-700 bg-slate-950 p-5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-lg bg-emerald-400/20 px-2.5 py-1 text-xs font-bold uppercase text-emerald-300">
                      {item.category.replace(/_/g, " ")}
                    </span>
                    <span className="text-xs font-semibold text-amber-300">
                      {item.optimalTimeWindow}
                    </span>
                  </div>

                  <h3 className="mt-3 text-lg font-bold text-slate-50">{item.title}</h3>

                  {/* Quantified Direct Impact Strip */}
                  <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-slate-800 bg-slate-900 p-3 text-center">
                    <div>
                      <p className="text-xs font-semibold text-slate-200">PM2.5 Cut</p>
                      <p className="mt-0.5 text-sm font-extrabold text-emerald-300">
                        -{item.deltaPm25UgM3} μg/m³
                      </p>
                      <p className="text-[11px] font-bold text-emerald-300">
                        (-{item.deltaPm25Percent}%)
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-slate-200">CO₂e / NOx</p>
                      <p className="mt-0.5 text-sm font-extrabold text-sky-300">
                        -{item.deltaCo2eGramsDay}g
                      </p>
                      <p className="text-[11px] font-bold text-sky-300">
                        -{item.deltaNoxGramsDay}g NOx
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-slate-200">Health Gain</p>
                      <p className="mt-0.5 text-sm font-extrabold text-amber-300">
                        -{item.cigarettesSavedPerDay}
                      </p>
                      <p className="text-[11px] font-bold text-amber-300">cigs / day</p>
                    </div>
                  </div>

                  <h4 className="mt-4 text-xs font-bold uppercase tracking-wider text-slate-200">
                    Actionable Steps
                  </h4>
                  <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm text-slate-100">
                    {item.actionSteps.map((step, idx) => (
                      <li key={`${item.id}-step-${idx}`}>{step}</li>
                    ))}
                  </ol>
                </div>

                <div className="mt-5 rounded-xl border border-slate-800 bg-slate-900 p-3.5">
                  <p className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                    Why This Works (Direct Causal Mechanism)
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-100">
                    {item.mechanisticExplanation}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* Multimodal Vision Auditor */}
        <VisionAuditorPanel />

        {/* Community Micro-Grid */}
        <CommunityMicroGrid />
      </main>
    </div>
  );
}
