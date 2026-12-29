import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { secondaryBtnStyle } from '../design/Primitives';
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
  const selectedZoneMeta = overviewQ.data?.zones.find((z) => z.id === selectedZoneId);

  const openZone = (zoneId: string) => {
    setSelectedZoneId(zoneId);
    setView('zone');
  };

  const navBtn = (active: boolean): React.CSSProperties => ({
    ...secondaryBtnStyle,
    borderColor: active ? 'var(--water)' : 'var(--line)',
    background: active ? 'var(--water-soft)' : 'var(--surface)',
    color: active ? 'var(--water)' : 'var(--ink)',
  });

  return (
    <div style={{ minHeight: '100vh', background: 'var(--paper)', color: 'var(--ink)' }}>
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <header
        style={{
          background: 'var(--surface)',
          borderBottom: '1px solid var(--line)',
          padding: '10px 24px',
        }}
      >
        <div
          style={{
            maxWidth: '1366px',
            margin: '0 auto',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
            <h1 style={{ fontSize: '22px', fontWeight: 700, color: 'var(--ink)' }}>Neer</h1>
            <nav aria-label="Primary" style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              <button type="button" onClick={() => setView('overview')} style={navBtn(view === 'overview' || view === 'zone')}>
                Overview
              </button>
              <button type="button" onClick={() => setView('plan')} style={navBtn(view === 'plan')}>
                Plan
              </button>
              <button type="button" onClick={() => setView('scenarios')} style={navBtn(view === 'scenarios')}>
                Scenarios
              </button>
              <button type="button" onClick={() => setView('field')} style={navBtn(view === 'field')}>
                Field
              </button>
              <button type="button" onClick={() => setView('resident')} style={navBtn(view === 'resident')}>
                Resident
              </button>
              <button type="button" onClick={() => setView('log')} style={navBtn(view === 'log')}>
                Log & report
              </button>
            </nav>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            {clock && (
              <span className="tabular-nums" style={{ fontSize: '13px', color: 'var(--muted)' }}>
                {clock.now.slice(0, 16).replace('T', ' ')}
              </span>
            )}
            <button
              type="button"
              onClick={() => clockMut.mutate(clock?.playing ? 'pause' : 'play')}
              style={secondaryBtnStyle}
            >
              {clock?.playing ? 'Pause' : 'Play'}
            </button>
            <button type="button" onClick={() => clockMut.mutate('step')} style={secondaryBtnStyle}>
              +1 day
            </button>
            <span
              style={{
                fontSize: '13px',
                padding: '2px 8px',
                borderRadius: '2px',
                border: '1px solid var(--line)',
                background: 'var(--watch-soft)',
                color: 'var(--watch)',
                fontWeight: 600,
              }}
            >
              Simulated data
            </span>
            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
              style={secondaryBtnStyle}
            >
              {theme === 'light' ? 'Dark' : 'Light'}
            </button>
          </div>
        </div>
      </header>

      <main
        id="main-content"
        style={{ maxWidth: '1366px', margin: '0 auto', padding: '16px 24px 32px' }}
      >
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
  );
}
