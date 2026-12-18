"use client";

import type { AnchorHTMLAttributes, ReactNode } from "react";
import { recordSiteVisitRequest } from "@/lib/client/sites-api";
import type { Site } from "@/lib/domain/site";

interface TrackedSiteLinkProps
  extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href" | "target" | "rel"> {
  site: Site;
  children: ReactNode;
}

/** Opens a shortcut in a new tab and records the visit without blocking navigation. */
export function TrackedSiteLink({
  site,
  children,
  onClick,
  ...rest
}: TrackedSiteLinkProps) {
  return (
    <a
      {...rest}
      href={site.url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(event) => {
        onClick?.(event);
        void recordSiteVisitRequest(site.id).catch(() => undefined);
      }}
    >
      {children}
    </a>
  );
}
