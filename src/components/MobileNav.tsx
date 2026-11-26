import {FolderOpen, Home, LayoutGrid, Sliders} from 'lucide-react';
import {useI18n} from '../i18n';
import type {MobileTab} from '../types/connect';

interface MobileNavProps {
  activeTab: MobileTab;
  onChangeTab: (tab: MobileTab) => void;
  unreadNotificationsCount?: number;
}

export function MobileNav({
  activeTab,
  onChangeTab,
  unreadNotificationsCount = 0,
}: MobileNavProps) {
  const {t} = useI18n();

  const tabs: Array<{
    id: MobileTab;
    label: string;
    icon: typeof Home;
  }> = [
    {id: 'home', label: t.nav.home, icon: Home},
    {id: 'control', label: t.nav.control, icon: Sliders},
    {id: 'files', label: t.nav.files, icon: FolderOpen},
    {id: 'more', label: t.nav.more, icon: LayoutGrid},
  ];

  return (
    <nav
      aria-label={t.nav.ariaLabel}
      className="shrink-0 w-full bg-[#0E0E13]/95 backdrop-blur-md border-t border-zinc-800/90 px-2 py-1.5 grid grid-cols-4 gap-1"
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const isActive = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChangeTab(tab.id)}
            aria-current={isActive ? 'page' : undefined}
            className={`relative min-h-[48px] rounded-xl flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
              isActive
                ? 'text-white bg-[#191922]'
                : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
            }`}
            style={
              isActive
                ? {
                    boxShadow: 'inset 0 1px 0 rgba(var(--accent-rgb), 0.45)',
                  }
                : undefined
            }
          >
            <div className="relative">
              <Icon
                className="w-5 h-5"
                style={isActive ? {color: 'var(--accent-color)'} : undefined}
              />
              {tab.id === 'more' && unreadNotificationsCount > 0 && (
                <span
                  className="absolute -top-1 -right-1.5 min-w-[14px] h-[14px] px-1 rounded-full text-[9px] font-bold text-white flex items-center justify-center tabular-nums"
                  style={{backgroundColor: 'var(--accent-color)'}}
                >
                  {unreadNotificationsCount}
                </span>
              )}
            </div>
            <span className="text-[11px] font-medium leading-none whitespace-nowrap">
              {tab.label}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
