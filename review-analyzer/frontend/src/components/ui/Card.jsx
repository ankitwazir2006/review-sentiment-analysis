export default function Card({
  title,
  description,
  actions,
  className = "",
  children,
}) {
  const hasHeader = Boolean(title || description || actions);

  return (
    <section
      className={`bg-surface border border-border rounded-xl p-5 shadow-xs ${className}`}
    >
      {hasHeader && (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            {title && (
              <h2 className="text-lg font-semibold text-text">{title}</h2>
            )}
            {description && (
              <p className="mt-0.5 text-sm text-text-subtle">{description}</p>
            )}
          </div>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}
