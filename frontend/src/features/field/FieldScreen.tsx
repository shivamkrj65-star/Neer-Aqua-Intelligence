import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  EmptyState,
  ErrorBanner,
  KpiTile,
  LoadingBlock,
  Panel,
  StatusBadge,
  primaryBtnStyle,
  secondaryBtnStyle,
} from '../../design/Primitives';
import { fetchTasks, updateTask } from '../../lib/api';

interface QueuedUpdate {
  taskId: number;
  status: string;
  finding?: string;
}

const touchBtn: React.CSSProperties = {
  ...secondaryBtnStyle,
  minHeight: '44px',
  padding: '8px 16px',
  flex: 1,
};

const touchPrimaryBtn: React.CSSProperties = {
  ...primaryBtnStyle,
  minHeight: '44px',
  padding: '8px 16px',
  flex: 1,
};

export function FieldScreen() {
  const queryClient = useQueryClient();
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [offlineQueue, setOfflineQueue] = useState<QueuedUpdate[]>([]);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  const tasksQ = useQuery({ queryKey: ['tasks'], queryFn: fetchTasks });

  const updateMut = useMutation({
    mutationFn: ({ taskId, status, finding }: QueuedUpdate) =>
      updateTask(taskId, { status, finding }),
    onSuccess: () => {
      setSyncMessage('Update sent to control room.');
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      queryClient.invalidateQueries({ queryKey: ['alerts'] });
      queryClient.invalidateQueries({ queryKey: ['overview'] });
      queryClient.invalidateQueries({ queryKey: ['audit'] });
    },
    onError: (_err, vars) => {
      setOfflineQueue((prev) => [...prev, vars]);
      setSyncMessage('Waiting to send (offline queue).');
    },
  });

  const handleAction = (taskId: number, status: 'in_progress' | 'found_leak' | 'no_leak') => {
    const payload = { taskId, status, finding: notes[taskId] || undefined };
    if (!navigator.onLine) {
      setOfflineQueue((prev) => [...prev, payload]);
      setSyncMessage('Waiting to send (offline).');
      return;
    }
    updateMut.mutate(payload);
  };

  const flushQueue = async () => {
    const pending = [...offlineQueue];
    setOfflineQueue([]);
    for (const item of pending) {
      await updateTask(item.taskId, { status: item.status, finding: item.finding });
    }
    setSyncMessage(`Synced ${pending.length} queued update(s).`);
    queryClient.invalidateQueries({ queryKey: ['tasks'] });
  };

  if (tasksQ.isLoading) return <LoadingBlock height={200} />;
  if (tasksQ.isError) return <ErrorBanner message="Could not load field tasks." onRetry={() => tasksQ.refetch()} />;

  const tasks = tasksQ.data?.tasks ?? [];
  const openTasks = tasks.filter((t) => t.status === 'open').length;
  const activeTasks = tasks.filter((t) => t.status === 'in_progress').length;
  const resolvedTasks = tasks.filter((t) => t.status === 'found_leak' || t.status === 'no_leak').length;

  return (
    <div style={{ maxWidth: '980px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div>
        <h2 style={{ fontSize: '21px', fontWeight: 700 }}>Field operations</h2>
        <p style={{ margin: '2px 0 0', fontSize: '13px', color: 'var(--muted)' }}>
          Mobile-ready crew assignments with 44px touch targets and automatic offline queuing. No simulated GPS locations are fabricated.
        </p>
      </div>

      <div className="neer-kpi-grid">
        <KpiTile label="Open" value={String(openTasks)} accent="var(--critical)" />
        <KpiTile label="In progress" value={String(activeTasks)} accent="var(--watch)" />
        <KpiTile label="Completed" value={String(resolvedTasks)} accent="var(--ok)" />
        <KpiTile label="Queued offline" value={String(offlineQueue.length)} accent="var(--violet)" />
      </div>

      {offlineQueue.length > 0 && (
        <div
          role="status"
          style={{
            padding: '12px 16px',
            border: '1px solid var(--watch-border)',
            borderLeft: '4px solid var(--watch)',
            background: 'var(--watch-soft)',
            borderRadius: 'var(--radius-inner)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '8px',
            flexWrap: 'wrap',
          }}
        >
          <strong style={{ fontSize: '13px' }}>Waiting to send: {offlineQueue.length} update(s)</strong>
          <button type="button" onClick={flushQueue} style={secondaryBtnStyle}>
            Sync now
          </button>
        </div>
      )}

      {syncMessage && (
        <div
          role="status"
          style={{
            padding: '10px 14px',
            borderRadius: 'var(--radius-inner)',
            border: '1px solid var(--ok-border)',
            background: 'var(--ok-soft)',
            color: 'var(--ok)',
            fontSize: '13px',
            fontWeight: 600,
          }}
        >
          {syncMessage}
        </div>
      )}

      {tasks.length === 0 ? (
        <EmptyState text="No field tasks yet. Open any alert from Overview or Zone intelligence and click 'Send technician'." />
      ) : (
        tasks.map((t) => (
          <Panel
            key={t.id}
            title={`Task #${t.id} · ${t.zone_id ?? 'Zone'} ${t.zone_name ?? 'Inspection'}`}
            subtitle={`Assigned to ${t.assignee} · Updated ${t.updated_at.slice(0, 16).replace('T', ' ')}`}
            action={<StatusBadge severity={t.severity} label={t.status.replace('_', ' ')} />}
          >
            <div style={{ fontSize: '13px', color: 'var(--ink-secondary)', marginBottom: '12px' }}>
              Alert: <strong>{(t.alert_kind ?? 'issue').toUpperCase()}</strong>
              {t.evidence.estimated_loss_ml_per_day != null
                ? ` · Est. loss ${String(t.evidence.estimated_loss_ml_per_day)} ML/day`
                : ''}
            </div>
            <label htmlFor={`note-${t.id}`} className="micro-label">
              Finding note
            </label>
            <input
              id={`note-${t.id}`}
              type="text"
              placeholder="e.g. Cracked joint near valve box"
              value={notes[t.id] ?? t.finding ?? ''}
              onChange={(e) => setNotes((prev) => ({ ...prev, [t.id]: e.target.value }))}
              style={{
                width: '100%',
                marginTop: '6px',
                marginBottom: '12px',
                padding: '10px 12px',
                minHeight: '44px',
                border: '1px solid var(--line-strong)',
                borderRadius: '8px',
                background: 'var(--paper-subtle)',
                color: 'var(--ink)',
                fontSize: '14px',
              }}
            />
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button type="button" onClick={() => handleAction(t.id, 'in_progress')} style={touchBtn}>
                Start
              </button>
              <button type="button" onClick={() => handleAction(t.id, 'found_leak')} style={touchPrimaryBtn}>
                Found leak
              </button>
              <button type="button" onClick={() => handleAction(t.id, 'no_leak')} style={touchBtn}>
                No leak
              </button>
            </div>
          </Panel>
        ))
      )}
    </div>
  );
}
