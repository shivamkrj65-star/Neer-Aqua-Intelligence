import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  EmptyState,
  ErrorBanner,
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
  padding: '8px 14px',
};

const touchPrimaryBtn: React.CSSProperties = {
  ...primaryBtnStyle,
  minHeight: '44px',
  padding: '8px 14px',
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
      setSyncMessage('Update sent.');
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
    setSyncMessage(`Sent ${pending.length} queued update(s).`);
    queryClient.invalidateQueries({ queryKey: ['tasks'] });
  };

  if (tasksQ.isLoading) return <LoadingBlock height={200} />;
  if (tasksQ.isError) return <ErrorBanner message="Could not load field tasks." onRetry={() => tasksQ.refetch()} />;

  const tasks = tasksQ.data?.tasks ?? [];

  return (
    <div style={{ maxWidth: '640px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div>
        <h2 style={{ fontSize: '22px', fontWeight: 700 }}>Field technician view</h2>
        <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--muted)' }}>
          Mobile-ready inspection list sorted by severity. Updates queue offline if connectivity drops.
        </p>
      </div>

      {offlineQueue.length > 0 && (
        <div
          role="status"
          style={{
            padding: '12px',
            border: '1px solid var(--watch)',
            background: 'var(--watch-soft)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '8px',
            flexWrap: 'wrap',
          }}
        >
          <strong>Waiting to send: {offlineQueue.length} update(s)</strong>
          <button type="button" onClick={flushQueue} style={touchBtn}>
            Sync now
          </button>
        </div>
      )}

      {syncMessage && (
        <p style={{ margin: 0, fontSize: '13px', color: 'var(--ok)', fontWeight: 600 }}>{syncMessage}</p>
      )}

      {tasks.length === 0 ? (
        <EmptyState text="No field tasks yet. Dispatch an alert from Overview or Zone Detail." />
      ) : (
        tasks.map((t) => (
          <Panel
            key={t.id}
            title={`${t.zone_id ?? 'Zone'} · ${t.zone_name ?? 'Inspection'}`}
            action={<StatusBadge severity={t.severity} label={t.status.replace('_', ' ')} />}
          >
            <p style={{ margin: '0 0 8px', fontSize: '14px' }}>
              Alert: <strong>{(t.alert_kind ?? 'issue').toUpperCase()}</strong>
              {t.evidence.estimated_loss_ml_per_day != null
                ? ` · Estimated loss ${String(t.evidence.estimated_loss_ml_per_day)} ML/day`
                : ''}
            </p>
            <label htmlFor={`note-${t.id}`} style={{ fontSize: '13px', color: 'var(--muted)' }}>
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
                marginTop: '4px',
                marginBottom: '12px',
                padding: '10px',
                minHeight: '44px',
                border: '1px solid var(--line)',
                borderRadius: '4px',
                background: 'var(--paper)',
                color: 'var(--ink)',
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
