import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { GET as getCommunity, POST as postCommunity } from "@/app/api/community/route";
import { GET as getEnvironment } from "@/app/api/environment/route";
import { POST as postGeneratePlan } from "@/app/api/generate-plan/route";
import { POST as postVisionAudit } from "@/app/api/vision-audit/route";

describe("Hardened Next.js API Routes", () => {
  it("handles GET /api/environment with validation", async () => {
    vi.stubEnv("GOOGLE_MAPS_API_KEY", "");
    const validReq = new NextRequest("http://localhost:3000/api/environment?location=New%20Delhi");
    const validRes = await getEnvironment(validReq);
    expect(validRes.status).toBe(200);
    const validJson = (await validRes.json()) as { telemetry: { pm25UgM3: number } };
    expect(validJson.telemetry.pm25UgM3).toBeGreaterThan(0);

    const badReq = new NextRequest("http://localhost:3000/api/environment?location=x");
    const badRes = await getEnvironment(badReq);
    expect(badRes.status).toBe(400);
  });

  it("handles POST /api/generate-plan and rejects malformed or invalid payloads", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    vi.stubEnv("GOOGLE_MAPS_API_KEY", "");

    const payload = {
      location: "New Delhi",
      roomVolumeM3: 70,
      windowSealingGrade: "standard",
      cookingFuel: "lpg_gas_vented",
      filtration: "diy_corsi_rosenthal",
      commuteMode: "metro_filtered",
      family: [
        { id: "p1", name: "Rohan", group: "general_adult", outdoorHours: 2, indoorHours: 22 }
      ]
    };

    const req = new NextRequest("http://localhost:3000/api/generate-plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const res = await postGeneratePlan(req);
    expect(res.status).toBe(200);

    const data = (await res.json()) as {
      interventions: unknown[];
      familyDosages: unknown[];
    };
    expect(data.interventions).toHaveLength(3);
    expect(data.familyDosages).toHaveLength(1);

    const invalidReq = new NextRequest("http://localhost:3000/api/generate-plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ location: "A", roomVolumeM3: -10 })
    });
    const invalidRes = await postGeneratePlan(invalidReq);
    expect(invalidRes.status).toBe(400);
  });

  it("handles POST /api/vision-audit and GET/POST /api/community", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");

    const visionReq = new NextRequest("http://localhost:3000/api/vision-audit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        imageBase64: "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=",
        mimeType: "image/jpeg",
        contextNote: "Gas stove without exhaust"
      })
    });
    const visionRes = await postVisionAudit(visionReq);
    expect(visionRes.status).toBe(200);

    const listRes = await getCommunity();
    expect(listRes.status).toBe(200);

    const createReq = new NextRequest("http://localhost:3000/api/community", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        neighborhood: "Sector 11 Rohini",
        category: "carpool_pool",
        title: "Morning Metro Feeder EV Pool",
        schedule: "Weekdays 08:00",
        estimatedCo2SavedKg: 16
      })
    });
    const createRes = await postCommunity(createReq);
    expect(createRes.status).toBe(201);
  });
});
