import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AquaBackdrop } from '../design/AquaBackdrop';
import {
  IconContrast,
  IconDroplet,
  IconField,
  IconLog,
  IconMonitor,
  IconMoon,
  IconOverview,
  IconPause,
  IconPlan,
  IconPlay,
  IconResident,
  IconScenarios,
  IconStep,
  IconSun,
  IconWaves,
} from '../design/Icons';
import { FieldScreen } from '../features/field/FieldScreen';
import { LogReportScreen } from '../features/log/LogReportScreen';
import { OverviewScreen } from '../features/overview/OverviewScreen';
import { PlanScreen } from '../features/plan/PlanScreen';
import { ResidentScreen } from '../features/resident/ResidentScreen';
import { ScenariosScreen } from '../features/scenarios/ScenariosScreen';
import { ZoneDetailScreen } from '../features/zone/ZoneDetailScreen';
import { controlClock, fetchOverview } from '../lib/api';
import type { PlanResponse } from '../lib/types';
import { useAppearance, type ThemeMode } from './theme';

type View = 'overview' | 'zone' | 'plan' | 'scenarios' | 'field' | 'resident' | 'log';

interface NavItem {
  id: View;
  label: string;
  group: 'Intelligence' | 'Operations' | 'Public';
  icon: ReactNode;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Overview', group: 'Intelligence', icon: <IconOverview /> },
  { id: 'plan', label: 'Distribution plan', group: 'Intelligence', icon: <IconPlan /> },
  { id: 'scenarios', label: 'Scenarios', group: 'Operations', icon: <IconScenarios /> },
  { id: 'field', label: 'Field crew', group: 'Operations', icon: <IconField /> },
  { id: 'log', label: 'Log & accuracy', group: 'Operations', icon: <IconLog /> },
  { id: 'resident', label: 'Resident view', group: 'Public', icon: <IconResident /> },
];

const VIEW_TITLE: Record<View, string> = {
  overview: 'Aqua overview',
  zone: 'Zone intelligence',
  plan: 'Distribution plan',
  scenarios: 'Scenario simulator',
  field: 'Field operations',
  resident: 'Resident portal',
  log: 'Audit log & accuracy',
};

const THEME_OPTIONS: { id: ThemeMode; label: string; icon: ReactNode }[] = [
  { id: 'dark', label: 'Dark', icon: <IconMoon size={13} /> },
  { id: 'light', label: 'Light', icon: <IconSun size={13} /> },
  { id: 'high-contrast', label: 'Contrast', icon: <IconContrast size={13} /> },
  { id: 'system', label: 'System', icon: <IconMonitor size={13} /> },
];

export function App() {
  const queryClient = useQueryClient();
  const { themeMode, setThemeMode, bgAnimation, setBgAnimation } = useAppearance();
  const [view, setView] = useState<View>('overview');
  const [selectedZoneId, setSelectedZoneId] = useState<string>('Z2');
  const [activePlan, setActivePlan] = useState<PlanResponse | null>(null);
  const [showAppearance, setShowAppearance] = useState(false);

  const overviewQ = useQuery({
    queryKey: ['overview'],
    queryFn: fetchOverview,
    refetchInterval: (q) => (q.state.data?.clock.playing ? 2000 : false),
  });

  const clockMut = useMutation({
    mutationFn: (action: 'play' | 'pause' | 'step' | 'reset') => controlClock(action, 1),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['overview'] });
      queryClient.invalidateQueries({ queryKey: ['zone-readings'] });
      queryClient.invalidateQueries({ queryKey: ['zone-forecast'] });
      queryClient.invalidateQueries({ queryKey: ['zone-night-flow'] });
      queryClient.invalidateQueries({ queryKey: ['alerts'] });
    },
  });

  const clock = overviewQ.data?.clock;
  const openCount = overviewQ.data?.needs_action.length ?? 0;
  const selectedZoneMeta = overviewQ.data?.zones.find((z) => z.id === selectedZoneId);

  const openZone = (zoneId: string) => {
    setSelectedZoneId(zoneId);
    setView('zone');
  };

  const isActive = (id: View) => view === id || (id === 'overview' && view === 'zone');

  const railBtnStyle = (active: boolean): React.CSSProperties => ({
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '10px',
    width: '100%',
    padding: '9px 11px',
    borderRadius: '8px',
    border: active ? '1px solid rgba(54, 200, 242, 0.35)' : '1px solid transparent',
    background: active
      ? 'linear-gradient(90deg, rgba(54, 200, 242, 0.16) 0%, rgba(116, 85, 247, 0.10) 100%)'
      : 'transparent',
    color: active ? 'var(--rail-accent)' : 'var(--rail-ink)',
    fontSize: '13px',
    fontWeight: active ? 600 : 500,
    cursor: 'pointer',
    textAlign: 'left',
    transition: 'background-color 150ms ease, border-color 150ms ease',
  });

  const ctrlBtnStyle: React.CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    padding: '5px 10px',
    borderRadius: '8px',
    border: '1px solid var(--line-strong)',
    background: 'var(--surface-elevated)',
    color: 'var(--ink)',
    fontSize: '12px',
    fontWeight: 600,
    cursor: 'pointer',
    minHeight: '32px',
    whiteSpace: 'nowrap',
  };

  const groups: Array<NavItem['group']> = ['Intelligence', 'Operations', 'Public'];

  return (
    <>
      <AquaBackdrop />
      <div className="neer-shell">
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>

        {/* Desktop Sidebar Rail */}
        <aside className="neer-rail" aria-label="Workspace navigation">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '11px',
              padding: '4px 8px 18px',
              borderBottom: '1px solid var(--rail-border)',
              marginBottom: '16px',
            }}
          >
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '10px',
                background: 'linear-gradient(135deg, rgba(54, 200, 242, 0.25) 0%, rgba(116, 85, 247, 0.25) 100%)',
                border: '1px solid rgba(54, 200, 242, 0.42)',
                color: '#36C8F2',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                boxShadow: '0 0 18px rgba(54, 200, 242, 0.16)',
              }}
            >
              <IconDroplet size={19} />
            </div>
            <div>
              <h1 style={{ fontSize: '18px', fontWeight: 700, color: '#F2F7FF', lineHeight: 1.1 }}>
                Neer
              </h1>
              <div style={{ fontSize: '10.5px', color: '#8BDCFB', letterSpacing: '0.07em', textTransform: 'uppercase', fontWeight: 600 }}>
                Aqua Intelligence
              </div>
            </div>
          </div>

          <nav aria-label="Primary" style={{ display: 'flex', flexDirection: 'column', gap: '18px', flex: 1 }}>
            {groups.map((grp) => (
              <div key={grp} style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                <div
                  style={{
                    fontSize: '10px',
                    fontWeight: 700,
                    letterSpacing: '0.09em',
                    textTransform: 'uppercase',
                    color: 'var(--rail-muted)',
                    padding: '0 10px 4px',
                  }}
                >
                  {grp}
                </div>
                {NAV_ITEMS.filter((i) => i.group === grp).map((item) => {
                  const active = isActive(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setView(item.id)}
                      style={railBtnStyle(active)}
                      aria-current={active ? 'page' : undefined}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '10px' }}>
                        {item.icon}
                        <span style={{ color: active ? '#FFFFFF' : 'var(--rail-ink)' }}>{item.label}</span>
                      </span>
                      {item.id === 'overview' && openCount > 0 && (
                        <span
                          className="tabular-nums"
                          style={{
                            fontSize: '11px',
                            fontWeight: 700,
                            padding: '1px 7px',
                            borderRadius: '999px',
                            background: 'rgba(255, 107, 107, 0.22)',
                            color: '#FF8A8A',
                            border: '1px solid rgba(255, 107, 107, 0.4)',
                          }}
                        >
                          {openCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>

          {/* Compact Appearance Drawer in Sidebar */}
          <div
            style={{
              marginTop: '14px',
              padding: '10px',
              borderRadius: '10px',
              background: 'rgba(255, 255, 255, 0.03)',
              border: '1px solid var(--rail-border)',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            <div style={{ fontSize: '10px', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--rail-muted)' }}>
              Appearance
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px' }}>
              {THEME_OPTIONS.map((opt) => {
                const selected = themeMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setThemeMode(opt.id)}
                    aria-pressed={selected}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '5px',
                      padding: '5px 6px',
                      borderRadius: '6px',
                      border: `1px solid ${selected ? '#36C8F2' : 'var(--rail-border)'}`,
                      background: selected ? 'rgba(54, 200, 242, 0.16)' : 'transparent',
                      color: selected ? '#F2F7FF' : 'var(--rail-muted)',
                      fontSize: '11px',
                      fontWeight: selected ? 700 : 500,
                      cursor: 'pointer',
                    }}
                  >
                    {opt.icon}
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setBgAnimation(!bgAnimation)}
              aria-pressed={bgAnimation}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '6px 8px',
                borderRadius: '6px',
                border: `1px solid ${bgAnimation ? 'rgba(54, 200, 242, 0.35)' : 'var(--rail-border)'}`,
                background: bgAnimation ? 'rgba(54, 200, 242, 0.10)' : 'transparent',
                color: bgAnimation ? '#F2F7FF' : 'var(--rail-muted)',
                fontSize: '11px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <IconWaves size={13} />
                Ambient BG
              </span>
              <span style={{ color: bgAnimation ? '#36C8F2' : 'var(--rail-muted)', fontWeight: 700 }}>
                {bgAnimation ? 'ON' : 'OFF'}
              </span>
            </button>
          </div>

          <div
            style={{
              marginTop: '12px',
              paddingTop: '10px',
              borderTop: '1px solid var(--rail-border)',
              fontSize: '11px',
              color: 'var(--rail-muted)',
              paddingLeft: '6px',
              lineHeight: 1.45,
            }}
          >
            <div style={{ fontWeight: 600, color: 'var(--rail-ink)' }}>6 zones · 2 reservoirs</div>
            <div>Seeded simulation · seed 42</div>
          </div>
        </aside>

        {/* Main Column */}
        <div className="neer-main-col">
          {/* Mobile nav strip */}
          <nav className="neer-mobile-nav" aria-label="Mobile navigation">
            {NAV_ITEMS.map((item) => {
              const active = isActive(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setView(item.id)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '6px 10px',
                    borderRadius: '7px',
                    border: active ? '1px solid rgba(54, 200, 242, 0.4)' : '1px solid transparent',
                    background: active ? 'var(--rail-surface)' : 'transparent',
                    color: active ? '#F2F7FF' : 'var(--rail-muted)',
                    fontSize: '12px',
                    fontWeight: 600,
                    whiteSpace: 'nowrap',
                    cursor: 'pointer',
                  }}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Sticky Header Bar */}
          <header className="neer-topbar">
            <div
              style={{
                maxWidth: '1460px',
                margin: '0 auto',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                flexWrap: 'wrap',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '16px', fontWeight: 700, color: 'var(--ink)' }}>
                  {VIEW_TITLE[view]}
                </span>
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 700,
                    letterSpacing: '0.03em',
                    padding: '2px 9px',
                    borderRadius: '999px',
                    border: '1px solid var(--watch-border)',
                    background: 'var(--watch-soft)',
                    color: 'var(--watch)',
                  }}
                >
                  Simulated data
                </span>
                {overviewQ.data && overviewQ.data.scenario !== 'normal' && (
                  <span
                    style={{
                      fontSize: '11px',
                      fontWeight: 700,
                      padding: '2px 9px',
                      borderRadius: '999px',
                      border: '1px solid var(--violet-border)',
                      background: 'var(--violet-soft)',
                      color: 'var(--violet)',
                    }}
                  >
                    Scenario: {overviewQ.data.scenario.replace('_', ' ')}
                  </span>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', position: 'relative' }}>
                {clock && (
                  <div
                    className="tabular-nums"
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: '12px',
                      padding: '5px 10px',
                      borderRadius: '8px',
                      background: 'var(--paper-subtle)',
                      border: '1px solid var(--line)',
                      color: 'var(--ink-secondary)',
                    }}
                  >
                    {clock.now.slice(0, 16).replace('T', ' ')}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => clockMut.mutate(clock?.playing ? 'pause' : 'play')}
                  style={ctrlBtnStyle}
                >
                  {clock?.playing ? <IconPause /> : <IconPlay />}
                  {clock?.playing ? 'Pause' : 'Play'}
                </button>
                <button type="button" onClick={() => clockMut.mutate('step')} style={ctrlBtnStyle}>
                  <IconStep />
                  +1 day
                </button>
                <button
                  type="button"
                  onClick={() => setShowAppearance((v) => !v)}
                  style={ctrlBtnStyle}
                  aria-expanded={showAppearance}
                  aria-label="Appearance settings"
                >
                  <IconContrast size={13} />
                  Display
                </button>

                {showAppearance && (
                  <div
                    role="menu"
                    style={{
                      position: 'absolute',
                      right: 0,
                      top: '40px',
                      width: '230px',
                      background: 'var(--surface-elevated)',
                      border: '1px solid var(--line-strong)',
                      borderRadius: '12px',
                      boxShadow: 'var(--shadow-sm)',
                      padding: '12px',
                      zIndex: 50,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                    }}
                  >
                    <div className="micro-label">Theme mode</div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                      {THEME_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setThemeMode(opt.id)}
                          aria-pressed={themeMode === opt.id}
                          style={{
                            ...ctrlBtnStyle,
                            justifyContent: 'center',
                            borderColor: themeMode === opt.id ? 'var(--aqua)' : 'var(--line)',
                            background: themeMode === opt.id ? 'var(--aqua-soft)' : 'var(--paper-subtle)',
                            color: themeMode === opt.id ? 'var(--aqua)' : 'var(--ink)',
                          }}
                        >
                          {opt.icon}
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    <div style={{ borderTop: '1px solid var(--line)', paddingTop: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: '12px', fontWeight: 600 }}>Background animation</span>
                      <button
                        type="button"
                        onClick={() => setBgAnimation(!bgAnimation)}
                        aria-pressed={bgAnimation}
                        style={{
                          ...ctrlBtnStyle,
                          minHeight: '26px',
                          padding: '2px 10px',
                          borderColor: bgAnimation ? 'var(--aqua)' : 'var(--line)',
                          background: bgAnimation ? 'var(--aqua-soft)' : 'var(--paper-subtle)',
                          color: bgAnimation ? 'var(--aqua)' : 'var(--muted)',
                        }}
                      >
                        {bgAnimation ? 'ON' : 'OFF'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </header>

          <main id="main-content" className="neer-content">
            {view === 'overview' && (
              <OverviewScreen
                data={overviewQ.data}
                isLoading={overviewQ.isLoading}
                isError={overviewQ.isError}
                errorMessage={overviewQ.error instanceof Error ? overviewQ.error.message : undefined}
                onRetry={() => overviewQ.refetch()}
                onSelectZone={openZone}
                onOpenPlan={() => setView('plan')}
              />
            )}

            {view === 'zone' && (
              <ZoneDetailScreen
                zoneId={selectedZoneId}
                zoneMeta={selectedZoneMeta}
                onBack={() => setView('overview')}
              />
            )}

            {view === 'plan' && (
              <PlanScreen plan={activePlan} onPlanChange={setActivePlan} />
            )}

            {view === 'scenarios' && (
              <ScenariosScreen overview={overviewQ.data} onOpenPlan={() => setView('plan')} />
            )}

            {view === 'field' && <FieldScreen />}

            {view === 'resident' && (
              <ResidentScreen zones={overviewQ.data?.zones ?? []} plan={activePlan} />
            )}

            {view === 'log' && <LogReportScreen />}
          </main>
        </div>
      </div>
    </>
  );
}
