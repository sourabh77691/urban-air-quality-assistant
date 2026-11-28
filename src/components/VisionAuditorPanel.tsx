"use client";

import { useState } from "react";
import type { VisionAuditResult } from "@/domain/types";

const SAMPLE_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAADklEQVQI12P4//8/AwAI/AL+X279MgAAAABJRU5ErkJggg==";

export function VisionAuditorPanel() {
  const [contextNote, setContextNote] = useState("Living room sliding window gap during winter smog");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [auditResult, setAuditResult] = useState<VisionAuditResult | null>(null);

  async function submitImagePayload(
    imageBase64: string,
    mimeType: "image/jpeg" | "image/png" | "image/webp"
  ) {
    setLoading(true);
    setErrorMsg(null);
    try {
      const response = await fetch("/api/vision-audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageBase64,
          mimeType,
          ...(contextNote.trim() ? { contextNote: contextNote.trim() } : {})
        })
      });

      const data = (await response.json()) as {
        readonly result?: VisionAuditResult;
        readonly error?: string;
      };

      if (!response.ok || !data.result) {
        throw new Error(data.error ?? "Vision audit request failed.");
      }

      setAuditResult(data.result);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Unable to analyze uploaded image.");
    } finally {
      setLoading(false);
    }
  }

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    const allowedTypes = ["image/jpeg", "image/png", "image/webp"] as const;
    const matchedMime = allowedTypes.find((t) => t === file.type);
    if (!matchedMime) {
      setErrorMsg("Please upload a JPEG, PNG, or WebP photo.");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const resultStr = reader.result as string;
      const base64Data = resultStr.slice(resultStr.indexOf(",") + 1);
      if (base64Data.length < 64) {
        setErrorMsg("Image file appears empty or corrupted.");
        return;
      }
      void submitImagePayload(base64Data, matchedMime);
    };
    reader.readAsDataURL(file);
  }

  return (
    <section
      aria-labelledby="vision-auditor-heading"
      aria-busy={loading}
      className="rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-lg"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="vision-auditor-heading" className="text-xl font-bold text-slate-50">
            Multimodal IAQ Optical Auditor (Gemini 2.5 Flash)
          </h2>
          <p className="mt-1 text-sm text-slate-200">
            Upload a photo of a window frame gap, kitchen stove hood, or HEPA filter to diagnose air-leak
            penalties and get immediate zero-cost IAQ fixes.
          </p>
        </div>
        <span className="rounded-full border border-sky-400/50 bg-slate-950 px-3 py-1 text-xs font-bold text-sky-300">
          Multimodal Vision
        </span>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div>
          <label htmlFor="vision-context-input" className="block text-sm font-semibold text-slate-100">
            Inspection Context Note
          </label>
          <input
            id="vision-context-input"
            type="text"
            value={contextNote}
            onChange={(e) => setContextNote(e.target.value)}
            maxLength={180}
            className="mt-1.5 w-full rounded-xl border border-slate-600 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-50 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400"
            placeholder="e.g., Balcony sliding door gap or purifier HEPA mesh"
          />
        </div>

        <div>
          <label htmlFor="vision-file-upload" className="block text-sm font-semibold text-slate-100">
            Upload Window / Stove / Filter Photo (JPEG, PNG, WebP)
          </label>
          <input
            id="vision-file-upload"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileChange}
            disabled={loading}
            className="mt-1.5 block w-full rounded-xl border border-slate-600 bg-slate-950 px-3 py-2 text-sm text-slate-100 file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-400 file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-slate-950 hover:file:bg-emerald-300 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400"
          />
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => void submitImagePayload(SAMPLE_PNG_BASE64, "image/png")}
          disabled={loading}
          className="rounded-xl border border-emerald-400 bg-slate-950 px-4 py-2 text-xs font-bold text-emerald-300 transition hover:bg-emerald-400 hover:text-slate-950 focus:outline-none focus:ring-2 focus:ring-emerald-400 disabled:opacity-50"
        >
          {loading ? "Analyzing Envelope Physics..." : "Run Sample Window-Gap Audit"}
        </button>
      </div>

      <p aria-live="polite" className="sr-only">
        {auditResult ? `Audit complete: ${auditResult.detectedSubject.replace(/_/g, " ")} at ${auditResult.leakOrSaturationPercent}% severity.` : ""}
      </p>

      {errorMsg ? (
        <p role="alert" className="mt-3 rounded-xl border border-rose-400 bg-slate-950 p-3 text-sm font-semibold text-rose-300">
          {errorMsg}
        </p>
      ) : null}

      {auditResult ? (
        <div className="mt-5 rounded-xl border border-slate-700 bg-slate-950 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-slate-200">
                Detected Subject:{" "}
              </span>
              <span className="text-sm font-bold text-emerald-300">
                {auditResult.detectedSubject.replace(/_/g, " ")}
              </span>
            </div>
            <div className="flex items-center gap-3 text-xs font-bold">
              <span className="rounded-lg bg-amber-400/20 px-2.5 py-1 text-amber-300">
                Leak / Saturation: {auditResult.leakOrSaturationPercent}%
              </span>
              <span className="rounded-lg bg-rose-400/20 px-2.5 py-1 text-rose-300">
                ACH Penalty: +{auditResult.estimatedAchPenalty} hr⁻¹
              </span>
              <span className="rounded-lg bg-emerald-400/20 px-2.5 py-1 text-emerald-300">
                Est. PM2.5 Drop: -{auditResult.estimatedPm25ReductionPercent}%
              </span>
            </div>
          </div>

          <h3 className="mt-3 text-sm font-bold text-slate-100">
            Immediate Zero-Cost IAQ Hacks:
          </h3>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-slate-100">
            {auditResult.zeroCostHacks.map((hack, idx) => (
              <li key={`hack-${idx}`}>{hack}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
