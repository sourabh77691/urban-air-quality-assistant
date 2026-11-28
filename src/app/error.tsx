"use client";

export default function GlobalError({
  error,
  reset
}: {
  readonly error: Error;
  readonly reset: () => void;
}) {
  return (
    <main
      role="alert"
      className="mx-auto flex min-h-screen max-w-2xl flex-col items-start justify-center gap-4 px-6 py-12"
    >
      <span className="rounded-lg bg-rose-400 px-3 py-1 text-xs font-extrabold uppercase text-slate-950">
        Recovery Boundary
      </span>
      <h1 className="text-2xl font-extrabold text-slate-50">
        Aero-Twin Encountered an Unexpected State
      </h1>
      <p className="text-sm text-slate-200">{error.message}</p>
      <button
        type="button"
        onClick={reset}
        className="rounded-xl bg-emerald-400 px-5 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-emerald-300 focus:outline-none focus:ring-2 focus:ring-white"
      >
        Reload Digital Twin
      </button>
    </main>
  );
}
