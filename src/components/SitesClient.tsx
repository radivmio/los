"use client";

import { useMemo, useRef, useState, type FormEvent } from "react";
import { ApiError, createSiteRequest, deleteSiteRequest } from "@/lib/client/sites-api";
import { ValidationError } from "@/lib/domain/errors";
import {
  SITE_DESCRIPTION_MAX_LENGTH,
  SITE_TITLE_MAX_LENGTH,
  SITE_URL_MAX_LENGTH,
  compareSitesByVisits,
  parseSiteDraft,
  siteHostname,
  type Site,
} from "@/lib/domain/site";
import { getInitials } from "@/lib/format";
import { ConfirmDialog } from "./ConfirmDialog";
import { TrackedSiteLink } from "./TrackedSiteLink";

interface SitesClientProps {
  initialSites: Site[];
}

function sortSites(sites: Site[]): Site[] {
  return [...sites].sort(compareSitesByVisits);
}

export function SitesClient({ initialSites }: SitesClientProps) {
  const [sites, setSites] = useState<Site[]>(() => sortSites(initialSites));
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [description, setDescription] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [query, setQuery] = useState("");
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [confirmingRemove, setConfirmingRemove] = useState<Site | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);

  const hostCount = useMemo(() => {
    const hosts = new Set<string>();
    for (const site of sites) {
      hosts.add(siteHostname(site.url));
    }
    return hosts.size;
  }, [sites]);

  const totalVisits = useMemo(
    () => sites.reduce((sum, site) => sum + site.visits, 0),
    [sites],
  );

  const filteredSites = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (needle.length === 0) {
      return sites;
    }
    return sites.filter(
      (site) =>
        site.title.toLowerCase().includes(needle) ||
        site.url.toLowerCase().includes(needle) ||
        site.description.toLowerCase().includes(needle),
    );
  }, [sites, query]);

  function clearFieldError(field: string) {
    setFieldErrors((previous) => {
      if (!(field in previous)) {
        return previous;
      }
      const next = { ...previous };
      delete next[field];
      return next;
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) {
      return;
    }
    setFormError(null);
    setStatusMessage(null);
    setRemoveError(null);

    let draft;
    try {
      draft = parseSiteDraft({ title, url, description });
    } catch (error) {
      if (error instanceof ValidationError) {
        setFieldErrors(error.fields);
        return;
      }
      throw error;
    }

    setSubmitting(true);
    try {
      const site = await createSiteRequest(draft);
      setSites((previous) => sortSites([...previous, site]));
      setTitle("");
      setUrl("");
      setDescription("");
      setFieldErrors({});
      setStatusMessage(`${site.title} added to your shortcuts.`);
      titleInputRef.current?.focus();
    } catch (error) {
      if (error instanceof ApiError) {
        setFieldErrors(error.fields);
        if (Object.keys(error.fields).length === 0) {
          setFormError(error.message);
        }
      } else {
        setFormError("Could not add this site. Try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRemove(site: Site): Promise<boolean> {
    if (removingId !== null) {
      return false;
    }
    setRemovingId(site.id);
    setRemoveError(null);
    setStatusMessage(null);
    try {
      await deleteSiteRequest(site.id);
      setSites((previous) => previous.filter((entry) => entry.id !== site.id));
      setStatusMessage(`${site.title} removed from your shortcuts.`);
      return true;
    } catch (error) {
      setRemoveError(
        error instanceof ApiError ? error.message : "Could not remove this site. Try again.",
      );
      return false;
    } finally {
      setRemovingId(null);
    }
  }

  async function confirmRemove() {
    if (!confirmingRemove) {
      return;
    }
    const removed = await handleRemove(confirmingRemove);
    if (removed) {
      setConfirmingRemove(null);
    }
  }

  return (
    <div className="page">
      <header className="page-header">
        <div className="page-header__text">
          <p className="eyebrow">Shortcuts</p>
          <h1>Shortcuts</h1>
          <p className="page-subtitle">
            Your curated list of most visited sites. Open one in a new tab and the
            visit is counted; search keeps the list quick when it grows.
          </p>
        </div>
        <div className="stat-strip" aria-label="Shortcuts summary">
          <div className="stat">
            <span className="stat__value">{sites.length}</span>
            <span className="stat__label">{sites.length === 1 ? "site" : "sites"}</span>
          </div>
          <div className="stat">
            <span className="stat__value">{hostCount}</span>
            <span className="stat__label">{hostCount === 1 ? "domain" : "domains"}</span>
          </div>
          <div className="stat">
            <span className="stat__value">{totalVisits}</span>
            <span className="stat__label">
              {totalVisits === 1 ? "visit" : "visits"}
            </span>
          </div>
        </div>
      </header>

      <div className="tasks-layout">
        <section className="card add-card" aria-labelledby="add-site-heading">
          <p className="eyebrow">New shortcut</p>
          <h2 id="add-site-heading">Add a site</h2>
          <p className="card-subtitle">
            Save a site you visit often. Missing https:// is filled in for you.
          </p>

          <form onSubmit={handleSubmit} noValidate className="form-stack">
            <div className="field">
              <label htmlFor="site-title">Title</label>
              <input
                id="site-title"
                ref={titleInputRef}
                name="title"
                type="text"
                value={title}
                onChange={(event) => {
                  setTitle(event.target.value);
                  clearFieldError("title");
                  setStatusMessage(null);
                }}
                placeholder="e.g. YouTube"
                autoComplete="off"
                maxLength={SITE_TITLE_MAX_LENGTH}
                aria-invalid={Boolean(fieldErrors.title)}
                aria-describedby={fieldErrors.title ? "site-title-error" : undefined}
              />
              {fieldErrors.title && (
                <p className="field-error" id="site-title-error">
                  {fieldErrors.title}
                </p>
              )}
            </div>

            <div className="field">
              <label htmlFor="site-url">URL</label>
              <input
                id="site-url"
                name="url"
                type="text"
                inputMode="url"
                spellCheck={false}
                value={url}
                onChange={(event) => {
                  setUrl(event.target.value);
                  clearFieldError("url");
                  setStatusMessage(null);
                }}
                placeholder="e.g. youtube.com"
                autoComplete="off"
                maxLength={SITE_URL_MAX_LENGTH}
                aria-invalid={Boolean(fieldErrors.url)}
                aria-describedby={fieldErrors.url ? "site-url-error" : undefined}
              />
              {fieldErrors.url && (
                <p className="field-error" id="site-url-error">
                  {fieldErrors.url}
                </p>
              )}
            </div>

            <div className="field">
              <label htmlFor="site-description">Note (optional)</label>
              <input
                id="site-description"
                name="description"
                type="text"
                value={description}
                onChange={(event) => {
                  setDescription(event.target.value);
                  clearFieldError("description");
                  setStatusMessage(null);
                }}
                placeholder="e.g. Channels I follow"
                autoComplete="off"
                maxLength={SITE_DESCRIPTION_MAX_LENGTH}
                aria-invalid={Boolean(fieldErrors.description)}
                aria-describedby={
                  fieldErrors.description ? "site-description-error" : undefined
                }
              />
              {fieldErrors.description && (
                <p className="field-error" id="site-description-error">
                  {fieldErrors.description}
                </p>
              )}
            </div>

            {formError && (
              <p className="form-alert" role="alert">
                {formError}
              </p>
            )}

            <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
              {submitting ? "Adding…" : "Add site"}
            </button>
            <p className="form-status" role="status" aria-live="polite">
              {statusMessage}
            </p>
          </form>
        </section>

        <section className="roster" aria-labelledby="shortcuts-heading">
          <div className="roster__head">
            <h2 id="shortcuts-heading">Most visited</h2>
            {sites.length > 0 && (
              <div className="search">
                <label htmlFor="sites-search" className="sr-only">
                  Search sites
                </label>
                <input
                  id="sites-search"
                  name="site-search"
                  type="search"
                  autoComplete="off"
                  placeholder="Search title, URL, or note"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </div>
            )}
          </div>

          {sites.length === 0 ? (
            <div className="card empty">
              <p className="empty__title">No sites yet</p>
              <p className="empty__text">
                Add the sites you open most often and they will show up here as one-click
                shortcuts.
              </p>
            </div>
          ) : filteredSites.length === 0 ? (
            <div className="card empty">
              <p className="empty__title">No matches for “{query.trim()}”</p>
              <p className="empty__text">Try a different title, URL, or note.</p>
              <button type="button" className="btn btn-ghost" onClick={() => setQuery("")}>
                Clear search
              </button>
            </div>
          ) : (
            <ul className="site-list" aria-label="Shortcut sites">
              {filteredSites.map((site) => (
                <li key={site.id} className="card site-card">
                  <TrackedSiteLink site={site} className="site-card__link">
                    <span className="site-card__icon" aria-hidden="true">
                      {getInitials(site.title)}
                    </span>
                    <span className="site-card__body">
                      <span className="site-card__title">{site.title}</span>
                      <span className="site-card__host">{siteHostname(site.url)}</span>
                      <span className="site-card__description">
                        {site.visits} {site.visits === 1 ? "visit" : "visits"}
                        {site.description.length > 0 ? ` \u00b7 ${site.description}` : ""}
                      </span>
                    </span>
                  </TrackedSiteLink>
                  <button
                    type="button"
                    className="btn btn-ghost btn-ghost--danger btn-sm site-card__remove"
                    onClick={() => {
                      setRemoveError(null);
                      setStatusMessage(null);
                      setConfirmingRemove(site);
                    }}
                    disabled={removingId === site.id}
                    aria-label={`Remove ${site.title}`}
                  >
                    {removingId === site.id ? "Removing…" : "Remove"}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {confirmingRemove && (
        <ConfirmDialog
          title={`Remove ${confirmingRemove.title}?`}
          description="This removes the shortcut from your list. It cannot be undone."
          confirmLabel={`Yes, remove ${confirmingRemove.title}`}
          busyLabel="Removing..."
          busy={removingId === confirmingRemove.id}
          error={removeError}
          onConfirm={() => void confirmRemove()}
          onCancel={() => {
            setConfirmingRemove(null);
            setRemoveError(null);
          }}
        />
      )}
    </div>
  );
}
