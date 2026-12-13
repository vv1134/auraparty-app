interface AvatarDisplayProps {
  avatarUrl?: string | null;
  size?: number;
  fallback?: string;
}

export function isImageAvatar(value?: string | null): boolean {
  if (!value) return false;
  return (
    value.startsWith('/uploads/') ||
    value.startsWith('http://') ||
    value.startsWith('https://') ||
    value.startsWith('data:image/')
  );
}

export function AvatarDisplay({
  avatarUrl,
  size = 44,
  fallback = '🎧',
}: AvatarDisplayProps) {
  if (isImageAvatar(avatarUrl)) {
    return (
      <img
        src={avatarUrl!}
        alt="Profile"
        style={{
          width: size,
          height: size,
          borderRadius: '50%',
          objectFit: 'cover',
          display: 'block',
        }}
      />
    );
  }
  return (
    <span
      style={{
        fontSize: Math.round(size * 0.56),
        lineHeight: 1,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {avatarUrl || fallback}
    </span>
  );
}
