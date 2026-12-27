interface AvatarProps {
  displayName: string;
  avatarUrl: string;
  size?: number;
  className?: string;
}

const palette = [
  'bg-sky-500', 'bg-emerald-500', 'bg-amber-500', 'bg-rose-500',
  'bg-violet-500', 'bg-cyan-500', 'bg-orange-500', 'bg-teal-500',
];

export default function Avatar({ displayName, avatarUrl, size = 40, className = '' }: AvatarProps) {
  const initials = (displayName || '?')
    .split(' ')
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();

  let hash = 0;
  for (let i = 0; i < displayName.length; i++) {
    hash = (hash * 31 + displayName.charCodeAt(i)) >>> 0;
  }
  const bg = palette[hash % palette.length];

  if (avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt={displayName}
        width={size}
        height={size}
        style={{ width: size, height: size }}
        className={`rounded-full object-cover shrink-0 ${className}`}
      />
    );
  }

  return (
    <div
      style={{ width: size, height: size, fontSize: size * 0.38 }}
      className={`${bg} rounded-full flex items-center justify-center text-white font-semibold shrink-0 ${className}`}
    >
      {initials || '?'}
    </div>
  );
}
