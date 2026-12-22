/**
 * Rating as filled squares — a specimen mark rather than stars.
 *
 * Shared so the card, the detail page and anywhere else stay identical;
 * they had drifted into two different renderings before.
 */
export function RatingMarks({
  rating,
  count,
  size = "sm",
  showValue = false,
}: {
  rating: number;
  count?: number;
  size?: "sm" | "md";
  showValue?: boolean;
}) {
  const box = size === "md" ? 8 : 6;

  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
      <span style={{ display: "inline-flex", gap: 2 }} aria-label={`${rating} out of 5`}>
        {[1, 2, 3, 4, 5].map(n => (
          <span key={n} style={{
            width: box, height: box,
            background: rating >= n ? "var(--color-accent)" : "transparent",
            border: `1px solid ${rating >= n ? "var(--color-accent)" : "var(--rule-firm)"}`,
          }} />
        ))}
      </span>
      {showValue && (
        <span style={{ fontFamily: "var(--font-heading)", fontSize: "var(--step-0)" }}>
          {rating.toFixed(1)}
        </span>
      )}
      {count !== undefined && (
        <span className="label" style={{ color: "var(--ink-faint)" }}>
          {count.toLocaleString()} {count === 1 ? "review" : "reviews"}
        </span>
      )}
    </span>
  );
}
