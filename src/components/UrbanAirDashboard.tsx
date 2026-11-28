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
  WindowSealingGrade
} from "@/domain/types";
import { CausalActionPlanSection } from "./CausalActionPlanSection";
import { CommunityMicroGrid } from "./CommunityMicroGrid";
import { FamilyBioDosageTable } from "./FamilyBioDosageTable";
import { HouseholdTwinForm } from "./HouseholdTwinForm";
import { SmogAssistantChat } from "./SmogAssistantChat";
import { SmogInversionChart } from "./SmogInversionChart";
import { SpatialMicroClimateMap } from "./SpatialMicroClimateMap";
import { TelemetryOverviewGrid } from "./TelemetryOverviewGrid";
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

  const [activeCategory, setActiveCategory] = useState<"all" | CausalIntervention["category"]>("all");
  const [adoptedIds, setAdoptedIds] = useState<ReadonlySet<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [engineMeta, setEngineMeta] = useState("Deterministic Physics + Ready for Live Synthesis");
  const [politeAnnouncement, setPoliteAnnouncement] = useState("");

  const totalImpacts = useMemo(
    () =>
      interventions.reduce(
        (acc, item) => ({
          pm25: Math.round((acc.pm25 + item.deltaPm25UgM3) * 10) / 10,
          co2e: Math.round(acc.co2e + item.deltaCo2eGramsDay),
          cigs: Math.round((acc.cigs + item.cigarettesSavedPerDay) * 100) / 100
        }),
        { pm25: 0, co2e: 0, cigs: 0 }
      ),
    [interventions]
  );

  const adoptedImpacts = useMemo(() => {
    const selected = interventions.filter((item) => adoptedIds.has(item.id));
    const summed = selected.reduce(
      (acc, item) => ({
        pm25: Math.round((acc.pm25 + item.deltaPm25UgM3) * 10) / 10,
        co2e: Math.round(acc.co2e + item.deltaCo2eGramsDay),
        cigs: Math.round((acc.cigs + item.cigarettesSavedPerDay) * 100) / 100,
        ratio: Math.min(0.75, acc.ratio + item.deltaPm25Percent / 100)
      }),
      { pm25: 0, co2e: 0, cigs: 0, ratio: 0 }
    );
    return { ...summed, count: selected.length };
  }, [adoptedIds, interventions]);

  function toggleAdoptIntervention(id: string) {
    setAdoptedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      setPoliteAnnouncement(`Simulation updated: ${next.size} intervention(s) active.`);
      return next;
    });
  }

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
          patch.outdoorHours !== undefined
            ? Math.min(18, Math.max(0, patch.outdoorHours))
            : m.outdoorHours;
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
      setAdoptedIds(new Set());
      setEngineMeta(
        `AI: ${data.meta.aiSource} | Telemetry: ${data.meta.telemetrySource} | ${
          data.meta.cacheHit ? "Edge Cache Hit" : "Fresh Synthesis"
        } (${data.meta.latencyMs}ms)`
      );
      setPoliteAnnouncement(`Updated digital twin for ${data.telemetry.locationLabel}.`);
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

        <p aria-live="polite" className="sr-only">
          {politeAnnouncement}
        </p>
      </header>

      <main id="main-content" tabIndex={-1} className="mt-8 space-y-8 focus:outline-none">
        <TelemetryOverviewGrid
          telemetry={telemetry}
          totalImpacts={totalImpacts}
          adoptedImpacts={adoptedImpacts}
        />

        <HouseholdTwinForm
          location={location}
          onLocationChange={setLocation}
          roomVolumeM3={roomVolumeM3}
          onRoomVolumeChange={setRoomVolumeM3}
          windowSealingGrade={windowSealingGrade}
          onWindowSealingChange={setWindowSealingGrade}
          cookingFuel={cookingFuel}
          onCookingFuelChange={setCookingFuel}
          filtration={filtration}
          onFiltrationChange={setFiltration}
          commuteMode={commuteMode}
          onCommuteModeChange={setCommuteMode}
          lifestyleNotes={lifestyleNotes}
          onLifestyleNotesChange={setLifestyleNotes}
          family={family}
          onAddMember={addFamilyMember}
          onRemoveMember={removeFamilyMember}
          onUpdateMember={updateFamilyMember}
          loading={loading}
          errorMsg={errorMsg}
          onSubmit={(e) => void handleRecalculate(e)}
        />

        <SpatialMicroClimateMap telemetry={telemetry} commuteMode={commuteMode} />

        <SmogInversionChart curve={hourlyCurve} locationLabel={telemetry.locationLabel} />

        <FamilyBioDosageTable
          familyDosages={familyDosages}
          adoptedReductionRatio={adoptedImpacts.ratio}
          adoptedCount={adoptedImpacts.count}
        />

        <CausalActionPlanSection
          interventions={interventions}
          activeCategory={activeCategory}
          onCategoryChange={setActiveCategory}
          adoptedIds={adoptedIds}
          onToggleAdopt={toggleAdoptIntervention}
        />

        <SmogAssistantChat
          telemetry={telemetry}
          commuteMode={commuteMode}
          cookingFuel={cookingFuel}
          filtration={filtration}
        />

        <VisionAuditorPanel />

        <CommunityMicroGrid />
      </main>

      <footer role="contentinfo" className="mt-12 border-t border-slate-800 pt-6 text-xs text-slate-300">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p>
            Aero-Twin Urban Air Quality Assistant • Single-Zone Mass-Balance IAQ Physics + Gemini 2.5 Pro &amp; Flash
          </p>
          <p>WCAG 2.2 AAA High-Contrast Interface • Secrets Isolated via Google Cloud Secret Manager</p>
        </div>
      </footer>
    </div>
  );
}
