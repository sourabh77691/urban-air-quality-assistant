import type {
  CommuteMode,
  CookingFuel,
  FamilyMemberProfile,
  FiltrationSetup,
  VulnerabilityGroup,
  WindowSealingGrade
} from "@/domain/types";

interface HouseholdTwinFormProps {
  readonly location: string;
  readonly onLocationChange: (val: string) => void;
  readonly roomVolumeM3: number;
  readonly onRoomVolumeChange: (val: number) => void;
  readonly windowSealingGrade: WindowSealingGrade;
  readonly onWindowSealingChange: (val: WindowSealingGrade) => void;
  readonly cookingFuel: CookingFuel;
  readonly onCookingFuelChange: (val: CookingFuel) => void;
  readonly filtration: FiltrationSetup;
  readonly onFiltrationChange: (val: FiltrationSetup) => void;
  readonly commuteMode: CommuteMode;
  readonly onCommuteModeChange: (val: CommuteMode) => void;
  readonly lifestyleNotes: string;
  readonly onLifestyleNotesChange: (val: string) => void;
  readonly family: readonly FamilyMemberProfile[];
  readonly onAddMember: () => void;
  readonly onRemoveMember: (id: string) => void;
  readonly onUpdateMember: (
    id: string,
    patch: Partial<Pick<FamilyMemberProfile, "name" | "group" | "outdoorHours">>
  ) => void;
  readonly loading: boolean;
  readonly errorMsg: string | null;
  readonly onSubmit: (event: React.FormEvent<HTMLFormElement>) => void;
}

export function HouseholdTwinForm(props: HouseholdTwinFormProps) {
  return (
    <section
      id="household-twin-form"
      aria-labelledby="twin-config-heading"
      aria-busy={props.loading}
      className="rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-lg"
    >
      <h2 id="twin-config-heading" className="text-xl font-bold text-slate-50">
        Configure Household Envelope, Lifestyle &amp; Family Roster
      </h2>
      <p className="mt-1 text-sm text-slate-200">
        Customize your city, building airtightness, cooking fuel, filtration, and household
        vulnerability profiles to recalculate personalized inhaled bio-dosage and causal plans.
      </p>

      <form onSubmit={props.onSubmit} className="mt-5 space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label htmlFor="location-input" className="block text-sm font-semibold text-slate-100">
              City or Neighborhood
            </label>
            <input
              id="location-input"
              autoComplete="address-level2"
              type="text"
              value={props.location}
              onChange={(e) => props.onLocationChange(e.target.value)}
              aria-describedby="location-hint"
              required
              minLength={2}
              maxLength={100}
              className="mt-1.5 w-full rounded-xl border border-slate-600 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-50 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400"
            />
            <span id="location-hint" className="sr-only">
              Enter a neighborhood or city name for hyperlocal AQI geocoding.
            </span>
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
              value={props.roomVolumeM3}
              onChange={(e) => props.onRoomVolumeChange(Number(e.target.value) || 45)}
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
              value={props.windowSealingGrade}
              onChange={(e) => props.onWindowSealingChange(e.target.value as WindowSealingGrade)}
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
              value={props.cookingFuel}
              onChange={(e) => props.onCookingFuelChange(e.target.value as CookingFuel)}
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
              value={props.filtration}
              onChange={(e) => props.onFiltrationChange(e.target.value as FiltrationSetup)}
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
              value={props.commuteMode}
              onChange={(e) => props.onCommuteModeChange(e.target.value as CommuteMode)}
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
            value={props.lifestyleNotes}
            onChange={(e) => props.onLifestyleNotesChange(e.target.value)}
            placeholder="e.g., Morning school drop-off at 08:00, elderly parent with asthma, ground-floor apartment"
            className="mt-1.5 w-full rounded-xl border border-slate-600 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-50 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400"
          />
        </div>

        {/* Family Roster Editor */}
        <div className="rounded-xl border border-slate-700 bg-slate-950 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-100">
              Family Vulnerability &amp; Exposure Roster ({props.family.length} Members)
            </h3>
            <button
              type="button"
              onClick={props.onAddMember}
              className="rounded-lg border border-emerald-400 px-3 py-1.5 text-xs font-bold text-emerald-300 hover:bg-emerald-400 hover:text-slate-950 focus:outline-none focus:ring-2 focus:ring-emerald-400"
            >
              + Add Family Member
            </button>
          </div>

          <div className="mt-3 space-y-3">
            {props.family.map((member) => (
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
                    onChange={(e) => props.onUpdateMember(member.id, { name: e.target.value })}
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
                      props.onUpdateMember(member.id, {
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
                      props.onUpdateMember(member.id, {
                        outdoorHours: Number(e.target.value)
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-600 bg-slate-950 px-3 py-2 text-sm text-slate-50 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => props.onRemoveMember(member.id)}
                    disabled={props.family.length <= 1}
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

        {props.errorMsg ? (
          <p
            role="alert"
            className="rounded-xl border border-rose-400 bg-slate-950 p-3 text-sm font-semibold text-rose-300"
          >
            {props.errorMsg}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="text-xs text-slate-200">
            All calculations use a single-zone mass-balance box model + Berkeley Earth PM2.5 equivalence.
          </p>
          <button
            type="submit"
            disabled={props.loading}
            className="rounded-xl bg-emerald-400 px-6 py-3 text-sm font-extrabold text-slate-950 shadow-md transition hover:bg-emerald-300 focus:outline-none focus:ring-2 focus:ring-white disabled:opacity-50"
          >
            {props.loading ? "Synthesizing Aero-Twin Plan..." : "Generate Quantified Action Plan"}
          </button>
        </div>
      </form>
    </section>
  );
}
