"use client";

import { useState } from "react";
import type {
  CommuteMode,
  CookingFuel,
  EnvironmentalTelemetry,
  FiltrationSetup
} from "@/domain/types";
import type { AssistantChatReply } from "@/services/genai/assistantChat";

interface ChatTurn {
  readonly id: string;
  readonly question: string;
  readonly reply: AssistantChatReply;
}

interface SmogAssistantChatProps {
  readonly telemetry: EnvironmentalTelemetry;
  readonly commuteMode: CommuteMode;
  readonly cookingFuel: CookingFuel;
  readonly filtration: FiltrationSetup;
}

const QUICK_PROMPTS: readonly string[] = [
  "When is the safest time today for an outdoor walk or school run?",
  "How can I cut indoor PM2.5 tonight without buying a new purifier?",
  "Compare my current commute exposure vs. taking the filtered metro."
];

export function SmogAssistantChat({
  telemetry,
  commuteMode,
  cookingFuel,
  filtration
}: SmogAssistantChatProps) {
  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState<readonly ChatTurn[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function submitQuestion(promptText: string) {
    const trimmed = promptText.trim();
    if (trimmed.length < 3) {
      setErrorMsg("Enter at least 3 characters to ask the air quality assistant.");
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const response = await fetch("/api/assistant-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: trimmed,
          locationLabel: telemetry.locationLabel,
          pm25UgM3: telemetry.pm25UgM3,
          inversionSeverity: telemetry.inversionSeverity,
          commuteMode,
          cookingFuel,
          filtration
        })
      });

      const data = (await response.json()) as {
        readonly reply?: AssistantChatReply;
        readonly error?: string;
      };

      if (!response.ok || !data.reply) {
        throw new Error(data.error ?? "Assistant could not generate a response.");
      }

      setTurns((prev) => [
        ...prev,
        { id: `turn-${Date.now()}-${prev.length}`, question: trimmed, reply: data.reply! }
      ]);
      setQuestion("");
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Unable to reach assistant.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section
      id="ai-assistant-section"
      aria-labelledby="ai-assistant-heading"
      aria-busy={loading}
      className="rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-lg"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="ai-assistant-heading" className="text-xl font-bold text-slate-50">
            Conversational GenAI Smog &amp; IAQ Advisor (Gemini 2.5 Flash)
          </h2>
          <p className="mt-1 text-sm text-slate-200">
            Ask tailored questions about your family&apos;s daily schedule, indoor air hacks, or
            low-emission alternatives in {telemetry.locationLabel}.
          </p>
        </div>
        <span className="rounded-full border border-emerald-400/50 bg-slate-950 px-3 py-1 text-xs font-bold text-emerald-300">
          Context-Grounded Chat
        </span>
      </div>

      {/* Quick Starter Prompts */}
      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Suggested smog questions">
        {QUICK_PROMPTS.map((sample) => (
          <button
            key={sample}
            type="button"
            disabled={loading}
            onClick={() => void submitQuestion(sample)}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-left text-xs font-semibold text-slate-100 hover:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400 disabled:opacity-50"
          >
            {sample}
          </button>
        ))}
      </div>

      {/* Conversation History Log */}
      {turns.length > 0 ? (
        <div
          role="log"
          aria-live="polite"
          aria-label="Assistant conversation history"
          className="mt-5 space-y-4"
        >
          {turns.map((turn) => (
            <article
              key={turn.id}
              className="rounded-xl border border-slate-700 bg-slate-950 p-4"
            >
              <p className="text-xs font-bold uppercase tracking-wider text-sky-300">
                Your Question: {turn.question}
              </p>
              <p className="mt-2 text-sm leading-relaxed text-slate-100">{turn.reply.answer}</p>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-3">
                <ul className="list-disc space-y-1 pl-5 text-xs text-slate-200">
                  {turn.reply.actionableTakeaways.map((tip, i) => (
                    <li key={`${turn.id}-tip-${i}`}>{tip}</li>
                  ))}
                </ul>
                <span className="rounded-lg bg-emerald-400/20 px-2.5 py-1 text-xs font-extrabold text-emerald-300">
                  {turn.reply.quantifiedImpactBadge}
                </span>
              </div>
            </article>
          ))}
        </div>
      ) : null}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submitQuestion(question);
        }}
        className="mt-5 flex flex-col gap-3 sm:flex-row"
      >
        <label htmlFor="assistant-question-input" className="sr-only">
          Ask a custom air quality or daily routine question
        </label>
        <input
          id="assistant-question-input"
          type="text"
          maxLength={300}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about school timings, window sealing, cooking ventilation, or commute swaps..."
          className="flex-1 rounded-xl border border-slate-600 bg-slate-950 px-4 py-2.5 text-sm text-slate-50 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400"
        />
        <button
          type="submit"
          disabled={loading}
          className="rounded-xl bg-emerald-400 px-5 py-2.5 text-sm font-extrabold text-slate-950 transition hover:bg-emerald-300 focus:outline-none focus:ring-2 focus:ring-white disabled:opacity-50"
        >
          {loading ? "Analyzing..." : "Ask Assistant"}
        </button>
      </form>

      {errorMsg ? (
        <p
          role="alert"
          className="mt-3 rounded-xl border border-rose-400 bg-slate-950 p-3 text-sm font-semibold text-rose-300"
        >
          {errorMsg}
        </p>
      ) : null}
    </section>
  );
}
