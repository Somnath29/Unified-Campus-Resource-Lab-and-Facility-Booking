import { LucideIcon } from 'lucide-react';

interface StatCardProps {
  label: string;
  value: string | number;
  meta?: string;
  icon?: LucideIcon;
}

export default function StatCard({ label, value, meta, icon: Icon }: StatCardProps) {
  return (
    <div className="card px-5 py-4">
      <div className="flex items-start justify-between gap-3">
        <p className="stat-label">{label}</p>
        {Icon && <Icon size={15} strokeWidth={1.8} className="shrink-0 text-gray-300" />}
      </div>
      <p className="stat-value mt-2.5">{value}</p>
      {meta && <p className="stat-meta mt-1.5">{meta}</p>}
    </div>
  );
}
