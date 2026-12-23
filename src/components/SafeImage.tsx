import React, { useState } from 'react';
import { User } from 'lucide-react';

interface SafeImageProps {
  src: string | null | undefined;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export const SafeImage: React.FC<SafeImageProps> = ({ src, alt, className = '', fallbackLabel }) => {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex items-center justify-center bg-slate-100 text-slate-500 font-semibold ${className}`}
        role="img"
        aria-label={alt}
      >
        {fallbackLabel ? (
          <span className="text-sm">{fallbackLabel.slice(0, 2).toUpperCase()}</span>
        ) : (
          <User className="w-5 h-5" />
        )}
      </div>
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
};
