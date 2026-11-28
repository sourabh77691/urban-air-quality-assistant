import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col items-start justify-center gap-4 px-6 py-12">
      <p className="text-xs font-bold uppercase tracking-widest text-emerald-300">404 Not Found</p>
      <h1 className="text-3xl font-extrabold text-slate-50">Micro-Climate Zone Not Found</h1>
      <p className="text-sm text-slate-200">
        The requested air quality route does not exist. Return to the main household dashboard.
      </p>
      <Link
        href="/"
        className="rounded-xl bg-emerald-400 px-5 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-emerald-300 focus:outline-none focus:ring-2 focus:ring-white"
      >
        Return to Dashboard
      </Link>
    </main>
  );
}
