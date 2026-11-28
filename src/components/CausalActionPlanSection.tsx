"use client";

import { useState } from "react";
import type { CausalIntervention } from "@/domain/types";

interface CausalActionPlanSectionProps {
  readonly interventions: readonly CausalIntervention[];
  readonly activeCategory: "all" | CausalIntervention["category"];
  readonly onCategoryChange: (cat: "all" | CausalIntervention["category"]) => void;
  readonly adoptedIds: ReadonlySet<string>;
  readonly onToggleAdopt: (id: string) => void;
}

export function CausalActionPlanSection({
  interventions,
  activeCategory,
  onCategoryChange,
  adoptedIds,
  onToggleAdopt
}: CausalActionPlanSectionProps) {
  const [copied, setCopied] = useState(false);

  const filtered =
    activeCategory === "all"
      ? interventions
      : interventions.filter((item) => item.category === activeCategory);

  async function handleCopyPlan() {
    const activeItems =
      adoptedIds.size > 0
        ? interventions.filter((item) => adoptedIds.has(item.id))
        : interventions;
    const summary = activeItems
      .map(
        (item) =>
          `• [${item.category.replace(/_/g, " ").toUpperCase()}] ${item.title} (-${item.deltaPm25UgM3} μg/m³ PM2.5, -${item.deltaCo2eGramsDay}g CO₂e/day)`
      )
      .join("\n");

    if (navigator.clipboard) {
      await navigator.clipboard.writeText(summary);
    }
    setCopied(true);
  }

  return (
    <section
      id="causal-plans-section"
      aria-labelledby="causal-plans-heading"
      className="rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-lg"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 id="causal-plans-heading" className="text-xl font-bold text-slate-50">
            Causal Choice-Impact Action Plan &amp; Interactive Simulator
          </h2>
          <p className="mt-1 text-sm text-slate-200">
            Toggle any low-emission routine, indoor air hack, or sustainable alternative below to
            simulate its direct real-time reduction on your family&apos;s inhaled bio-dosage.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
                onClick={() => onCategoryChange(tab.id)}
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

          <button
            type="button"
            onClick={() => void handleCopyPlan()}
            className="rounded-xl border border-sky-400/70 bg-slate-950 px-3.5 py-2 text-xs font-bold text-sky-300 transition hover:bg-sky-400 hover:text-slate-950 focus:outline-none focus:ring-2 focus:ring-sky-400"
          >
            {copied ? "Copied Action Plan ✓" : "Copy Family Action Plan"}
          </button>
        </div>
      </div>

      <p aria-live="polite" className="sr-only">
        {copied ? "Family air quality action plan copied to clipboard." : ""}
      </p>

      <div className="mt-6 grid gap-5 lg:grid-cols-3">
        {filtered.map((item) => {
          const isAdopted = adoptedIds.has(item.id);
          return (
            <article
              key={item.id}
              className={`flex flex-col justify-between rounded-2xl border p-5 transition ${
                isAdopted
                  ? "border-emerald-400 bg-slate-950 shadow-md shadow-emerald-950/40"
                  : "border-slate-700 bg-slate-950"
              }`}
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

              <div className="mt-5 space-y-3">
                <div className="rounded-xl border border-slate-800 bg-slate-900 p-3.5">
                  <p className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                    Why This Works (Direct Causal Mechanism)
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-100">
                    {item.mechanisticExplanation}
                  </p>
                </div>

                <button
                  type="button"
                  aria-pressed={isAdopted}
                  onClick={() => onToggleAdopt(item.id)}
                  className={`w-full rounded-xl px-4 py-2.5 text-xs font-extrabold transition focus:outline-none focus:ring-2 focus:ring-emerald-400 ${
                    isAdopted
                      ? "bg-emerald-400 text-slate-950 hover:bg-emerald-300"
                      : "border border-emerald-400/70 bg-slate-900 text-emerald-300 hover:bg-emerald-400 hover:text-slate-950"
                  }`}
                >
                  {isAdopted ? "Choice Adopted in Simulation ✓" : "Simulate Adopting This Choice"}
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
