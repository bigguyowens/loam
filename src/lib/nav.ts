// Navigation data, read from the database rather than hardcoded.
// Change your categories in the admin and the whole site follows.

import { query } from "@/lib/db";

export type NavSubcategory = { label: string; slug: string };
export type NavCategory = {
  label: string;
  slug: string;
  icon: string;
  image: string | null;
  subs: NavSubcategory[];
};

// Optional per-slug icons. Anything not listed falls back to a generic mark.
const ICONS: Record<string, string> = {
  "houseplants": "🪴",
  "outdoor-garden": "🌸",
  "pots-planters": "🏺",
  "soil-amendments": "🪨",
  "tools": "✂️",
  "seeds-bulbs": "🌱",
};

export async function getNavCategories(): Promise<NavCategory[]> {
  try {
    const cats = await query<{ id: number; name: string; slug: string; image: string | null }>(
      `SELECT id, name, slug, image FROM categories ORDER BY id`
    );
    if (!cats.length) return [];

    const subs = await query<{ category_id: number; name: string; slug: string }>(
      `SELECT category_id, name, slug FROM subcategories ORDER BY sort_order, name`
    );

    return cats.map(c => ({
      label: c.name,
      slug: c.slug,
      icon: ICONS[c.slug] ?? "▪",
      image: c.image,
      subs: subs
        .filter(s => s.category_id === c.id)
        .map(s => ({ label: s.name, slug: s.slug })),
    }));
  } catch {
    // Database not reachable or not yet seeded - render without nav rather than crash.
    return [];
  }
}
