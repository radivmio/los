import { ROLE_PROFILES } from "@/lib/domain/rubric";
import { ProfileBadge } from "./ProfileBadge";

export function RubricReference() {
  return (
    <details className="card rubric-ref">
      <summary className="rubric-ref__summary">How roles are assigned</summary>
      <p className="rubric-ref__intro">
        Reliability is the average of metrics 1, 2, 3, 5 and 8. Independence &amp; Skill is
        the average of metrics 4 and 6. Each average splits at 3.5 into high or lower.
      </p>
      <ul className="rubric-ref__list">
        {ROLE_PROFILES.map((profile) => (
          <li key={profile.id} className="rubric-ref__item">
            <ProfileBadge profileId={profile.id} />
            <p>{profile.tasksAndBoundaries}</p>
          </li>
        ))}
      </ul>
      <p className="rubric-ref__guardrail">
        Always check metric 10 (Current Bandwidth) before assigning heavy roles, and keep
        “good friend” separate from “good teammate”.
      </p>
    </details>
  );
}
