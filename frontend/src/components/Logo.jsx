import React from 'react';
import { Zap } from 'lucide-react';

export default function Logo({ size = 'md' }) {
  const dims = size === 'lg' ? 'h-12 w-12' : 'h-9 w-9';
  const title = size === 'lg' ? 'text-3xl' : 'text-xl';
  return (
    <div className="flex items-center gap-3">
      <div className={`${dims} rounded-xl bg-gradient-to-br from-violet-600 to-blue-600 flex items-center justify-center shadow-lg shadow-violet-900/50`}>
        <Zap className="h-1/2 w-1/2 text-white" strokeWidth={2.5} />
      </div>
      <div className="leading-tight">
        <div className={`${title} font-extrabold tracking-tight bg-gradient-to-r from-violet-300 via-blue-300 to-violet-300 bg-clip-text text-transparent`}>
          CODE CLASH
        </div>
        <div className="text-[10px] uppercase tracking-[0.25em] text-slate-400">Coding Competition</div>
      </div>
    </div>
  );
}
