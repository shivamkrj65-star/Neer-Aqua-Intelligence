import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  EmptyState,
  ErrorBanner,
  Panel,
  StatusBadge,
  primaryBtnStyle,
  secondaryBtnStyle,
} from '../../design/Primitives';
import { approvePlan, createPlan, editPlanAllocation, rejectPlan } from '../../lib/api';
import type { PlanResponse } from '../../lib/types';

export function PlanScreen({
  plan,
  onPlanChange,
}: {
  plan: PlanResponse | null;
  onPlanChange: (p: PlanResponse) => void;
}) {
  const queryClient = useQueryClient();
  const [expanded, setExpanded] = useState<string | null>(null);
  const [compareEqual, setCompareEqual] = useState(false);
  const [confirmApprove, setConfirmApprove] = useState(false);
  const [rejectNote, setRejectNote] = useState('');
  const [showReject, setShowReject] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [editValues, setEditValues] = useState<Record<string, number>>({});
  const [editNote, setEditNote] = useState('');

  const createMut = useMutation({
    mutationFn: () => createPlan(14, 70),
    onSuccess: (p) => {
      setActionError(null);
      setEditValues({});
      onPlanChange(p);
      queryClient.invalidateQueries({ queryKey: ['overview'] });
    },
    onError: (err: Error) => setActionError(err.message),
  });

  const editMut = useMutation({
    mutationFn: ({ zoneId, val }: { zoneId: string; val: number }) =>
      editPlanAllocation(plan!.id, zoneId, val, editNote || 'Operator adjustment'),
    onSuccess: (p) => {
      setActionError(null);
      setEditNote('');
      onPlanChange(p);
    },
    onError: (err: Error) => setActionError(err.message),
  });

  const approveMut = useMutation({
    mutationFn: () => approvePlan(plan!.id, 'operator', 'Approved in operator console'),
    onSuccess: (p) => {
      setActionError(null);
      setConfirmApprove(false);
      onPlanChange(p);
      queryClient.invalidateQueries({ queryKey: ['overview'] });
      queryClient.invalidateQueries({ queryKey: ['audit'] });
    },
    onError: (err: Error) => setActionError(err.message),
  });

  const rejectMut = useMutation({
    mutationFn: () => rejectPlan(plan!.id, rejectNote, 'operator'),
    onSuccess: (p) => {
      setActionError(null);
      setShowReject(false);
      setRejectNote('');
      onPlanChange(p);
      queryClient.invalidateQueries({ queryKey: ['audit'] });
    },
    onError: (err: Error) => setActionError(err.message),
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
        <div>
          <h2 style={{ fontSize: '22px', fontWeight: 700 }}>Distribution plan</h2>
          <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--muted)' }}>
            Priority 1 full demand, fairness floor 70 LPCD (demo assumption), proportional sharing for P2/P3.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button type="button" onClick={() => setCompareEqual((v) => !v)} style={secondaryBtnStyle}>
            {compareEqual ? 'Hide equal-cut comparison' : 'Compare vs equal cut'}
          </button>
          <button type="button" onClick={() => createMut.mutate()} disabled={createMut.isPending} style={primaryBtnStyle}>
            {createMut.isPending ? 'Generating…' : plan ? 'Regenerate draft' : 'Generate draft plan'}
          </button>
        </div>
      </div>

      {actionError && <ErrorBanner message={actionError} />}

      {!plan ? (
        <EmptyState text="No plan draft yet. Click 'Generate draft plan' to compute today's explainable allocation." />
      ) : (
        <>
          <Panel
            title={`Plan #${plan.id} · ${plan.date}`}
            action={
              <StatusBadge
                severity={plan.status === 'approved' ? 'normal' : plan.status === 'rejected' ? 'critical' : 'watch'}
                label={plan.status === 'approved' ? 'Plan approved' : plan.status === 'rejected' ? 'Rejected' : 'Draft'}
              />
            }
          >
            <div style={{ display: 'flex', gap: '24px', flexWrap: 'wrap', fontSize: '14px' }}>
              <div>
                <div style={{ color: 'var(--muted)', fontSize: '13px' }}>Releasable today</div>
                <strong className="tabular-nums" style={{ fontSize: '22px' }}>{plan.total_releasable_ml.toFixed(2)} ML</strong>
              </div>
              <div>
                <div style={{ color: 'var(--muted)', fontSize: '13px' }}>Forecast demand</div>
                <strong className="tabular-nums" style={{ fontSize: '22px' }}>{plan.total_demand_ml.toFixed(2)} ML</strong>
              </div>
              <div>
                <div style={{ color: 'var(--muted)', fontSize: '13px' }}>Allocated</div>
                <strong className="tabular-nums" style={{ fontSize: '22px' }}>{plan.total_allocated_ml.toFixed(2)} ML</strong>
              </div>
              <div>
                <div style={{ color: 'var(--muted)', fontSize: '13px' }}>Gap</div>
                <strong className="tabular-nums" style={{ fontSize: '22px', color: plan.gap_ml > 0 ? 'var(--critical)' : 'var(--ok)' }}>
                  {plan.gap_ml.toFixed(2)} ML
                </strong>
              </div>
            </div>

            {plan.status === 'approved' && plan.decided_at && (
              <p style={{ margin: '12px 0 0', color: 'var(--ok)', fontWeight: 600 }}>
                Plan approved by {plan.decided_by ?? 'operator'} at {plan.decided_at.slice(0, 16).replace('T', ' ')}. Resident supply times updated.
              </p>
            )}
          </Panel>

          <Panel title="Allocations by zone">
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {plan.allocations.map((row) => {
                const isOpen = expanded === row.zone_id;
                const val = editValues[row.zone_id] ?? row.allocated_ml;
                const maxBar = Math.max(row.demand_ml, 0.1);
                const allocPct = Math.min(100, (row.allocated_ml / maxBar) * 100);
                const floorPct = Math.min(100, (row.floor_ml / maxBar) * 100);
                const eqPct = Math.min(100, (row.equal_cut_ml / maxBar) * 100);

                return (
                  <div
                    key={row.zone_id}
                    style={{
                      border: '1px solid var(--line)',
                      borderRadius: '2px',
                      padding: '12px',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                      <div>
                        <strong>
                          {row.zone_id} · {row.name}
                        </strong>{' '}
                        <span style={{ color: 'var(--muted)', fontSize: '13px' }}>
                          P{row.priority} · {row.source_id} · {row.lpcd_received != null ? `${row.lpcd_received} LPCD` : ''}
                        </span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <span className="tabular-nums" style={{ fontWeight: 600 }}>
                          {row.allocated_ml.toFixed(2)} / {row.demand_ml.toFixed(2)} ML ({row.pct_of_demand.toFixed(0)}%)
                        </span>
                        <button
                          type="button"
                          onClick={() => setExpanded(isOpen ? null : row.zone_id)}
                          style={secondaryBtnStyle}
                        >
                          {isOpen ? 'Hide reasons' : 'Why?'}
                        </button>
                      </div>
                    </div>

                    {/* Horizontal bar: demand track, allocated fill, floor tick */}
                    <div style={{ position: 'relative', height: '16px', background: 'var(--paper)', border: '1px solid var(--line)', marginTop: '8px' }}>
                      <div
                        style={{
                          height: '100%',
                          width: `${allocPct}%`,
                          background: row.floor_met ? 'var(--water)' : 'var(--critical)',
                          transition: 'width 200ms ease',
                        }}
                      />
                      <div
                        title={`Fairness floor: ${row.floor_ml.toFixed(2)} ML`}
                        style={{
                          position: 'absolute',
                          top: '-2px',
                          bottom: '-2px',
                          left: `${floorPct}%`,
                          width: '2px',
                          background: 'var(--ink)',
                        }}
                      />
                      {compareEqual && (
                        <div
                          title={`Equal % cut: ${row.equal_cut_ml.toFixed(2)} ML`}
                          style={{
                            position: 'absolute',
                            top: '-2px',
                            bottom: '-2px',
                            left: `${eqPct}%`,
                            width: '2px',
                            background: 'var(--watch)',
                          }}
                        />
                      )}
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', color: 'var(--muted)', marginTop: '6px', flexWrap: 'wrap', gap: '8px' }}>
                      <span>
                        Floor: {row.floor_ml.toFixed(2)} ML
                        {compareEqual ? ` · Equal cut: ${row.equal_cut_ml.toFixed(2)} ML` : ''}
                      </span>
                      <span>
                        {row.windows.map((w) => `${w.label} ${w.start_hour}–${w.end_hour}`).join(' · ')}
                      </span>
                    </div>

                    {isOpen && (
                      <div style={{ marginTop: '10px', paddingTop: '10px', borderTop: '1px solid var(--line)' }}>
                        <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '13px' }}>
                          {row.reasons.map((reason, idx) => (
                            <li key={idx}>{reason}</li>
                          ))}
                        </ul>
                        {plan.status === 'draft' && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '10px', flexWrap: 'wrap' }}>
                            <label htmlFor={`slider-${row.zone_id}`} style={{ fontSize: '13px' }}>
                              Adjust (ML):
                            </label>
                            <input
                              id={`slider-${row.zone_id}`}
                              type="range"
                              min={0}
                              max={row.demand_ml}
                              step={0.1}
                              value={val}
                              onChange={(e) => setEditValues((prev) => ({ ...prev, [row.zone_id]: Number(e.target.value) }))}
                            />
                            <input
                              type="number"
                              min={0}
                              max={row.demand_ml}
                              step={0.1}
                              value={val}
                              onChange={(e) => setEditValues((prev) => ({ ...prev, [row.zone_id]: Number(e.target.value) }))}
                              style={{ width: '76px', padding: '4px 6px', border: '1px solid var(--line)', borderRadius: '4px' }}
                            />
                            <input
                              type="text"
                              placeholder="Note (required below floor)"
                              value={editNote}
                              onChange={(e) => setEditNote(e.target.value)}
                              style={{ padding: '4px 8px', border: '1px solid var(--line)', borderRadius: '4px', minWidth: '180px' }}
                            />
                            <button
                              type="button"
                              onClick={() => editMut.mutate({ zoneId: row.zone_id, val })}
                              style={secondaryBtnStyle}
                            >
                              Save edit
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </Panel>

          {/* Approval controls */}
          {plan.status === 'draft' && (
            <Panel title="Decision">
              <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
                {!confirmApprove ? (
                  <button type="button" onClick={() => setConfirmApprove(true)} style={primaryBtnStyle}>
                    Approve plan
                  </button>
                ) : (
                  <>
                    <span style={{ fontWeight: 600 }}>Confirm approval and publish supply times?</span>
                    <button type="button" onClick={() => approveMut.mutate()} disabled={approveMut.isPending} style={primaryBtnStyle}>
                      {approveMut.isPending ? 'Approving…' : 'Confirm approve'}
                    </button>
                    <button type="button" onClick={() => setConfirmApprove(false)} style={secondaryBtnStyle}>
                      Cancel
                    </button>
                  </>
                )}

                <button type="button" onClick={() => setShowReject((v) => !v)} style={secondaryBtnStyle}>
                  Reject plan
                </button>
              </div>

              {showReject && (
                <div style={{ display: 'flex', gap: '8px', marginTop: '12px', flexWrap: 'wrap' }}>
                  <input
                    type="text"
                    placeholder="Reason for rejecting this plan"
                    value={rejectNote}
                    onChange={(e) => setRejectNote(e.target.value)}
                    style={{ flex: 1, minWidth: '220px', padding: '6px 10px', border: '1px solid var(--line)', borderRadius: '4px' }}
                  />
                  <button
                    type="button"
                    onClick={() => rejectMut.mutate()}
                    disabled={!rejectNote.trim() || rejectMut.isPending}
                    style={secondaryBtnStyle}
                  >
                    Submit rejection
                  </button>
                </div>
              )}
            </Panel>
          )}
        </>
      )}
    </div>
  );
}
