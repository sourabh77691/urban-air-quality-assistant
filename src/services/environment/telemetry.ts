import type { EnvironmentalTelemetry } from "@/domain/types";

interface CityBaseline {
  readonly label: string;
  readonly latitude: number;
  readonly longitude: number;
  readonly pm25UgM3: number;
  readonly pm10UgM3: number;
  readonly no2Ppb: number;
  readonly o3Ppb: number;
  readonly temperatureC: number;
  readonly windSpeedKmh: number;
  readonly boundaryLayerMeters: number;
}

const KNOWN_WINTER_CITIES: Record<string, CityBaseline> = {
  delhi: {
    label: "New Delhi, IN",
    latitude: 28.6139,
    longitude: 77.209,
    pm25UgM3: 248,
    pm10UgM3: 392,
    no2Ppb: 68,
    o3Ppb: 34,
    temperatureC: 11.5,
    windSpeedKmh: 4.2,
    boundaryLayerMeters: 210
  },
  "new delhi": {
    label: "New Delhi, IN",
    latitude: 28.6139,
    longitude: 77.209,
    pm25UgM3: 248,
    pm10UgM3: 392,
    no2Ppb: 68,
    o3Ppb: 34,
    temperatureC: 11.5,
    windSpeedKmh: 4.2,
    boundaryLayerMeters: 210
  },
  lahore: {
    label: "Lahore, PK",
    latitude: 31.5204,
    longitude: 74.3587,
    pm25UgM3: 265,
    pm10UgM3: 410,
    no2Ppb: 71,
    o3Ppb: 31,
    temperatureC: 10.8,
    windSpeedKmh: 3.8,
    boundaryLayerMeters: 195
  },
  beijing: {
    label: "Beijing, CN",
    latitude: 39.9042,
    longitude: 116.4074,
    pm25UgM3: 142,
    pm10UgM3: 218,
    no2Ppb: 54,
    o3Ppb: 29,
    temperatureC: 2.4,
    windSpeedKmh: 6.5,
    boundaryLayerMeters: 310
  },
  london: {
    label: "London, UK",
    latitude: 51.5072,
    longitude: -0.1276,
    pm25UgM3: 46,
    pm10UgM3: 74,
    no2Ppb: 38,
    o3Ppb: 26,
    temperatureC: 5.1,
    windSpeedKmh: 11.0,
    boundaryLayerMeters: 480
  }
};

function hashLocationSeed(location: string): number {
  let hash = 2166136261;
  for (let i = 0; i < location.length; i += 1) {
    hash ^= location.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

function buildDeterministicBaseline(location: string): CityBaseline {
  const normalized = location.trim().toLowerCase();
  const matched = KNOWN_WINTER_CITIES[normalized];
  if (matched) {
    return matched;
  }

  const seed = hashLocationSeed(normalized);
  const pm25UgM3 = 75 + (seed % 165);
  const pm10UgM3 = Math.round(pm25UgM3 * 1.58);
  const no2Ppb = 28 + (seed % 46);
  const o3Ppb = 22 + (seed % 24);
  const temperatureC = Math.round((3 + (seed % 140) / 10) * 10) / 10;
  const windSpeedKmh = Math.round((3.5 + (seed % 90) / 10) * 10) / 10;
  const boundaryLayerMeters = 200 + (seed % 320);

  return {
    label: location.trim(),
    latitude: 28.61 + ((seed % 200) - 100) / 1000,
    longitude: 77.2 + ((seed % 200) - 100) / 1000,
    pm25UgM3,
    pm10UgM3,
    no2Ppb,
    o3Ppb,
    temperatureC,
    windSpeedKmh,
    boundaryLayerMeters
  };
}

function classifyInversion(
  boundaryLayerMeters: number,
  windSpeedKmh: number
): EnvironmentalTelemetry["inversionSeverity"] {
  if (boundaryLayerMeters <= 260 && windSpeedKmh <= 6.5) {
    return "severe";
  }
  if (boundaryLayerMeters <= 420 || windSpeedKmh <= 10) {
    return "moderate";
  }
  return "none";
}

interface GeocodeApiResponse {
  readonly status?: string;
  readonly results?: ReadonlyArray<{
    readonly formatted_address?: string;
    readonly geometry?: {
      readonly location?: { readonly lat?: number; readonly lng?: number };
    };
  }>;
}

interface AirQualityApiResponse {
  readonly pollutants?: ReadonlyArray<{
    readonly code?: string;
    readonly concentration?: { readonly value?: number };
  }>;
}

export async function getEnvironmentalTelemetry(
  location: string
): Promise<EnvironmentalTelemetry> {
  const baseline = buildDeterministicBaseline(location);
  const mapsApiKey = process.env.GOOGLE_MAPS_API_KEY?.trim();

  if (!mapsApiKey) {
    return {
      locationLabel: baseline.label,
      latitude: baseline.latitude,
      longitude: baseline.longitude,
      pm25UgM3: baseline.pm25UgM3,
      pm10UgM3: baseline.pm10UgM3,
      no2Ppb: baseline.no2Ppb,
      o3Ppb: baseline.o3Ppb,
      temperatureC: baseline.temperatureC,
      windSpeedKmh: baseline.windSpeedKmh,
      boundaryLayerMeters: baseline.boundaryLayerMeters,
      inversionSeverity: classifyInversion(baseline.boundaryLayerMeters, baseline.windSpeedKmh),
      source: "deterministic_fallback",
      timestampIso: new Date().toISOString()
    };
  }

  try {
    const geoUrl = new URL("https://maps.googleapis.com/maps/api/geocode/json");
    geoUrl.searchParams.set("address", location);
    geoUrl.searchParams.set("key", mapsApiKey);

    const geoRes = await fetch(geoUrl.toString(), { signal: AbortSignal.timeout(4000) });
    if (!geoRes.ok) {
      throw new Error(`Geocode HTTP ${geoRes.status}`);
    }
    const geoData = (await geoRes.json()) as GeocodeApiResponse;
    const firstResult = geoData.results?.[0];
    const lat = firstResult?.geometry?.location?.lat ?? baseline.latitude;
    const lng = firstResult?.geometry?.location?.lng ?? baseline.longitude;
    const resolvedLabel = firstResult?.formatted_address ?? baseline.label;

    const aqRes = await fetch(
      `https://airquality.googleapis.com/v1/currentConditions:lookup?key=${encodeURIComponent(mapsApiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          location: { latitude: lat, longitude: lng },
          extraComputations: ["POLLUTANT_CONCENTRATION"]
        }),
        signal: AbortSignal.timeout(4000)
      }
    );

    if (!aqRes.ok) {
      throw new Error(`Air Quality HTTP ${aqRes.status}`);
    }

    const aqData = (await aqRes.json()) as AirQualityApiResponse;
    const findPollutant = (code: string, fallback: number): number => {
      const hit = aqData.pollutants?.find((p) => p.code?.toLowerCase() === code);
      const val = hit?.concentration?.value;
      return typeof val === "number" && Number.isFinite(val) ? Math.round(val * 10) / 10 : fallback;
    };

    const pm25UgM3 = findPollutant("pm25", baseline.pm25UgM3);
    const pm10UgM3 = findPollutant("pm10", baseline.pm10UgM3);
    const no2Ppb = findPollutant("no2", baseline.no2Ppb);
    const o3Ppb = findPollutant("o3", baseline.o3Ppb);

    return {
      locationLabel: resolvedLabel,
      latitude: lat,
      longitude: lng,
      pm25UgM3,
      pm10UgM3,
      no2Ppb,
      o3Ppb,
      temperatureC: baseline.temperatureC,
      windSpeedKmh: baseline.windSpeedKmh,
      boundaryLayerMeters: baseline.boundaryLayerMeters,
      inversionSeverity: classifyInversion(baseline.boundaryLayerMeters, baseline.windSpeedKmh),
      source: "live_api",
      timestampIso: new Date().toISOString()
    };
  } catch {
    return {
      locationLabel: baseline.label,
      latitude: baseline.latitude,
      longitude: baseline.longitude,
      pm25UgM3: baseline.pm25UgM3,
      pm10UgM3: baseline.pm10UgM3,
      no2Ppb: baseline.no2Ppb,
      o3Ppb: baseline.o3Ppb,
      temperatureC: baseline.temperatureC,
      windSpeedKmh: baseline.windSpeedKmh,
      boundaryLayerMeters: baseline.boundaryLayerMeters,
      inversionSeverity: classifyInversion(baseline.boundaryLayerMeters, baseline.windSpeedKmh),
      source: "deterministic_fallback",
      timestampIso: new Date().toISOString()
    };
  }
}
