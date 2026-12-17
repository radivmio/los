import { ROLE_PROFILES, type ProfileId } from "@/lib/domain/rubric";

const PROFILE_NAMES = new Map(ROLE_PROFILES.map((profile) => [profile.id, profile.name]));

interface ProfileBadgeProps {
  profileId: ProfileId;
}

export function ProfileBadge({ profileId }: ProfileBadgeProps) {
  return (
    <span className={`profile-badge profile-badge--${profileId}`}>
      {PROFILE_NAMES.get(profileId) ?? profileId}
    </span>
  );
}
