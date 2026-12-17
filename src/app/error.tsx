"use client";

import { useEffect } from "react";

interface ErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function ErrorBoundary({ error, reset }: ErrorProps) {
  useEffect(() => {
    console.error("[lifeos] page error", error);
  }, [error]);

  return (
    <div className="page">
      <div className="card empty empty--page" role="alert">
        <p className="eyebrow">Something went wrong</p>
        <p className="empty__title">This view could not be loaded</p>
        <p className="empty__text">
          Your saved data was not changed. Try again, and if it keeps happening, check the
          LifeOS data file for corruption.
        </p>
        <button type="button" className="btn btn-primary" onClick={reset}>
          Try again
        </button>
      </div>
    </div>
  );
}
