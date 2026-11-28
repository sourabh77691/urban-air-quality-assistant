import type { CommuteMode, EnvironmentalTelemetry } from "@/domain/types";

interface SpatialMicroClimateMapProps {
  readonly telemetry: EnvironmentalTelemetry;
  readonly commuteMode: CommuteMode;
}

export function SpatialMicroClimateMap({
  telemetry,
  commuteMode
}: SpatialMicroClimateMapProps) {
  const arterialPm25 = Math.round(telemetry.pm25UgM3 * 1.24);
  const residentialPm25 = Math.round(telemetry.pm25UgM3);
  const parkBufferPm25 = Math.round(telemetry.pm25UgM3 * 0.78);
  const routeExposure =
    commuteMode === "walk_cycle_peak_road" || commuteMode === "two_wheeler_open"
      ? arterialPm25
      : commuteMode === "walk_cycle_green_corridor"
        ? parkBufferPm25
        : Math.round(telemetry.pm25UgM3 * 0.62);

  return (
    <section
      aria-labelledby="spatial-map-heading"
      className="rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-lg"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="spatial-map-heading" className="text-xl font-bold text-slate-50">
            Hyperlocal Spatial Micro-Climate &amp; Exposure Corridor Map
          </h2>
          <p className="mt-1 text-sm text-slate-200">
            Geocoded urban dispersion profile for {telemetry.locationLabel} (
            {telemetry.latitude.toFixed(3)}°N, {telemetry.longitude.toFixed(3)}°E) comparing
            arterial traffic plumes vs. vegetative park buffers.
          </p>
        </div>
        <span className="rounded-xl border border-sky-400/50 bg-slate-950 px-3.5 py-2 text-xs font-bold text-sky-300">
          Active Commute Exposure: ~{routeExposure} μg/m³
        </span>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <svg
            viewBox="0 0 640 240"
            role="img"
            aria-label={`Spatial pollution dispersion map for ${telemetry.locationLabel}: Arterial corridor ${arterialPm25} micrograms per cubic meter, Residential home zone ${residentialPm25}, Green park corridor ${parkBufferPm25}.`}
            className="h-60 w-full rounded-xl border border-slate-800 bg-slate-950"
          >
            {/* Grid lines */}
            <g stroke="#1e293b" strokeWidth="1">
              <line x1="0" y1="60" x2="640" y2="60" />
              <line x1="0" y1="120" x2="640" y2="120" />
              <line x1="0" y1="180" x2="640" y2="180" />
              <line x1="160" y1="0" x2="160" y2="240" />
              <line x1="320" y1="0" x2="320" y2="240" />
              <line x1="480" y1="0" x2="480" y2="240" />
            </g>

            {/* Green Park Buffer Zone */}
            <rect x="380" y="24" width="230" height="84" rx="14" fill="#064e3b" opacity="0.55" stroke="#10b981" strokeWidth="1.5" />
            <text x="495" y="56" textAnchor="middle" fill="#6ee7b7" fontSize="12" fontWeight="700">
              Vegetative Park Buffer
            </text>
            <text x="495" y="76" textAnchor="middle" fill="#ecfdf5" fontSize="14" fontWeight="800">
              {parkBufferPm25} μg/m³ (-22%)
            </text>

            {/* Arterial Traffic Corridor */}
            <path d="M 30 205 Q 260 185 610 198" stroke="#fb7185" strokeWidth="14" strokeLinecap="round" fill="none" opacity="0.35" />
            <path d="M 30 205 Q 260 185 610 198" stroke="#f43f5e" strokeWidth="3" strokeDasharray="8 6" fill="none" />
            <text x="190" y="176" textAnchor="middle" fill="#fda4af" fontSize="12" fontWeight="700">
              Arterial Traffic Plume: {arterialPm25} μg/m³
            </text>

            {/* Geocoded Household Pin */}
            <circle cx="240" cy="96" r="34" fill="#38bdf8" opacity="0.16" />
            <circle cx="240" cy="96" r="10" fill="#38bdf8" stroke="#020617" strokeWidth="2.5" />
            <text x="240" y="72" textAnchor="middle" fill="#f8fafc" fontSize="12" fontWeight="800">
              Home Twin ({residentialPm25} μg/m³)
            </text>

            {/* Wind & Inversion Vector */}
            <line x1="46" y1="36" x2="128" y2="36" stroke="#fbbf24" strokeWidth="2.5" />
            <polygon points="128,31 138,36 128,41" fill="#fbbf24" />
            <text x="46" y="24" fill="#fde68a" fontSize="11" fontWeight="700">
              Wind {telemetry.windSpeedKmh} km/h • Lid {telemetry.boundaryLayerMeters}m
            </text>
          </svg>
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-950 p-4 text-xs">
          <div>
            <h3 className="font-bold uppercase tracking-wider text-emerald-300">
              Micro-Zone Exposure Guide
            </h3>
            <ul className="mt-3 space-y-2.5 text-slate-100">
              <li>
                <strong className="text-rose-300">Arterial Road ({arterialPm25} μg/m³):</strong>{" "}
                +24% diesel soot &amp; brake-wear spike during rush hours.
              </li>
              <li>
                <strong className="text-sky-300">Residential Zone ({residentialPm25} μg/m³):</strong>{" "}
                Baseline neighborhood boundary-layer concentration.
              </li>
              <li>
                <strong className="text-emerald-300">Green Corridor ({parkBufferPm25} μg/m³):</strong>{" "}
                Tree canopy deposition lowers particulate load by ~22%.
              </li>
            </ul>
          </div>
          <p className="mt-4 border-t border-slate-800 pt-3 text-slate-200">
            Coordinates: {telemetry.latitude.toFixed(4)}, {telemetry.longitude.toFixed(4)}
          </p>
        </div>
      </div>
    </section>
  );
}
