"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  ApiError,
  clearEvaluationRequest,
  saveEvaluationRequest,
} from "@/lib/client/people-api";
import { ValidationError } from "@/lib/domain/errors";
import {
  BEST_SKILL_MAX_LENGTH,
  NOTES_MAX_LENGTH,
  parseEvaluationDraft,
  type Evaluation,
  type EvaluationDraft,
  type Person,
} from "@/lib/domain/person";
import {
  METRIC_IDS,
  RUBRIC_METRICS,
  assess,
  type Assessment,
  type MetricId,
  type MetricScores,
  type Score,
} from "@/lib/domain/rubric";

export interface DraftState {
  assessment: Assessment | null;
  dirty: boolean;
  bestSkill: string;
}

interface EvaluationFormProps {
  personId: string;
  saved: Evaluation | null;
  statusMessage: string | null;
  onSaved: (person: Person) => void;
  onCleared: (person: Person) => void;
  onDraftChange: (draft: DraftState) => void;
}

const SCORE_VALUES: readonly Score[] = [1, 2, 3, 4, 5];

type PartialScores = Partial<Record<MetricId, Score>>;

function toneForScore(value: Score): "low" | "mid" | "high" {
  if (value <= 2) {
    return "low";
  }
  return value === 3 ? "mid" : "high";
}

export function EvaluationForm({
  personId,
  saved,
  statusMessage,
  onSaved,
  onCleared,
  onDraftChange,
}: EvaluationFormProps) {
  // The parent remounts this form (via `key`) whenever the saved evaluation
  // changes, so local state is always seeded from the latest saved values.
  const [scores, setScores] = useState<PartialScores>(() =>
    saved ? { ...saved.scores } : {},
  );
  const [bestSkill, setBestSkill] = useState(saved?.bestSkill ?? "");
  const [notes, setNotes] = useState(saved?.notes ?? "");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<"saving" | "clearing" | null>(null);

  const selectedCount = METRIC_IDS.filter((id) => scores[id] !== undefined).length;

  const assessment = useMemo(() => {
    if (METRIC_IDS.some((id) => scores[id] === undefined)) {
      return null;
    }
    return assess(scores as MetricScores);
  }, [scores]);

  const dirty = useMemo(() => {
    if (!saved) {
      return selectedCount > 0 || bestSkill.trim() !== "" || notes.trim() !== "";
    }
    for (const id of METRIC_IDS) {
      if (scores[id] !== saved.scores[id]) {
        return true;
      }
    }
    return bestSkill !== saved.bestSkill || notes !== saved.notes;
  }, [saved, scores, bestSkill, notes, selectedCount]);

  useEffect(() => {
    onDraftChange({ assessment, dirty, bestSkill });
  }, [assessment, dirty, bestSkill, onDraftChange]);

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

  function handleScoreChange(metricId: MetricId, value: Score) {
    setScores((previous) => ({ ...previous, [metricId]: value }));
    clearFieldError(`scores.${metricId}`);
  }

  function resetFromSaved() {
    setScores(saved ? { ...saved.scores } : {});
    setBestSkill(saved?.bestSkill ?? "");
    setNotes(saved?.notes ?? "");
    setFieldErrors({});
    setFormError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pendingAction !== null) {
      return;
    }
    setFormError(null);

    let draft: EvaluationDraft;
    try {
      draft = parseEvaluationDraft({ scores, bestSkill, notes });
    } catch (error) {
      if (error instanceof ValidationError) {
        setFieldErrors(error.fields);
        const hasScoreErrors = Object.keys(error.fields).some((key) =>
          key.startsWith("scores."),
        );
        setFormError(
          hasScoreErrors
            ? "Score all 10 metrics before saving."
            : "Check the highlighted fields before saving.",
        );
        return;
      }
      throw error;
    }

    setPendingAction("saving");
    try {
      const updated = await saveEvaluationRequest(personId, draft);
      setFieldErrors({});
      onSaved(updated);
    } catch (error) {
      if (error instanceof ApiError) {
        setFieldErrors(error.fields);
        setFormError(error.message);
      } else {
        setFormError("Could not save the evaluation. Try again.");
      }
    } finally {
      setPendingAction(null);
    }
  }

  async function handleClear() {
    if (pendingAction !== null) {
      return;
    }
    setPendingAction("clearing");
    setFormError(null);
    try {
      const updated = await clearEvaluationRequest(personId);
      onCleared(updated);
    } catch (error) {
      setFormError(
        error instanceof ApiError
          ? error.message
          : "Could not clear the evaluation. Try again.",
      );
    } finally {
      setPendingAction(null);
    }
  }

  const busy = pendingAction !== null;

  return (
    <section className="card evaluation" aria-labelledby="evaluation-heading">
      <header className="evaluation__head">
        <p className="eyebrow">Evaluation</p>
        <h2 id="evaluation-heading">Score against the rubric</h2>
        <p className="evaluation__subtitle">
          Score each metric from 1 to 5 using past experience, not guesses. Focus on
          observable behavior rather than personality or grades. Each line shows what a 5
          looks like.
        </p>
      </header>

      <form onSubmit={handleSubmit} noValidate className="evaluation__form">
        <div className="metric-list">
          {RUBRIC_METRICS.map((metric) => {
            const selected = scores[metric.id];
            const error = fieldErrors[`scores.${metric.id}`];
            const nameId = `metric-${metric.id}`;
            const errorId = `metric-error-${metric.id}`;
            return (
              <div
                key={metric.id}
                className={`metric${error ? " metric--invalid" : ""}`}
                data-metric={metric.id}
              >
                <div className="metric__info">
                  <span className="metric__number" aria-hidden="true">
                    {String(metric.number).padStart(2, "0")}
                  </span>
                  <div className="metric__text">
                    <h3 className="metric__name" id={nameId}>
                      {metric.name}
                    </h3>
                    <p className="metric__question">{metric.question}</p>
                    <p className="metric__anchor">
                      <span className="metric__anchor-tag">5</span>
                      {metric.whatA5LooksLike}
                    </p>
                  </div>
                </div>

                <div
                  className="metric__score"
                  role="radiogroup"
                  aria-labelledby={nameId}
                  aria-describedby={error ? errorId : undefined}
                >
                  {SCORE_VALUES.map((value) => (
                    <label
                      key={value}
                      className="score-option"
                      data-tone={toneForScore(value)}
                    >
                      <input
                        type="radio"
                        className="sr-only"
                        name={`score-${metric.id}`}
                        value={value}
                        checked={selected === value}
                        onChange={() => handleScoreChange(metric.id, value)}
                        aria-label={`${metric.name}: ${value} out of 5`}
                      />
                      <span aria-hidden="true">{value}</span>
                    </label>
                  ))}
                  <span className="metric__chosen" aria-hidden="true">
                    {selected !== undefined ? `${selected}/5` : "–"}
                  </span>
                </div>

                {error && (
                  <p className="field-error metric__error" id={errorId}>
                    {error}
                  </p>
                )}
              </div>
            );
          })}
        </div>

        <div className="evaluation__text-fields">
          <div className="field">
            <label htmlFor="best-skill">
              Best skill (spike) <span className="field__optional">optional</span>
            </label>
            <input
              id="best-skill"
              name="bestSkill"
              type="text"
              value={bestSkill}
              onChange={(event) => {
                setBestSkill(event.target.value);
                clearFieldError("bestSkill");
              }}
              placeholder="e.g. Visual design, presenting, logistics"
              maxLength={BEST_SKILL_MAX_LENGTH}
              aria-invalid={Boolean(fieldErrors.bestSkill)}
              aria-describedby={fieldErrors.bestSkill ? "best-skill-error" : undefined}
            />
            {fieldErrors.bestSkill && (
              <p className="field-error" id="best-skill-error">
                {fieldErrors.bestSkill}
              </p>
            )}
          </div>

          <div className="field">
            <label htmlFor="notes">
              Notes <span className="field__optional">optional</span>
            </label>
            <textarea
              id="notes"
              name="notes"
              rows={3}
              value={notes}
              onChange={(event) => {
                setNotes(event.target.value);
                clearFieldError("notes");
              }}
              placeholder="Concrete examples you have seen — what went well, what slipped."
              maxLength={NOTES_MAX_LENGTH}
              aria-invalid={Boolean(fieldErrors.notes)}
              aria-describedby={fieldErrors.notes ? "notes-error" : undefined}
            />
            {fieldErrors.notes && (
              <p className="field-error" id="notes-error">
                {fieldErrors.notes}
              </p>
            )}
          </div>
        </div>

        {formError && (
          <p className="form-alert" role="alert">
            {formError}
          </p>
        )}

        <div className="evaluation__footer">
          <p className="form-progress" aria-live="polite">
            {selectedCount} of 10 metrics scored
          </p>
          <div className="evaluation__actions">
            {saved && dirty && (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={resetFromSaved}
                disabled={busy}
              >
                Discard changes
              </button>
            )}
            {saved && (
              <button
                type="button"
                className="btn btn-ghost btn-ghost--danger"
                onClick={handleClear}
                disabled={busy}
              >
                {pendingAction === "clearing" ? "Clearing…" : "Clear evaluation"}
              </button>
            )}
            <button
              type="submit"
              className="btn btn-primary"
              disabled={selectedCount < METRIC_IDS.length || busy}
            >
              {pendingAction === "saving"
                ? "Saving…"
                : saved
                  ? "Update evaluation"
                  : "Save evaluation"}
            </button>
          </div>
        </div>

        <p className="form-status" role="status" aria-live="polite">
          {statusMessage}
        </p>
      </form>
    </section>
  );
}
