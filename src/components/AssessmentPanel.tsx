import {
  INDEPENDENCE_METRICS,
  RELIABILITY_METRICS,
  RUBRIC_METRICS,
  type Assessment,
  type MetricId,
} from "@/lib/domain/rubric";
import { formatDate, formatScore } from "@/lib/format";

interface AssessmentPanelProps {
  assessment: Assessment | null;
  bestSkill?: string;
  updatedAt?: string | null;
  pending?: boolean;
}

const METRIC_NUMBERS = new Map(RUBRIC_METRICS.map((metric) => [metric.id, metric.number]));

function numbersFor(ids: readonly MetricId[]): string {
  return ids.map((id) => METRIC_NUMBERS.get(id) ?? id).join(", ");
}

const RELIABILITY_NUMBERS = numbersFor(RELIABILITY_METRICS);
const INDEPENDENCE_NUMBERS = numbersFor(INDEPENDENCE_METRICS);

interface CompositeRowProps {
  label: string;
  score: number;
  band: "high" | "lower";
  metrics: string;
}

function CompositeRow({ label, score, band, metrics }: CompositeRowProps) {
  const percent = Math.max(0, Math.min(100, (score / 5) * 100));
  return (
    <div className="composite">
      <div className="composite__row">
        <dt className="composite__label">{label}</dt>
        <dd className="composite__reading">
          <span className="composite__value">{formatScore(score)}</span>
          <span className="composite__max">/ 5</span>
        </dd>
      </div>
      <div
        className="meter"
        role="img"
        aria-label={`${label}: ${formatScore(score)} out of 5, ${band === "high" ? "high" : "lower"} band`}
      >
        <span className={`meter__fill meter__fill--${band}`} style={{ width: `${percent}%` }} />
        <span className="meter__threshold" style={{ left: "70%" }} />
      </div>
      <p className="composite__hint">
        Metrics {metrics} · {band === "high" ? "High" : "Lower"} band
      </p>
    </div>
  );
}

export function AssessmentPanel({
  assessment,
  bestSkill,
  updatedAt,
  pending = false,
}: AssessmentPanelProps) {
  return (
    <section
      className={`card assessment${pending ? " assessment--pending" : ""}`}
      aria-labelledby="assessment-heading"
    >
      <header className="assessment__head">
        <p className="eyebrow">{pending ? "Live preview" : "Current assessment"}</p>
        {assessment ? (
          <>
            <h2 className="assessment__title" id="assessment-heading">
              {assessment.profile.name}
            </h2>
            <p className="assessment__tasks">{assessment.profile.tasksAndBoundaries}</p>
          </>
        ) : (
          <h2 className="assessment__title" id="assessment-heading">
            Not evaluated yet
          </h2>
        )}
      </header>

      {assessment ? (
        <>
          <dl className="composite-list">
            <CompositeRow
              label="Reliability"
              score={assessment.reliability}
              band={assessment.reliabilityBand}
              metrics={RELIABILITY_NUMBERS}
            />
            <CompositeRow
              label="Independence & Skill"
              score={assessment.independence}
              band={assessment.independenceBand}
              metrics={INDEPENDENCE_NUMBERS}
            />
          </dl>

          {assessment.bandwidthNote && (
            <p className="guardrail" role="note">
              <span className="guardrail__tag">Bandwidth guardrail</span>
              {assessment.bandwidthNote}
            </p>
          )}

          {bestSkill && bestSkill.trim().length > 0 && (
            <div className="assessment__skill">
              <span className="assessment__skill-label">Best skill</span>
              <span className="assessment__skill-value">{bestSkill}</span>
            </div>
          )}

          <footer className="assessment__foot">
            <span>Overall average {formatScore(assessment.overallAverage)} / 5</span>
            <span>
              {pending
                ? "Not saved yet"
                : updatedAt
                  ? `Scored ${formatDate(updatedAt)}`
                  : null}
            </span>
          </footer>
        </>
      ) : (
        <div className="assessment__empty">
          <p>
            Score all 10 metrics to turn two numbers into an assigned role. The rubric
            deliberately avoids a single overall score.
          </p>
          <ul className="formula-list">
            <li>
              <span className="formula-list__name">Reliability</span>
              <span className="formula-list__detail">
                average of metrics {RELIABILITY_NUMBERS}
              </span>
            </li>
            <li>
              <span className="formula-list__name">Independence &amp; Skill</span>
              <span className="formula-list__detail">
                average of metrics {INDEPENDENCE_NUMBERS}
              </span>
            </li>
            <li>
              <span className="formula-list__name">Cut-off</span>
              <span className="formula-list__detail">3.5 or above counts as high</span>
            </li>
          </ul>
        </div>
      )}
    </section>
  );
}
