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
          <h2 style={{ fontSize: '20px', fontWeight: 700 }}>Today’s water allocation</h2>
          <p style={{ margin: '2px 0 0', fontSize: '13px', color: 'var(--muted)' }}>
            Priority 1 full demand → 70 LPCD fairness floor (demo assumption) → proportional share for P2/P3.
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
            subtitle="Releasable supply vs. forecast demand across both reservoirs"
            action={
              <StatusBadge
                severity={plan.status === 'approved' ? 'normal' : plan.status === 'rejected' ? 'critical' : 'watch'}
                label={plan.status === 'approved' ? 'Plan approved' : plan.status === 'rejected' ? 'Rejected' : 'Draft'}
              />
            }
          >
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '16px' }}>
              <div style={{ paddingLeft: '12px', borderLeft: '2px solid var(--water)' }}>
                <div className="micro-label">Releasable today</div>
                <div className="tabular-nums" style={{ fontSize: '24px', fontWeight: 700, marginTop: '2px' }}>
                  {plan.total_releasable_ml.toFixed(2)} <span style={{ fontSize: '13px', fontWeight: 500, color: 'var(--muted)' }}>ML</span>
                </div>
              </div>
              <div style={{ paddingLeft: '12px', borderLeft: '2px solid var(--line-strong)' }}>
                <div className="micro-label">Forecast demand</div>
                <div className="tabular-nums" style={{ fontSize: '24px', fontWeight: 700, marginTop: '2px' }}>
                  {plan.total_demand_ml.toFixed(2)} <span style={{ fontSize: '13px', fontWeight: 500, color: 'var(--muted)' }}>ML</span>
                </div>
              </div>
              <div style={{ paddingLeft: '12px', borderLeft: '2px solid var(--ok)' }}>
                <div className="micro-label">Allocated</div>
                <div className="tabular-nums" style={{ fontSize: '24px', fontWeight: 700, marginTop: '2px' }}>
                  {plan.total_allocated_ml.toFixed(2)} <span style={{ fontSize: '13px', fontWeight: 500, color: 'var(--muted)' }}>ML</span>
                </div>
              </div>
              <div style={{ paddingLeft: '12px', borderLeft: `2px solid ${plan.gap_ml > 0 ? 'var(--critical)' : 'var(--ok)'}` }}>
                <div className="micro-label">Shortfall gap</div>
                <div
                  className="tabular-nums"
                  style={{ fontSize: '24px', fontWeight: 700, marginTop: '2px', color: plan.gap_ml > 0 ? 'var(--critical)' : 'var(--ok)' }}
                >
                  {plan.gap_ml.toFixed(2)} <span style={{ fontSize: '13px', fontWeight: 500, color: 'var(--muted)' }}>ML</span>
                </div>
              </div>
            </div>

            {plan.status === 'approved' && plan.decided_at && (
              <div
                role="status"
                style={{
                  marginTop: '14px',
                  padding: '10px 14px',
                  borderRadius: 'var(--radius-panel)',
                  border: '1px solid var(--ok-border)',
                  background: 'var(--ok-soft)',
                  color: 'var(--ok)',
                  fontWeight: 600,
                  fontSize: '13px',
                }}
              >
                Plan approved by {plan.decided_by ?? 'operator'} at {plan.decided_at.slice(0, 16).replace('T', ' ')}. Resident supply times updated.
              </div>
            )}
          </Panel>

          <Panel
            title="Allocations by zone"
            action={
              <div style={{ display: 'flex', gap: '12px', fontSize: '11.5px', color: 'var(--muted)', flexWrap: 'wrap' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                  <span style={{ width: '10px', height: '8px', background: 'var(--water)', display: 'inline-block', borderRadius: '1px' }} />
                  Allocated
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                  <span style={{ width: '2px', height: '12px', background: 'var(--ink)', display: 'inline-block' }} />
                  Fairness floor
                </span>
                {compareEqual && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                    <span style={{ width: '2px', height: '12px', background: 'var(--watch)', display: 'inline-block' }} />
                    Equal % cut
                  </span>
                )}
              </div>
            }
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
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
                      borderRadius: 'var(--radius-panel)',
                      padding: '12px 14px',
                      background: 'var(--paper)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: '14px' }}>
                          {row.zone_id} · {row.name}
                        </strong>
                        <span
                          style={{
                            padding: '1px 6px',
                            borderRadius: '4px',
                            border: '1px solid var(--line)',
                            background: 'var(--surface)',
                            fontSize: '11px',
                            fontWeight: 700,
                            color: row.priority === 1 ? 'var(--water)' : 'var(--muted)',
                          }}
                        >
                          P{row.priority} · {row.source_id}
                        </span>
                        {row.lpcd_received != null && (
                          <span className="tabular-nums" style={{ fontSize: '12px', color: 'var(--muted)' }}>
                            {row.lpcd_received} LPCD
                          </span>
                        )}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <span className="tabular-nums" style={{ fontWeight: 700, fontSize: '13.5px' }}>
                          {row.allocated_ml.toFixed(2)} / {row.demand_ml.toFixed(2)} ML
                          <span style={{ color: 'var(--muted)', fontWeight: 500 }}> ({row.pct_of_demand.toFixed(0)}%)</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setExpanded(isOpen ? null : row.zone_id)}
                          style={{ ...secondaryBtnStyle, minHeight: '30px', padding: '4px 10px', fontSize: '12px' }}
                        >
                          {isOpen ? 'Hide why' : 'Why?'}
                        </button>
                      </div>
                    </div>

                    {/* Bullet bar */}
                    <div
                      style={{
                        position: 'relative',
                        height: '14px',
                        background: 'var(--surface)',
                        border: '1px solid var(--line)',
                        borderRadius: '2px',
                        marginTop: '10px',
                      }}
                    >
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
                          top: '-3px',
                          bottom: '-3px',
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
                            top: '-3px',
                            bottom: '-3px',
                            left: `${eqPct}%`,
                            width: '2.5px',
                            background: 'var(--watch)',
                          }}
                        />
                      )}
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: 'var(--muted)', marginTop: '6px', flexWrap: 'wrap', gap: '8px' }}>
                      <span className="tabular-nums">
                        Floor: {row.floor_ml.toFixed(2)} ML
                        {compareEqual ? ` · Equal cut: ${row.equal_cut_ml.toFixed(2)} ML` : ''}
                      </span>
                      <span className="tabular-nums" style={{ fontWeight: 500, color: 'var(--ink-secondary)' }}>
                        {row.windows.map((w) => `${w.label} ${w.start_hour}–${w.end_hour}`).join('  ·  ')}
                      </span>
                    </div>

                    {isOpen && (
                      <div style={{ marginTop: '10px', paddingTop: '10px', borderTop: '1px solid var(--line)' }}>
                        <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '13px', color: 'var(--ink-secondary)' }}>
                          {row.reasons.map((reason, idx) => (
                            <li key={idx}>{reason}</li>
                          ))}
                        </ul>
                        {plan.status === 'draft' && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '10px', flexWrap: 'wrap' }}>
                            <label htmlFor={`slider-${row.zone_id}`} style={{ fontSize: '12.5px', fontWeight: 600 }}>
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
                              className="tabular-nums"
                              style={{
                                width: '74px',
                                padding: '5px 8px',
                                border: '1px solid var(--line)',
                                borderRadius: '6px',
                                background: 'var(--surface)',
                                color: 'var(--ink)',
                              }}
                            />
                            <input
                              type="text"
                              placeholder="Note (required below floor)"
                              value={editNote}
                              onChange={(e) => setEditNote(e.target.value)}
                              style={{
                                padding: '5px 10px',
                                border: '1px solid var(--line)',
                                borderRadius: '6px',
                                minWidth: '180px',
                                background: 'var(--surface)',
                                color: 'var(--ink)',
                              }}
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

          {/* Decision controls */}
          {plan.status === 'draft' && (
            <Panel title="Human approval" subtitle="Every approval or rejection is written to the audit log.">
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
                {!confirmApprove ? (
                  <button type="button" onClick={() => setConfirmApprove(true)} style={primaryBtnStyle}>
                    Approve plan
                  </button>
                ) : (
                  <>
                    <span style={{ fontWeight: 600, fontSize: '13px' }}>Confirm approval and publish supply times?</span>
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
                    style={{
                      flex: 1,
                      minWidth: '220px',
                      padding: '7px 10px',
                      border: '1px solid var(--line)',
                      borderRadius: '6px',
                      background: 'var(--paper)',
                      color: 'var(--ink)',
                    }}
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
