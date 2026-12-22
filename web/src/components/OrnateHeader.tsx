import React from 'react';
import { ChevronLeft } from 'lucide-react';

interface HeaderTab {
  key: string;
  label: string;
  badgeDot?: boolean;
}

interface OrnateHeaderProps {
  title?: React.ReactNode;
  tabs?: HeaderTab[];
  activeTab?: string;
  onTabChange?: (key: string) => void;
  onBack?: () => void;
  rightElement?: React.ReactNode;
  variant?: 'gold' | 'emerald';
}

export function OrnateHeader({
  title,
  tabs,
  activeTab,
  onTabChange,
  onBack,
  rightElement,
  variant = 'gold',
}: OrnateHeaderProps) {
  return (
    <header className={`ornate-header ${variant === 'emerald' ? 'emerald' : ''}`}>
      <div className="header-row">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 }}>
          {onBack ? (
            <button className="back-btn ap-tap" onClick={onBack} aria-label="Back">
              <ChevronLeft size={21} strokeWidth={2.5} />
            </button>
          ) : null}

          {title ? (
            <span
              style={{
                fontSize: 16.5,
                fontWeight: 700,
                letterSpacing: '-0.02em',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 7,
                minWidth: 0,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {title}
            </span>
          ) : null}

          {tabs && tabs.length > 0 ? (
            <div className="header-tabs">
              {tabs.map((t) => {
                const active = t.key === activeTab;
                return (
                  <button
                    key={t.key}
                    onClick={() => onTabChange?.(t.key)}
                    className={`header-tab-btn ${active ? 'active' : ''}`}
                  >
                    <span>{t.label}</span>
                    {t.badgeDot ? <span className="badge-dot" /> : null}
                    {active ? <span className="tab-underline" /> : null}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
          {rightElement}
        </div>
      </div>
    </header>
  );
}
