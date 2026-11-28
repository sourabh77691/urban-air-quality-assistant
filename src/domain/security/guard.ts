import { z } from "zod";
import type { HouseholdInput } from "../types";

const INJECTION_PATTERNS: readonly RegExp[] = [
  /ignore\s+(all\s+)?previous\s+instructions/gi,
  /disregard\s+(all\s+)?prior\s+rules/gi,
  /system\s*:/gi,
  /assistant\s*:/gi,
  /user\s*:/gi,
  /###+/g,
  /<\/?[^>]+(>|$)/g,
  /[\u0000-\u001F\u007F]/g
];

/**
 * Strips HTML tags, ASCII control characters, and prompt-injection delimiters
 * while preserving safe alphanumeric, punctuation, and regional place names.
 */
export function sanitizeUserText(raw: string, maxLength = 160): string {
  let cleaned = raw;
  for (const pattern of INJECTION_PATTERNS) {
    cleaned = cleaned.replace(pattern, " ");
  }
  return cleaned.replace(/\s+/g, " ").trim().slice(0, maxLength);
}

/**
 * Verifies that a base64-encoded image matches genuine binary magic bytes
 * for JPEG, PNG, or WebP and stays within safe decoded memory bounds.
 */
export function hasValidImageMagicBytes(
  base64: string,
  mimeType: "image/jpeg" | "image/png" | "image/webp"
): boolean {
  try {
    const clean = base64.replace(/\s+/g, "");
    const decoded = Buffer.from(clean, "base64");
    if (decoded.length < 16 || decoded.length > 3_400_000) {
      return false;
    }
    if (mimeType === "image/jpeg") {
      return decoded[0] === 0xff && decoded[1] === 0xd8 && decoded[2] === 0xff;
    }
    if (mimeType === "image/png") {
      return (
        decoded[0] === 0x89 &&
        decoded[1] === 0x50 &&
        decoded[2] === 0x4e &&
        decoded[3] === 0x47
      );
    }
    return (
      decoded.subarray(0, 4).toString("ascii") === "RIFF" &&
      decoded.subarray(8, 12).toString("ascii") === "WEBP"
    );
  } catch {
    return false;
  }
}

const FamilyMemberSchema = z
  .object({
    id: z.string().min(1).max(40),
    name: z
      .string()
      .min(1)
      .max(50)
      .transform((val) => sanitizeUserText(val, 50)),
    group: z.enum([
      "infant_toddler",
      "pregnant",
      "asthmatic_elderly",
      "outdoor_commuter",
      "general_adult"
    ]),
    outdoorHours: z.number().min(0).max(18),
    indoorHours: z.number().min(1).max(24)
  })
  .refine((m) => m.outdoorHours + m.indoorHours <= 24.01, {
    message: "Combined outdoor and indoor hours cannot exceed 24 hours per day."
  });

export const HouseholdInputSchema = z.object({
  location: z
    .string()
    .min(2, { message: "Location must be at least 2 characters" })
    .max(100)
    .transform((val) => sanitizeUserText(val, 100))
    .refine((val) => val.length >= 2, { message: "Location contains invalid characters" }),
  roomVolumeM3: z.number().min(15).max(1500),
  windowSealingGrade: z.enum(["leaky", "standard", "weatherstripped"]),
  cookingFuel: z.enum([
    "induction_electric",
    "lpg_gas_vented",
    "lpg_gas_unvented",
    "solid_biomass"
  ]),
  filtration: z.enum([
    "none",
    "diy_corsi_rosenthal",
    "hepa_h13_single",
    "hepa_h13_multi"
  ]),
  commuteMode: z.enum([
    "walk_cycle_peak_road",
    "walk_cycle_green_corridor",
    "two_wheeler_open",
    "car_recirculate_ac",
    "metro_filtered",
    "remote_work"
  ]),
  family: z.array(FamilyMemberSchema).min(1).max(12),
  lifestyleNotes: z
    .string()
    .max(240)
    .optional()
    .transform((val) => (val ? sanitizeUserText(val, 240) : undefined))
});

export const VisionAuditRequestSchema = z
  .object({
    imageBase64: z
      .string()
      .min(32)
      .max(4_500_000)
      .refine((val) => /^[A-Za-z0-9+/=]+$/.test(val), {
        message: "Invalid base64 image payload"
      }),
    mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]),
    contextNote: z
      .string()
      .max(180)
      .optional()
      .transform((val) => (val ? sanitizeUserText(val, 180) : undefined))
  })
  .refine((data) => hasValidImageMagicBytes(data.imageBase64, data.mimeType), {
    message: "Image binary signature does not match declared MIME type or exceeds size limit."
  });

export function validateHouseholdInput(payload: unknown): HouseholdInput {
  return HouseholdInputSchema.parse(payload);
}

/**
 * Bounded in-memory sliding-window rate limiter with automatic stale-client eviction
 * to prevent memory exhaustion under distributed request bursts.
 */
export class SlidingWindowRateLimiter {
  private readonly timestamps = new Map<string, number[]>();

  constructor(
    private readonly maxRequests: number,
    private readonly windowMs: number,
    private readonly maxTrackedClients = 2048
  ) {}

  public check(clientKey: string, nowMs = Date.now()): { allowed: boolean; retryAfterSec: number } {
    const windowStart = nowMs - this.windowMs;
    const existing = this.timestamps.get(clientKey) ?? [];
    const recent = existing.filter((ts) => ts > windowStart);

    if (recent.length >= this.maxRequests) {
      const oldest = recent[0] ?? nowMs;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + this.windowMs - nowMs) / 1000));
      this.timestamps.set(clientKey, recent);
      return { allowed: false, retryAfterSec };
    }

    if (!this.timestamps.has(clientKey) && this.timestamps.size >= this.maxTrackedClients) {
      const oldestKey = this.timestamps.keys().next().value;
      if (oldestKey !== undefined) {
        this.timestamps.delete(oldestKey);
      }
    }

    recent.push(nowMs);
    this.timestamps.set(clientKey, recent);
    return { allowed: true, retryAfterSec: 0 };
  }
}
