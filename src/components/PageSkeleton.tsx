interface PageSkeletonProps {
  /** Shape of the placeholder that best matches the destination page. */
  variant?: "list" | "detail" | "calendar" | "settings";
  /** Number of placeholder rows for list-style pages. */
  rows?: number;
}

/**
 * Lightweight route fallback shown by loading.tsx while the server render
 * streams in. It mirrors the page header and card rhythm so the swap from
 * placeholder to real content does not jump.
 */
export function PageSkeleton({ variant = "list", rows = 3 }: PageSkeletonProps) {
  return (
    <div className="page skeleton" aria-busy="true">
      <p className="sr-only" role="status">
        Loading…
      </p>

      <div className="page-header skeleton__header" aria-hidden="true">
        <div className="page-header__text">
          <span className="skeleton__bar skeleton__bar--eyebrow" />
          <span className="skeleton__bar skeleton__bar--title" />
          <span className="skeleton__bar skeleton__bar--subtitle" />
          <span className="skeleton__bar skeleton__bar--subtitle skeleton__bar--short" />
        </div>
        <div className="stat-strip">
          <span className="skeleton__stat" />
          <span className="skeleton__stat" />
          <span className="skeleton__stat" />
        </div>
      </div>

      {variant === "calendar" ? (
        <div className="card skeleton__calendar" aria-hidden="true">
          <span className="skeleton__bar skeleton__bar--toolbar" />
          <div className="skeleton__calendar-grid">
            {Array.from({ length: 42 }, (_, index) => (
              <span key={index} className="skeleton__cell" />
            ))}
          </div>
        </div>
      ) : variant === "detail" ? (
        <div className="card skeleton__panel" aria-hidden="true">
          <span className="skeleton__bar skeleton__bar--title" />
          <span className="skeleton__bar skeleton__bar--subtitle" />
          {Array.from({ length: 6 }, (_, index) => (
            <span key={index} className="skeleton__bar skeleton__bar--row" />
          ))}
        </div>
      ) : variant === "settings" ? (
        <div className="skeleton__stack" aria-hidden="true">
          {Array.from({ length: rows }, (_, index) => (
            <div key={index} className="card skeleton__panel skeleton__panel--row">
              <div className="skeleton__panel-text">
                <span className="skeleton__bar skeleton__bar--row-title" />
                <span className="skeleton__bar skeleton__bar--subtitle" />
              </div>
              <span className="skeleton__pill" />
            </div>
          ))}
        </div>
      ) : (
        <div className="tasks-layout skeleton__layout" aria-hidden="true">
          <div className="card skeleton__panel">
            <span className="skeleton__bar skeleton__bar--eyebrow" />
            <span className="skeleton__bar skeleton__bar--title" />
            {Array.from({ length: 4 }, (_, index) => (
              <span key={index} className="skeleton__bar skeleton__bar--field" />
            ))}
            <span className="skeleton__bar skeleton__bar--button" />
          </div>
          <div className="skeleton__stack">
            {Array.from({ length: rows }, (_, index) => (
              <div key={index} className="card skeleton__panel skeleton__panel--row">
                <div className="skeleton__panel-text">
                  <span className="skeleton__bar skeleton__bar--row-title" />
                  <span className="skeleton__bar skeleton__bar--subtitle" />
                </div>
                <span className="skeleton__pill" />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
