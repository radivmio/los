import { avatarTone, getInitials } from "@/lib/format";

const SIZE_CLASS = {
  sm: "avatar--sm",
  md: "avatar--md",
  lg: "avatar--lg",
} as const;

interface AvatarProps {
  name: string;
  size?: keyof typeof SIZE_CLASS;
}

export function Avatar({ name, size = "md" }: AvatarProps) {
  return (
    <span
      className={`avatar ${SIZE_CLASS[size]} avatar--tone-${avatarTone(name)}`}
      aria-hidden="true"
    >
      {getInitials(name)}
    </span>
  );
}
