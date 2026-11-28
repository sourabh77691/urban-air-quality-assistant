import type { MemberBioDosage } from "@/domain/types";

interface FamilyBioDosageTableProps {
  readonly familyDosages: readonly MemberBioDosage[];
  readonly adoptedReductionRatio: number;
  readonly adoptedCount: number;
}

export function FamilyBioDosageTable({
  familyDosages,
  adoptedReductionRatio,
  adoptedCount
}: FamilyBioDosageTableProps) {
  const attenuation = Math.max(0.25, 1 - adoptedReductionRatio);

  return (
    <section
      id="bio-dosage-section"
      aria-labelledby="bio-dosage-heading"
      className="rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-lg"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="bio-dosage-heading" className="text-xl font-bold text-slate-50">
            Family Inhaled Bio-Dosage &amp; Cigarette-Equivalence Matrix
          </h2>
          <p className="mt-1 text-sm text-slate-200">
            Personalized daily particulate dose weighted by minute-ventilation physiology, outdoor
            transit exposure, and indoor infiltration attenuation.
          </p>
        </div>
        {adoptedCount > 0 ? (
          <span className="rounded-xl border border-emerald-400 bg-emerald-400/15 px-3.5 py-2 text-xs font-extrabold text-emerald-300">
            Simulating {adoptedCount} Adopted Choice(s) (-{Math.round(adoptedReductionRatio * 100)}% Dose)
          </span>
        ) : null}
      </div>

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
            {familyDosages.map((dosage) => {
              const simPm25 = Math.round(dosage.effectiveAvgExposureUgM3 * attenuation * 10) / 10;
              const simCigs = Math.round(dosage.cigaretteEquivalence * attenuation * 100) / 100;

              return (
                <tr key={dosage.memberId} className="text-slate-100">
                  <td className="py-3.5 pr-4 font-bold text-slate-50">{dosage.memberName}</td>
                  <td className="py-3.5 pr-4 capitalize">
                    {dosage.group.replace(/_/g, " ")}
                  </td>
                  <td className="py-3.5 pr-4 font-semibold text-amber-300">
                    {adoptedCount > 0 ? (
                      <span>
                        <span className="line-through opacity-60">{dosage.effectiveAvgExposureUgM3}</span>{" "}
                        <span className="text-emerald-300">→ {simPm25} μg/m³</span>
                      </span>
                    ) : (
                      `${dosage.effectiveAvgExposureUgM3} μg/m³`
                    )}
                  </td>
                  <td className="py-3.5 pr-4 font-bold text-slate-50">
                    {Math.round(dosage.inhaledPm25UgDay * attenuation)} μg/day
                  </td>
                  <td className="py-3.5 pr-4 font-semibold text-rose-300">
                    {adoptedCount > 0 ? (
                      <span>
                        <span className="line-through opacity-60">{dosage.cigaretteEquivalence}</span>{" "}
                        <span className="text-emerald-300">→ {simCigs} / day</span>
                      </span>
                    ) : (
                      `${dosage.cigaretteEquivalence} / day`
                    )}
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
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
