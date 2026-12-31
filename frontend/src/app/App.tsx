import { useEffect, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  IconDroplet,
  IconField,
  IconLog,
  IconMoon,
  IconOverview,
  IconPause,
  IconPlan,
  IconPlay,
  IconResident,
  IconScenarios,
  IconStep,
  IconSun,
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

type Theme = 'light' | 'dark';
type View = 'overview' | 'zone' | 'plan' | 'scenarios' | 'field' | 'resident' | 'log';

interface NavItem {
  id: View;
  label: string;
  group: 'Control' | 'Operations' | 'Public';
  icon: ReactNode;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Overview', group: 'Control', icon: <IconOverview /> },
  { id: 'plan', label: 'Distribution plan', group: 'Control', icon: <IconPlan /> },
  { id: 'scenarios', label: 'Scenarios', group: 'Operations', icon: <IconScenarios /> },
  { id: 'field', label: 'Field crew', group: 'Operations', icon: <IconField /> },
  { id: 'log', label: 'Log & accuracy', group: 'Operations', icon: <IconLog /> },
  { id: 'resident', label: 'Resident view', group: 'Public', icon: <IconResident /> },
];

const VIEW_TITLE: Record<View, string> = {
  overview: 'Network overview',
  zone: 'Zone detail',
  plan: 'Distribution plan',
  scenarios: 'What-if scenarios',
  field: 'Field technician view',
  resident: 'Resident view',
  log: 'Audit log & accuracy',
};

export function App() {
  const queryClient = useQueryClient();
  const [theme, setTheme] = useState<Theme>('light');
  const [view, setView] = useState<View>('overview');
  const [selectedZoneId, setSelectedZoneId] = useState<string>('Z2');
  const [activePlan, setActivePlan] = useState<PlanResponse | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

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
    padding: '8px 10px',
    borderRadius: '6px',
    border: active ? '1px solid var(--rail-border)' : '1px solid transparent',
    background: active ? 'var(--rail-surface)' : 'transparent',
    color: active ? 'var(--rail-accent)' : 'var(--rail-ink)',
    fontSize: '13px',
    fontWeight: active ? 600 : 500,
    cursor: 'pointer',
    textAlign: 'left',
  });

  const compactCtrlStyle: React.CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '5px',
    padding: '5px 10px',
    borderRadius: '6px',
    border: '1px solid var(--line)',
    background: 'var(--surface)',
    color: 'var(--ink)',
    fontSize: '12px',
    fontWeight: 600,
    cursor: 'pointer',
    minHeight: '32px',
    whiteSpace: 'nowrap',
  };

  const groups: Array<NavItem['group']> = ['Control', 'Operations', 'Public'];

  return (
    <div className="neer-shell">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      {/* Desktop Left Navigation Rail */}
      <aside className="neer-rail" aria-label="Workspace navigation">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            padding: '4px 8px 18px',
            borderBottom: '1px solid var(--rail-border)',
            marginBottom: '14px',
          }}
        >
          <div
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '6px',
              background: 'rgba(82, 187, 216, 0.14)',
              border: '1px solid rgba(82, 187, 216, 0.35)',
              color: 'var(--rail-accent)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <IconDroplet size={18} />
          </div>
          <div>
            <h1 style={{ fontSize: '18px', fontWeight: 700, color: '#FFFFFF', lineHeight: 1.1 }}>
              Neer
            </h1>
            <div style={{ fontSize: '11px', color: 'var(--rail-muted)', letterSpacing: '0.02em' }}>
              Water control room
            </div>
          </div>
        </div>

        <nav aria-label="Primary" style={{ display: 'flex', flexDirection: 'column', gap: '16px', flex: 1 }}>
          {groups.map((grp) => (
            <div key={grp} style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
              <div
                style={{
                  fontSize: '10px',
                  fontWeight: 700,
                  letterSpacing: '0.08em',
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
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '9px' }}>
                      {item.icon}
                      <span style={{ color: active ? '#FFFFFF' : 'var(--rail-ink)' }}>{item.label}</span>
                    </span>
                    {item.id === 'overview' && openCount > 0 && (
                      <span
                        className="tabular-nums"
                        style={{
                          fontSize: '11px',
                          fontWeight: 700,
                          padding: '1px 6px',
                          borderRadius: '999px',
                          background: 'rgba(242, 139, 130, 0.2)',
                          color: '#F28B82',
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

        <div
          style={{
            marginTop: 'auto',
            paddingTop: '12px',
            borderTop: '1px solid var(--rail-border)',
            fontSize: '11px',
            color: 'var(--rail-muted)',
            paddingLeft: '8px',
            paddingRight: '8px',
            lineHeight: 1.45,
          }}
        >
          <div style={{ fontWeight: 600, color: 'var(--rail-ink)' }}>6 zones · 2 reservoirs</div>
          <div>Seeded simulation (seed 42)</div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="neer-main-col">
        {/* Mobile navigation strip */}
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
                  borderRadius: '6px',
                  border: active ? '1px solid var(--rail-border)' : '1px solid transparent',
                  background: active ? 'var(--rail-surface)' : 'transparent',
                  color: active ? '#FFFFFF' : 'var(--rail-muted)',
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

        {/* Top Utility Bar */}
        <header className="neer-topbar">
          <div
            style={{
              maxWidth: '1380px',
              margin: '0 auto',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '15px', fontWeight: 700, color: 'var(--ink)' }}>
                {VIEW_TITLE[view]}
              </span>
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  letterSpacing: '0.03em',
                  padding: '2px 8px',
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
                    padding: '2px 8px',
                    borderRadius: '999px',
                    border: '1px solid var(--water)',
                    background: 'var(--water-soft)',
                    color: 'var(--water)',
                  }}
                >
                  Scenario: {overviewQ.data.scenario.replace('_', ' ')}
                </span>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              {clock && (
                <div
                  className="tabular-nums"
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: '12px',
                    padding: '4px 10px',
                    borderRadius: '6px',
                    background: 'var(--paper)',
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
                style={compactCtrlStyle}
              >
                {clock?.playing ? <IconPause /> : <IconPlay />}
                {clock?.playing ? 'Pause' : 'Play'}
              </button>
              <button type="button" onClick={() => clockMut.mutate('step')} style={compactCtrlStyle}>
                <IconStep />
                +1 day
              </button>
              <button
                type="button"
                onClick={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
                style={compactCtrlStyle}
                aria-label={theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'}
                title={theme === 'light' ? 'Dark theme' : 'Light theme'}
              >
                {theme === 'light' ? <IconMoon /> : <IconSun />}
              </button>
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
  );
}
