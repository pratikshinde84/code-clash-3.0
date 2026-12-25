import React from 'react';

export function Skeleton({ className = '' }) {
  return <div className={`cc-skeleton ${className}`} />;
}

export function CardSkeleton() {
  return (
    <div className="cc-card p-6 space-y-4">
      <div className="flex items-center justify-between">
        <Skeleton className="h-12 w-12 !rounded-2xl" />
        <Skeleton className="h-5 w-24" />
      </div>
      <Skeleton className="h-4 w-2/3" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-4/5" />
      <Skeleton className="h-10 w-full !rounded-xl" />
    </div>
  );
}

export function StatSkeleton() {
  return (
    <div className="cc-card p-5 space-y-3">
      <Skeleton className="h-3 w-1/2" />
      <Skeleton className="h-8 w-16" />
    </div>
  );
}

export function TableSkeleton({ rows = 6, cols = 6 }) {
  return (
    <div className="cc-card overflow-hidden">
      <div className="border-b border-white/10 px-4 py-3 flex gap-4">
        {Array.from({ length: cols }).map((_, c) => (
          <Skeleton key={c} className="h-3 flex-1" />
        ))}
      </div>
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="border-b border-white/5 px-4 py-4 flex gap-4">
          {Array.from({ length: cols }).map((_, c) => (
            <Skeleton key={c} className="h-4 flex-1" />
          ))}
        </div>
      ))}
    </div>
  );
}

export default Skeleton;
