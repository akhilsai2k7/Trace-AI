import React, { useState } from 'react';
import { PackageSearch } from 'lucide-react';

interface EvidenceImageProps {
  src?: string;
  alt: string;
  category?: string;
  className?: string;
}

export function EvidenceImage({ src, alt, category, className = '' }: EvidenceImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#0C1428] border border-slate-800/80 text-slate-400 p-4 select-none ${className}`}
        role="img"
        aria-label={alt}
      >
        <PackageSearch className="w-7 h-7 text-cyan-400/70 mb-2" aria-hidden="true" />
        <span className="text-xs font-medium text-slate-300 text-center line-clamp-1">
          {category || 'Registered Item'}
        </span>
        <span className="text-[11px] text-slate-500 mt-0.5">Visual evidence pending</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover bg-[#0C1428] ${className}`}
    />
  );
}
