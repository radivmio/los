"use client";

import Link from "next/link";
import { useMemo, useRef, useState, type FormEvent } from "react";
import { ApiError, createPersonRequest } from "@/lib/client/people-api";
import { ValidationError } from "@/lib/domain/errors";
import {
  NAME_MAX_LENGTH,
  ROLE_MAX_LENGTH,
  parsePersonDraft,
  type Person,
} from "@/lib/domain/person";
import { assess } from "@/lib/domain/rubric";
import { formatScore } from "@/lib/format";
import { Avatar } from "./Avatar";
import { ProfileBadge } from "./ProfileBadge";

interface PeopleClientProps {
  initialPeople: Person[];
}

function sortPeople(people: Person[]): Person[] {
  return [...people].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
  );
}

function PersonCard({ person }: { person: Person }) {
  const evaluation = person.evaluation;
  const assessment = evaluation ? assess(evaluation.scores) : null;

  return (
    <li className="card person-card">
      <Link href={`/people/${person.id}`} className="person-card__link">
        <div className="person-card__top">
          <Avatar name={person.name} />
          <div className="person-card__id">
            <h3 className="person-card__name">{person.name}</h3>
            <span className="role-chip">{person.role}</span>
          </div>
          <span className="person-card__chevron" aria-hidden="true">
            →
          </span>
        </div>

        {assessment && evaluation ? (
          <div className="person-card__eval">
            <div className="mini-stats">
              <span className="mini-stat">
                <span className="mini-stat__label">Reliability</span>
                <span className="mini-stat__value">{formatScore(assessment.reliability)}</span>
              </span>
              <span className="mini-stat">
                <span className="mini-stat__label">Independence</span>
                <span className="mini-stat__value">
                  {formatScore(assessment.independence)}
                </span>
              </span>
            </div>
            <ProfileBadge profileId={assessment.profile.id} />
          </div>
        ) : (
          <p className="person-card__unevaluated">
            Not evaluated yet <span className="person-card__hint">Score the 10 metrics →</span>
          </p>
        )}
      </Link>
    </li>
  );
}

export function PeopleClient({ initialPeople }: PeopleClientProps) {
  const [people, setPeople] = useState<Person[]>(() => sortPeople(initialPeople));
  const [name, setName] = useState("");
  const [role, setRole] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [query, setQuery] = useState("");
  const nameInputRef = useRef<HTMLInputElement>(null);

  const evaluatedCount = people.filter((person) => person.evaluation !== null).length;
  const filteredPeople = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (needle.length === 0) {
      return people;
    }
    return people.filter(
      (person) =>
        person.name.toLowerCase().includes(needle) || person.role.toLowerCase().includes(needle),
    );
  }, [people, query]);

  function clearFieldError(field: "name" | "role") {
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

    let draft;
    try {
      draft = parsePersonDraft({ name, role });
    } catch (error) {
      if (error instanceof ValidationError) {
        setFieldErrors(error.fields);
        return;
      }
      throw error;
    }

    setSubmitting(true);
    try {
      const person = await createPersonRequest(draft);
      setPeople((previous) => sortPeople([...previous, person]));
      setName("");
      setRole("");
      setFieldErrors({});
      setStatusMessage(`${person.name} added to your people.`);
      nameInputRef.current?.focus();
    } catch (error) {
      if (error instanceof ApiError) {
        setFieldErrors(error.fields);
        if (Object.keys(error.fields).length === 0) {
          setFormError(error.message);
        }
      } else {
        setFormError("Could not add this person. Try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="page">
      <header className="page-header">
        <div className="page-header__text">
          <p className="eyebrow">People</p>
          <h1>People</h1>
          <p className="page-subtitle">
            Add the people in your world, then score them against the Role-Fit &amp;
            Execution rubric to see where they fit best.
          </p>
        </div>
        <div className="stat-strip" aria-label="Roster summary">
          <div className="stat">
            <span className="stat__value">{people.length}</span>
            <span className="stat__label">{people.length === 1 ? "person" : "people"}</span>
          </div>
          <div className="stat">
            <span className="stat__value">{evaluatedCount}</span>
            <span className="stat__label">evaluated</span>
          </div>
          <div className="stat">
            <span className="stat__value">{people.length - evaluatedCount}</span>
            <span className="stat__label">to evaluate</span>
          </div>
        </div>
      </header>

      <div className="people-layout">
        <section className="card add-card" aria-labelledby="add-heading">
          <p className="eyebrow">New entry</p>
          <h2 id="add-heading">Add a person</h2>
          <p className="card-subtitle">
            Start with a name and what they do. You can evaluate them right after.
          </p>

          <form onSubmit={handleSubmit} noValidate className="form-stack">
            <div className="field">
              <label htmlFor="person-name">Name</label>
              <input
                id="person-name"
                ref={nameInputRef}
                name="name"
                type="text"
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  clearFieldError("name");
                  setStatusMessage(null);
                }}
                placeholder="e.g. Maya Okafor"
                autoComplete="off"
                maxLength={NAME_MAX_LENGTH}
                aria-invalid={Boolean(fieldErrors.name)}
                aria-describedby={fieldErrors.name ? "person-name-error" : undefined}
              />
              {fieldErrors.name && (
                <p className="field-error" id="person-name-error">
                  {fieldErrors.name}
                </p>
              )}
            </div>

            <div className="field">
              <label htmlFor="person-role">Role</label>
              <input
                id="person-role"
                name="role"
                type="text"
                value={role}
                onChange={(event) => {
                  setRole(event.target.value);
                  clearFieldError("role");
                  setStatusMessage(null);
                }}
                placeholder="e.g. Designer, Developer, Organiser"
                autoComplete="off"
                maxLength={ROLE_MAX_LENGTH}
                aria-invalid={Boolean(fieldErrors.role)}
                aria-describedby={fieldErrors.role ? "person-role-error" : undefined}
              />
              {fieldErrors.role && (
                <p className="field-error" id="person-role-error">
                  {fieldErrors.role}
                </p>
              )}
            </div>

            {formError && (
              <p className="form-alert" role="alert">
                {formError}
              </p>
            )}

            <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
              {submitting ? "Adding…" : "Add person"}
            </button>
            <p className="form-status" role="status" aria-live="polite">
              {statusMessage}
            </p>
          </form>
        </section>

        <section className="roster" aria-labelledby="roster-heading">
          <div className="roster__head">
            <h2 id="roster-heading">Your people</h2>
            {people.length > 0 && (
              <div className="search">
                <label htmlFor="people-search" className="sr-only">
                  Search people
                </label>
                <input
                  id="people-search"
                  name="people-search"
                  type="search"
                  autoComplete="off"
                  placeholder="Search name or role"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </div>
            )}
          </div>

          {people.length === 0 ? (
            <div className="card empty">
              <p className="empty__title">No one here yet</p>
              <p className="empty__text">
                Add your first person with just a name and a role. Once they are on the
                roster, open their card to score the 10 rubric metrics.
              </p>
            </div>
          ) : filteredPeople.length === 0 ? (
            <div className="card empty">
              <p className="empty__title">No matches for “{query.trim()}”</p>
              <p className="empty__text">Try a different name or role.</p>
              <button type="button" className="btn btn-ghost" onClick={() => setQuery("")}>
                Clear search
              </button>
            </div>
          ) : (
            <ul className="people-grid">
              {filteredPeople.map((person) => (
                <PersonCard key={person.id} person={person} />
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
