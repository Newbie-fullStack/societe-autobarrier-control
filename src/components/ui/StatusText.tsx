import { AlertTriangle, CheckCircle2, Clock, PauseCircle, XCircle } from 'lucide-react';

interface StatusTextProps {
  status: string;
  label: string;
}

export function StatusText({ status, label }: StatusTextProps) {
  const normalized = status.toLowerCase();

  if (['active', 'on_mission', 'present', 'approved', 'accepted', 'fulfilled', 'resolved', 'closed'].includes(normalized)) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        <span>{label}</span>
      </span>
    );
  }

  if (['late', 'pending', 'screening', 'interview', 'test', 'in_progress', 'investigating', 'medium', 'available'].includes(normalized)) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400 whitespace-nowrap">
        <Clock className="w-3.5 h-3.5 shrink-0" />
        <span>{label}</span>
      </span>
    );
  }

  if (['absent', 'rejected', 'suspended', 'exited', 'high', 'critical', 'open'].includes(normalized)) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 dark:text-red-400 whitespace-nowrap">
        {normalized === 'high' || normalized === 'critical' || normalized === 'open' ? (
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
        ) : (
          <XCircle className="w-3.5 h-3.5 shrink-0" />
        )}
        <span>{label}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap">
      <PauseCircle className="w-3.5 h-3.5 shrink-0" />
      <span>{label}</span>
    </span>
  );
}
