/**
 * Demo skins.
 *
 * A skin is a design language (geometry, type scale, surfaces) defined in
 * src/styles/skins.css and selected with data-skin on <html>.
 * A palette is the four runtime colours, independent of the skin.
 *
 * This powers the demo switcher only. The admin theme editor is unrelated
 * and writes the site-wide default to the database.
 */

export type Palette = {
  id: string;
  label: string;
  primary: string;
  accent: string;
  background: string;
  foreground: string;
};

export type Skin = {
  id: string;
  label: string;
  blurb: string;
  headingFont: string;
  bodyFont: string;
  palettes: Palette[];
};

export const SKINS: Skin[] = [
  {
    id: "letterpress",
    label: "Letterpress",
    blurb: "Paper stock, hairline rules, square corners, serif at editorial scale.",
    headingFont: "DM Serif Display",
    bodyFont: "Karla",
    palettes: [
      { id: "loam",       label: "Loam",       primary: "#2d3a2e", accent: "#c4703e", background: "#f7f4ed", foreground: "#1f1d18" },
      { id: "greenhouse", label: "Greenhouse", primary: "#24402f", accent: "#7a9a5b", background: "#f4f3ec", foreground: "#1c1f1a" },
      { id: "oxblood",    label: "Oxblood",    primary: "#3d2327", accent: "#9c3b2e", background: "#f6f1ea", foreground: "#201a19" },
      { id: "graphite",   label: "Graphite",   primary: "#2b2b2b", accent: "#8a6a22", background: "#f4f2ee", foreground: "#1a1a1a" },
    ],
  },
  {
    id: "studio",
    label: "Studio",
    blurb: "White cards, soft shadows, generous radius, geometric sans.",
    headingFont: "Outfit",
    bodyFont: "DM Sans",
    palettes: [
      { id: "indigo", label: "Indigo", primary: "#1e1b4b", accent: "#4f46e5", background: "#ffffff", foreground: "#111827" },
      { id: "forest", label: "Forest", primary: "#14342b", accent: "#0f8a5f", background: "#ffffff", foreground: "#111827" },
      { id: "rose",   label: "Rose",   primary: "#3f1d2e", accent: "#db2777", background: "#ffffff", foreground: "#111827" },
      { id: "slate",  label: "Slate",  primary: "#1e293b", accent: "#0284c7", background: "#ffffff", foreground: "#0f172a" },
    ],
  },
  {
    id: "press",
    label: "Press",
    blurb: "Flat, loud and oversized. Heavy rules, offset hovers, no softness.",
    headingFont: "Space Grotesk",
    bodyFont: "Space Grotesk",
    palettes: [
      { id: "ink",     label: "Ink",     primary: "#0d0d0d", accent: "#e8561c", background: "#f2f0eb", foreground: "#0d0d0d" },
      { id: "acid",    label: "Acid",    primary: "#0d0d0d", accent: "#84cc16", background: "#f4f3ea", foreground: "#0d0d0d" },
      { id: "electric",label: "Electric",primary: "#0d0d0d", accent: "#2563eb", background: "#eef0f4", foreground: "#0d0d0d" },
      { id: "signal",  label: "Signal",  primary: "#0d0d0d", accent: "#dc2626", background: "#f3f1ec", foreground: "#0d0d0d" },
    ],
  },
];

export const DEFAULT_SKIN = "letterpress";

export function findSkin(id: string | null | undefined): Skin {
  return SKINS.find(s => s.id === id) ?? SKINS[0];
}

export function findPalette(skin: Skin, id: string | null | undefined): Palette {
  return skin.palettes.find(p => p.id === id) ?? skin.palettes[0];
}

/** Google Fonts families used by the skins, for preloading in the demo. */
export const SKIN_FONTS = Array.from(
  new Set(SKINS.flatMap(s => [s.headingFont, s.bodyFont]))
);
