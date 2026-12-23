'use client';

/**
 * Demo-only skin switcher.
 *
 * Deliberately NOT the admin theme editor. This applies a skin and palette
 * per visitor — data-skin on <html> plus inline custom properties — and
 * remembers the choice in that visitor's own localStorage. It never writes
 * to the database, so one visitor cannot restyle the site for everyone.
 *
 * Rendered only when DEMO_MODE is on; see src/app/layout.tsx.
 */

import { useEffect, useState, useCallback } from "react";
import { SKINS, DEFAULT_SKIN, findSkin, findPalette } from "@/lib/skins";

const LS_SKIN = "loam_demo_skin";
const LS_PALETTE = "loam_demo_palette";

export function DemoBar({ repoUrl, projectUrl }: { repoUrl: string; projectUrl: string }) {
  const [skinId, setSkinId] = useState(DEFAULT_SKIN);
  const [paletteId, setPaletteId] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState(false);

  const apply = useCallback((sId: string, pId: string | null) => {
    const skin = findSkin(sId);
    const palette = findPalette(skin, pId);
    const root = document.documentElement;

    root.setAttribute("data-skin", skin.id);
    root.style.setProperty("--color-primary", palette.primary);
    root.style.setProperty("--color-accent", palette.accent);
    root.style.setProperty("--color-background", palette.background);
    root.style.setProperty("--color-foreground", palette.foreground);
    root.style.setProperty("--font-heading", `'${skin.headingFont}', Georgia, serif`);
    root.style.setProperty("--font-body", `'${skin.bodyFont}', system-ui, sans-serif`);
  }, []);

  // Restore the visitor's own previous choice. A ?skin= / ?palette= query
  // wins over it, so a particular look can be linked to directly — handy for
  // sharing, and it lets a headless browser capture each skin.
  useEffect(() => {
    let s = DEFAULT_SKIN;
    let p: string | null = null;
    try {
      s = localStorage.getItem(LS_SKIN) ?? DEFAULT_SKIN;
      p = localStorage.getItem(LS_PALETTE);
    } catch { /* storage unavailable; fall through to defaults */ }

    const q = new URLSearchParams(window.location.search);
    const qSkin = q.get("skin");
    const qPalette = q.get("palette");
    if (qSkin && SKINS.some(x => x.id === qSkin)) {
      s = qSkin;
      p = qPalette;
      try { localStorage.setItem(LS_SKIN, s); if (p) localStorage.setItem(LS_PALETTE, p); } catch {}
    }

    setSkinId(s);
    setPaletteId(p);
    apply(s, p);
    setReady(true);
  }, [apply]);

  function chooseSkin(id: string) {
    setSkinId(id);
    setPaletteId(null);                 // each skin starts on its own first palette
    apply(id, null);
    try { localStorage.setItem(LS_SKIN, id); localStorage.removeItem(LS_PALETTE); } catch {}
  }

  function choosePalette(id: string) {
    setPaletteId(id);
    apply(skinId, id);
    try { localStorage.setItem(LS_PALETTE, id); } catch {}
  }

  const skin = findSkin(skinId);
  const activePalette = findPalette(skin, paletteId);

  const chip = (active: boolean): React.CSSProperties => ({
    background: active ? "var(--on-dark)" : "transparent",
    color: active ? "#1f1d18" : "var(--on-dark-muted)",
    border: "1px solid " + (active ? "var(--on-dark)" : "rgba(247,244,237,0.28)"),
    padding: "5px 11px",
    cursor: "pointer",
    fontSize: 11,
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "0.1em",
    borderRadius: 0,
    lineHeight: 1.4,
    whiteSpace: "nowrap",
  });

  return (
    <div style={{
      background: "#1f1d18", color: "#f7f4ed",
      position: "relative", zIndex: 60,
      // Nothing here should inherit the skin being previewed.
      fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif",
    }}>
      <div style={{
        maxWidth: 1240, margin: "0 auto", padding: "9px clamp(1rem, 4vw, 2.5rem)",
        display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap",
      }}>
        <span style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.12em" }}>
          Loam demo
        </span>

        <span style={{ fontSize: 12, color: "rgba(247,244,237,0.6)", flex: 1, minWidth: 180 }}>
          A free, self-hosted ecommerce starter. Everything here is seeded demo data.
        </span>

        {ready && (
          <button onClick={() => setOpen(o => !o)} style={chip(open)}>
            Theme: {skin.label} · {activePalette.label} {open ? "▴" : "▾"}
          </button>
        )}

        <a href={projectUrl} target="_blank" rel="noopener noreferrer"
          style={{ ...chip(false), textDecoration: "none", display: "inline-block" }}>
          About Loam
        </a>

        <a href={repoUrl} target="_blank" rel="noopener noreferrer"
          style={{ ...chip(false), textDecoration: "none", display: "inline-block" }}>
          View source
        </a>
      </div>

      {ready && open && (
        <div style={{
          borderTop: "1px solid rgba(247,244,237,0.16)",
          background: "#17160f",
        }}>
          <div style={{
            maxWidth: 1240, margin: "0 auto",
            padding: "14px clamp(1rem, 4vw, 2.5rem) 18px",
            display: "grid", gap: 14,
          }}>
            <div>
              <p style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.14em", color: "rgba(247,244,237,0.45)", margin: "0 0 8px" }}>
                Design language
              </p>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {SKINS.map(s => (
                  <button key={s.id} onClick={() => chooseSkin(s.id)} style={chip(s.id === skinId)} title={s.blurb}>
                    {s.label}
                  </button>
                ))}
              </div>
              <p style={{ fontSize: 12, color: "rgba(247,244,237,0.55)", margin: "9px 0 0", maxWidth: "62ch" }}>
                {skin.blurb}
              </p>
            </div>

            <div>
              <p style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.14em", color: "rgba(247,244,237,0.45)", margin: "0 0 8px" }}>
                Palette
              </p>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {skin.palettes.map(p => (
                  <button key={p.id} onClick={() => choosePalette(p.id)}
                    style={{ ...chip(p.id === activePalette.id), display: "inline-flex", alignItems: "center", gap: 7 }}>
                    <span style={{ width: 10, height: 10, background: p.accent, border: "1px solid rgba(0,0,0,0.25)", flexShrink: 0 }} />
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <p style={{ fontSize: 11, color: "rgba(247,244,237,0.4)", margin: 0, maxWidth: "70ch" }}>
              Your choice is stored in this browser only and changes nothing for
              anyone else. In a real install the site-wide theme is set once in
              the admin, and this bar does not exist.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
