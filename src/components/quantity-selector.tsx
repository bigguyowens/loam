type QuantitySelectorProps = {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  size?: "sm" | "md";
};

export function QuantitySelector({
  value,
  onChange,
  min = 1,
  max = 99,
  size = "md",
}: QuantitySelectorProps) {
  const isSmall = size === "sm";
  const dim      = isSmall ? 34 : 40;
  const inputW   = isSmall ? 34 : 42;
  const fontSize = isSmall ? 13 : 15;

  const btnStyle = (disabled: boolean): React.CSSProperties => ({
    width: dim,
    height: dim,
    fontSize: isSmall ? 15 : 17,
    lineHeight: 1,
    background: "transparent",
    color: disabled ? "var(--ink-faint)" : "var(--ink)",
    border: "none",
    cursor: disabled ? "not-allowed" : "pointer",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
    transition: "background 0.1s",
    userSelect: "none" as const,
    fontFamily: "var(--font-heading)",
  });

  const hover = (el: HTMLElement, on: boolean, disabled: boolean) => {
    el.style.background = on && !disabled ? "var(--paper-sunk)" : "transparent";
  };

  return (
    <div style={{
      display: "inline-flex", alignItems: "stretch",
      border: "var(--hair) solid var(--rule-firm)",
      background: "var(--paper)",
    }}>
      <button
        type="button"
        aria-label="Decrease quantity"
        disabled={value <= min}
        onClick={() => onChange(Math.max(min, value - 1))}
        style={{ ...btnStyle(value <= min), borderRight: "var(--hair) solid var(--rule)" }}
        onMouseEnter={e => hover(e.currentTarget, true, value <= min)}
        onMouseLeave={e => hover(e.currentTarget, false, value <= min)}
      >
        −
      </button>

      <input
        type="number"
        min={min}
        max={max}
        value={value}
        onChange={e => {
          const v = Number(e.target.value);
          if (!isNaN(v)) onChange(Math.min(max, Math.max(min, v)));
        }}
        style={{
          width: inputW,
          height: dim,
          textAlign: "center",
          fontSize,
          fontFamily: "var(--font-heading)",
          color: "var(--ink)",
          border: "none",
          outline: "none",
          background: "transparent",
          MozAppearance: "textfield" as never,
        }}
      />

      <button
        type="button"
        aria-label="Increase quantity"
        disabled={value >= max}
        onClick={() => onChange(Math.min(max, value + 1))}
        style={{ ...btnStyle(value >= max), borderLeft: "var(--hair) solid var(--rule)" }}
        onMouseEnter={e => hover(e.currentTarget, true, value >= max)}
        onMouseLeave={e => hover(e.currentTarget, false, value >= max)}
      >
        +
      </button>
    </div>
  );
}
