const VARIANT_CLASSES = {
  primary:
    "bg-accent text-white border-transparent hover:bg-accent-hover focus-visible:ring-accent",
  secondary:
    "bg-surface text-text-secondary border-border-strong hover:bg-muted focus-visible:ring-accent",
  danger:
    "bg-surface text-negative-text border-negative-border hover:bg-negative-bg focus-visible:ring-negative",
  ghost:
    "bg-transparent text-text-secondary border-transparent hover:bg-muted focus-visible:ring-accent",
};

const SIZE_CLASSES = {
  sm: "px-2.5 py-1.5 text-xs",
  md: "px-4 py-2 text-sm",
  lg: "px-5 py-2.5 text-base",
};

export default function Button({
  variant = "primary",
  size = "md",
  type = "button",
  className = "",
  children,
  ...props
}) {
  const variantClass = VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary;
  const sizeClass = SIZE_CLASSES[size] || SIZE_CLASSES.md;

  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 rounded-lg border font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed ${variantClass} ${sizeClass} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
