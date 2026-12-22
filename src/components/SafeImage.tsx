import { useState } from 'react';

interface SafeImageProps {
  src: string;
  alt: string;
  fallbackGradient?: string;
  className?: string;
  wrapperClassName?: string;
}

export function SafeImage({
  src,
  alt,
  fallbackGradient = 'from-blue-600 to-teal-500',
  className = 'w-full h-full object-cover',
  wrapperClassName = '',
}: SafeImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`w-full h-full bg-gradient-to-br ${fallbackGradient} ${wrapperClassName}`}
        role="img"
        aria-label={alt}
      />
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
