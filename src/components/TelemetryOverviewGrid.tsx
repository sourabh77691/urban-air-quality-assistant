import type { EnvironmentalTelemetry } from "@/domain/types";

interface ImpactSummary {
  readonly pm25: number;
  readonly co2e: number;
  readonly cigs: number;
}

interface AdoptedSummary extends ImpactSummary {
  readonly count: number;
}

interface TelemetryOverviewGridProps {
  readonly telemetry: EnvironmentalTelemetry;
  readonly totalImpacts: ImpactSummary;
  readonly adoptedImpacts: AdoptedSummary;
}

export function TelemetryOverviewGrid({
  telemetry,
  totalImpacts,
  adoptedImpacts
}: TelemetryOverviewGridProps) {
  const activePm25 = adoptedImpacts.count > 0 ? adoptedImpacts.pm25 : totalImpacts.pm25;
  const activeCigs = adoptedImpacts.count > 0 ? adoptedImpacts.cigs : totalImpacts.cigs;
  const activeCo2e = adoptedImpacts.count > 0 ? adoptedImpacts.co2e : totalImpacts.co2e;

  return (
    <section
      aria-label="Ambient air quality telemetry and simulated savings"
      className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
    >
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
          {adoptedImpacts.count > 0 ? "Adopted PM2.5 Cut" : "Potential PM2.5 Reduction"}
        </p>
        <p className="mt-2 text-3xl font-extrabold text-emerald-300">
          -{activePm25} <span className="text-base font-semibold">μg/m³</span>
        </p>
        <p className="mt-1 text-xs text-slate-200">
          {adoptedImpacts.count > 0 ? `Saves ~${activeCigs} cigs/day (${(activeCigs * 7).toFixed(1)}/wk)` : `Saves ~${activeCigs} cigarette-equiv/day`}
        </p>
      </div>

      <div className="rounded-2xl border border-slate-700 bg-slate-900 p-5">
        <p className="text-xs font-bold uppercase tracking-wider text-slate-200">
          {adoptedImpacts.count > 0 ? "Adopted CO₂e Avoided" : "Daily Emissions Avoided"}
        </p>
        <p className="mt-2 text-3xl font-extrabold text-sky-300">
          -{activeCo2e} <span className="text-base font-semibold">g CO₂e</span>
        </p>
        <p className="mt-1 text-xs text-slate-200">
          {adoptedImpacts.count > 0
            ? `${adoptedImpacts.count} choice(s) simulated live • -${((adoptedImpacts.co2e * 30) / 1000).toFixed(1)} kg CO₂e / 30d`
            : "Combined household & transit shifts"}
        </p>
      </div>
    </section>
  );
}
