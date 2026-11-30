import { useState } from 'react';
import { FileBox } from 'lucide-react';

interface MediaThumbProps {
  src?: string | null;
  alt: string;
  className?: string;
}

export function MediaThumb({ src, alt, className = '' }: MediaThumbProps) {
  const [errored, setErrored] = useState(false);

  if (!src || errored) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-zinc-100 text-zinc-400 dark:bg-zinc-900 dark:text-zinc-600 ${className}`}
        aria-label={alt}
      >
        <FileBox className="h-8 w-8 stroke-[1.5]" />
        <span className="mt-2 max-w-[80%] truncate text-xs font-medium text-zinc-500 dark:text-zinc-400">
          {alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setErrored(true)}
      className={`object-cover ${className}`}
    />
  );
}
