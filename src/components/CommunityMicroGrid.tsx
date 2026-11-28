"use client";

import { useEffect, useState } from "react";
import type { CommunityMicroGridPost } from "@/domain/types";

export function CommunityMicroGrid() {
  const [posts, setPosts] = useState<readonly CommunityMicroGridPost[]>([]);
  const [neighborhood, setNeighborhood] = useState("Pitampura Block B");
  const [category, setCategory] =
    useState<CommunityMicroGridPost["category"]>("clean_air_shelter");
  const [title, setTitle] = useState("");
  const [schedule, setSchedule] = useState("Daily 07:30 – 10:30");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function loadPosts() {
      try {
        const res = await fetch("/api/community");
        if (!res.ok) {
          return;
        }
        const data = (await res.json()) as { readonly posts?: readonly CommunityMicroGridPost[] };
        if (active && data.posts) {
          setPosts(data.posts);
        }
      } catch {
        // Silent fallback when offline
      }
    }
    void loadPosts();
    return () => {
      active = false;
    };
  }, []);

  async function handlePublish(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (title.trim().length < 4) {
      setFeedback("Enter at least 4 characters for the community initiative title.");
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/community", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          neighborhood,
          category,
          title: title.trim(),
          schedule,
          estimatedCo2SavedKg: 12.5
        })
      });
      const data = (await res.json()) as {
        readonly posts?: readonly CommunityMicroGridPost[];
        readonly error?: string;
      };
      if (!res.ok || !data.posts) {
        throw new Error(data.error ?? "Could not publish to micro-grid.");
      }
      setPosts(data.posts);
      setTitle("");
      setFeedback("Published to neighborhood micro-grid.");
    } catch (err: unknown) {
      setFeedback(err instanceof Error ? err.message : "Failed to publish.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section
      aria-labelledby="community-grid-heading"
      aria-busy={submitting}
      className="rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-lg"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="community-grid-heading" className="text-xl font-bold text-slate-50">
            Community Smog Resilience Micro-Grid
          </h2>
          <p className="mt-1 text-sm text-slate-200">
            Coordinate shared HEPA refuge hours, filtered EV carpools, and consolidated bulk deliveries
            to cut neighborhood tailpipe emissions.
          </p>
        </div>
        <span className="rounded-full border border-emerald-400/50 bg-slate-950 px-3 py-1 text-xs font-bold text-emerald-300">
          {posts.length} Active Local Pools
        </span>
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-3">
        {posts.map((post) => (
          <article
            key={post.id}
            className="flex flex-col justify-between rounded-xl border border-slate-700 bg-slate-950 p-4"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-md bg-emerald-400/20 px-2 py-0.5 text-xs font-bold uppercase text-emerald-300">
                  {post.category.replace(/_/g, " ")}
                </span>
                <span className="text-xs font-semibold text-slate-200">
                  {post.participantsCount} neighbors
                </span>
              </div>
              <h3 className="mt-2.5 text-base font-bold text-slate-50">{post.title}</h3>
              <p className="mt-1 text-xs font-medium text-slate-200">{post.neighborhood}</p>
            </div>

            <div className="mt-4 border-t border-slate-800 pt-3 text-xs">
              <p className="font-semibold text-amber-300">Window: {post.schedule}</p>
              <p className="mt-1 font-bold text-emerald-300">
                Collective Impact: -{post.estimatedCo2SavedKg} kg CO₂e / week
              </p>
            </div>
          </article>
        ))}
      </div>

      <form
        onSubmit={(e) => void handlePublish(e)}
        className="mt-6 grid gap-3 rounded-xl border border-slate-700 bg-slate-950 p-4 md:grid-cols-4"
      >
        <div>
          <label htmlFor="grid-neighborhood" className="block text-xs font-bold text-slate-100">
            Neighborhood / Sector
          </label>
          <input
            id="grid-neighborhood"
            type="text"
            value={neighborhood}
            onChange={(e) => setNeighborhood(e.target.value)}
            required
            className="mt-1 w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-sm text-slate-50 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400"
          />
        </div>

        <div>
          <label htmlFor="grid-category" className="block text-xs font-bold text-slate-100">
            Action Category
          </label>
          <select
            id="grid-category"
            value={category}
            onChange={(e) => setCategory(e.target.value as CommunityMicroGridPost["category"])}
            className="mt-1 w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-sm text-slate-50 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400"
          >
            <option value="clean_air_shelter">Clean-Air Shelter Hours</option>
            <option value="carpool_pool">Filtered EV / Metro Carpool</option>
            <option value="bulk_delivery_pool">Bulk Delivery Consolidation</option>
            <option value="smog_alert">Hyperlocal Smog Hotspot Alert</option>
          </select>
        </div>

        <div>
          <label htmlFor="grid-title" className="block text-xs font-bold text-slate-100">
            Initiative Title
          </label>
          <input
            id="grid-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., School Drop-Off EV Pool"
            required
            className="mt-1 w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-sm text-slate-50 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400"
          />
        </div>

        <div className="flex flex-col justify-between">
          <div>
            <label htmlFor="grid-schedule" className="block text-xs font-bold text-slate-100">
              Schedule Window
            </label>
            <input
              id="grid-schedule"
              type="text"
              value={schedule}
              onChange={(e) => setSchedule(e.target.value)}
              required
              className="mt-1 w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-sm text-slate-50 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="mt-3 w-full rounded-lg bg-emerald-400 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-300 focus:outline-none focus:ring-2 focus:ring-white disabled:opacity-50"
          >
            {submitting ? "Publishing..." : "Post to Micro-Grid"}
          </button>
        </div>
      </form>

      {feedback ? (
        <p role="status" className="mt-2.5 text-xs font-bold text-emerald-300">
          {feedback}
        </p>
      ) : null}
    </section>
  );
}
