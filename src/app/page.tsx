import {
  buildDeterministicCausalInterventions,
  computeFamilyBioDosage,
  simulate24HourTwin
} from "@/domain/physics/aeroTwin";
import type { HouseholdInput } from "@/domain/types";
import { getEnvironmentalTelemetry } from "@/services/environment/telemetry";
import { UrbanAirDashboard } from "@/components/UrbanAirDashboard";

const DEFAULT_HOUSEHOLD: HouseholdInput = {
  location: "New Delhi",
  roomVolumeM3: 68,
  windowSealingGrade: "standard",
  cookingFuel: "lpg_gas_unvented",
  filtration: "none",
  commuteMode: "two_wheeler_open",
  lifestyleNotes: "Morning school run at 08:00; elderly grandparent at home all day",
  family: [
    {
      id: "member-1",
      name: "Aarav (Child)",
      group: "infant_toddler",
      outdoorHours: 2,
      indoorHours: 22
    },
    {
      id: "member-2",
      name: "Meera (Commuter)",
      group: "outdoor_commuter",
      outdoorHours: 4.5,
      indoorHours: 19.5
    },
    {
      id: "member-3",
      name: "Dadi (Senior)",
      group: "asthmatic_elderly",
      outdoorHours: 1,
      indoorHours: 23
    }
  ]
};

export default async function HomePage() {
  const telemetry = await getEnvironmentalTelemetry(DEFAULT_HOUSEHOLD.location);
  const hourlyCurve = simulate24HourTwin(telemetry, DEFAULT_HOUSEHOLD);
  const familyDosages = computeFamilyBioDosage(hourlyCurve, DEFAULT_HOUSEHOLD);
  const interventions = buildDeterministicCausalInterventions(telemetry, DEFAULT_HOUSEHOLD);

  return (
    <UrbanAirDashboard
      initial={{
        input: DEFAULT_HOUSEHOLD,
        telemetry,
        hourlyCurve,
        familyDosages,
        interventions
      }}
    />
  );
}
