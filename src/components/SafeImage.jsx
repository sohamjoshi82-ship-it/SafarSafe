import React, { useState } from 'react';
import { User } from 'lucide-react';

export const SafeImage = ({ src, alt, className = '', fallbackLabel }) => {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex items-center justify-center bg-[#252A2E] text-[#FFD21F] border border-[#2C3237] font-mono font-bold ${className}`}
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
