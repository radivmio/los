import Link from "next/link";

export default function NotFound() {
  return (
    <div className="page">
      <div className="card empty empty--page">
        <p className="eyebrow">404</p>
        <p className="empty__title">That page isn’t in LifeOS</p>
        <p className="empty__text">
          The person or page you were looking for may have been removed.
        </p>
        <Link href="/" className="btn btn-primary">
          Back to People
        </Link>
      </div>
    </div>
  );
}
