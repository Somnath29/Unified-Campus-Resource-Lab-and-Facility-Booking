import { ReactNode } from 'react';
import { Link } from 'react-router-dom';

export interface Crumb {
  label: string;
  to?: string;
}

interface PageHeaderProps {
  crumbs: Crumb[];
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}

/**
 * Page heading block used by every screen: small breadcrumb, bold title,
 * muted subtitle and the action cluster on the right.
 */
export default function PageHeader({ crumbs, title, subtitle, actions }: PageHeaderProps) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <nav className="flex flex-wrap items-center gap-1.5 text-[10.5px] text-gray-400">
          {crumbs.map((crumb, index) => (
            <span key={`${crumb.label}-${index}`} className="flex items-center gap-1.5">
              {index > 0 && <span className="text-gray-300">/</span>}
              {crumb.to ? (
                <Link to={crumb.to} className="transition-colors hover:text-primary">
                  {crumb.label}
                </Link>
              ) : (
                <span className="font-medium text-primary">{crumb.label}</span>
              )}
            </span>
          ))}
        </nav>
        <h1 className="mt-1 text-[21px] font-bold leading-tight tracking-tight text-ink">{title}</h1>
        {subtitle && <p className="mt-1 text-[12px] text-gray-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
