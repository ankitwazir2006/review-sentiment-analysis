const VARIANT_CLASSES = {
  default: "bg-muted text-text-secondary border-border-strong",
  accent: "bg-accent-soft text-accent border-accent-border",
};

const SENTIMENT_CLASSES = {
  positive: "bg-positive-bg text-positive-text border-positive-border",
  neutral: "bg-neutral-bg text-neutral-text border-neutral-border",
  negative: "bg-negative-bg text-negative-text border-negative-border",
};

export default function Badge({
  variant = "default",
  sentiment,
  className = "",
  children,
}) {
  const styleClass =
    variant === "sentiment"
      ? SENTIMENT_CLASSES[sentiment] || SENTIMENT_CLASSES.neutral
      : VARIANT_CLASSES[variant] || VARIANT_CLASSES.default;

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize ${styleClass} ${className}`}
    >
      {children}
    </span>
  );
}
