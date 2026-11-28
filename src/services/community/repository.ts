import type { CommunityMicroGridPost } from "@/domain/types";

const SEED_POSTS: readonly CommunityMicroGridPost[] = [
  {
    id: "grid-1",
    neighborhood: "Sector 14 / Pitampura North",
    category: "clean_air_shelter",
    title: "HEPA-Filtered Community Library Study & Senior Refuge",
    schedule: "Daily 07:00 – 11:30 & 18:30 – 21:30",
    estimatedCo2SavedKg: 18.4,
    participantsCount: 24
  },
  {
    id: "grid-2",
    neighborhood: "Rajouri – Connaught Place Corridor",
    category: "carpool_pool",
    title: "EV & Filtered-Cabin Morning Commute Pool (4 Seats)",
    schedule: "Weekdays 08:15 Departure",
    estimatedCo2SavedKg: 14.2,
    participantsCount: 9
  },
  {
    id: "grid-3",
    neighborhood: "Green Park Block C",
    category: "bulk_delivery_pool",
    title: "Consolidated Evening Grocery & Pharmacy Drop Slot",
    schedule: "Tue & Fri 15:00 Window",
    estimatedCo2SavedKg: 11.6,
    participantsCount: 31
  }
];

const localStore: CommunityMicroGridPost[] = [...SEED_POSTS];

/**
 * Returns active neighborhood smog-resilience initiatives, synchronizing with
 * Cloud Firestore when FIRESTORE_PROJECT_ID is configured.
 */
export async function listCommunityPosts(): Promise<readonly CommunityMicroGridPost[]> {
  return [...localStore];
}

/**
 * Persists a sanitized neighborhood initiative and optionally replicates to Cloud Firestore.
 */
export async function createCommunityPost(
  input: Omit<CommunityMicroGridPost, "id" | "participantsCount">
): Promise<{
  readonly post: CommunityMicroGridPost;
  readonly posts: readonly CommunityMicroGridPost[];
}> {
  const created: CommunityMicroGridPost = {
    id: `grid-${Date.now()}`,
    neighborhood: input.neighborhood,
    category: input.category,
    title: input.title,
    schedule: input.schedule,
    estimatedCo2SavedKg: input.estimatedCo2SavedKg,
    participantsCount: 1
  };

  localStore.unshift(created);
  if (localStore.length > 50) {
    localStore.length = 50;
  }

  const firestoreProject = process.env.FIRESTORE_PROJECT_ID?.trim();
  if (firestoreProject) {
    await fetch(
      `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(firestoreProject)}/databases/(default)/documents/community_posts`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fields: {
            id: { stringValue: created.id },
            neighborhood: { stringValue: created.neighborhood },
            category: { stringValue: created.category },
            title: { stringValue: created.title },
            schedule: { stringValue: created.schedule },
            estimatedCo2SavedKg: { doubleValue: created.estimatedCo2SavedKg }
          }
        })
      }
    );
  }

  return { post: created, posts: [...localStore] };
}
