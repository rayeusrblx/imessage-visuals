import React from 'react';

interface AvatarProps {
  src?: string | null;
  name?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  sm: 'h-9 w-9 text-[15px]',
  md: 'h-11 w-11 text-[19px]',
  lg: 'h-12 w-12 text-[22px]',
  xl: 'h-20 w-20 text-[34px]',
};

export function getAvatarInitial(name?: string): string {
  const trimmed = (name || '').trim();
  if (!trimmed) return '?';
  const match = trimmed.match(/[A-Za-z0-9]/);
  return match ? match[0].toUpperCase() : Array.from(trimmed)[0].toUpperCase();
}

export const Avatar: React.FC<AvatarProps> = ({ src, name, size = 'md', className = '' }) => {
  return (
    <div
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-b from-[#9A9AA0] to-[#7F7F85] font-bold tracking-tight text-white ${SIZE_CLASSES[size]} ${className}`}
    >
      {src ? (
        <img
          src={src}
          alt={name || 'Avatar'}
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover"
        />
      ) : (
        <span>{getAvatarInitial(name)}</span>
      )}
    </div>
  );
};
