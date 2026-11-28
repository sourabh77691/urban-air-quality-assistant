export default function Loading() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="mx-auto flex min-h-screen max-w-7xl flex-col justify-center gap-4 px-4 py-12 sm:px-6 lg:px-8"
    >
      <p className="text-sm font-bold uppercase tracking-widest text-emerald-300">
        Initializing Aero-Twin Atmospheric Model...
      </p>
      <div className="h-24 w-full animate-pulse rounded-2xl border border-slate-800 bg-slate-900" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="h-28 animate-pulse rounded-2xl border border-slate-800 bg-slate-900" />
        <div className="h-28 animate-pulse rounded-2xl border border-slate-800 bg-slate-900" />
        <div className="h-28 animate-pulse rounded-2xl border border-slate-800 bg-slate-900" />
        <div className="h-28 animate-pulse rounded-2xl border border-slate-800 bg-slate-900" />
      </div>
    </div>
  );
}
