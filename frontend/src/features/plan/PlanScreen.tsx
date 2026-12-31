import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { InteractiveChart } from '../../design/InteractiveChart';
import {
  EmptyState,
  ErrorBanner,
  KpiTile,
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

  const chartData = (plan?.allocations ?? []).map((a) => ({
    zone: a.zone_id,
    allocated_ml: a.allocated_ml,
    demand_ml: a.demand_ml,
    equal_cut_ml: a.equal_cut_ml,
    floor_ml: a.floor_ml,
  }));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
        <div>
          <h2 style={{ fontSize: '21px', fontWeight: 700 }}>Today’s water allocation</h2>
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
          <div className="neer-kpi-grid">
            <KpiTile label="Releasable today" value={plan.total_releasable_ml.toFixed(2)} unit="ML" sub="Combined plant/storage cap" accent="var(--aqua)" />
            <KpiTile label="Forecast demand" value={plan.total_demand_ml.toFixed(2)} unit="ML" sub="All 6 zones" accent="var(--violet)" />
            <KpiTile label="Allocated" value={plan.total_allocated_ml.toFixed(2)} unit="ML" sub={`Plan #${plan.id} · ${plan.status}`} accent="var(--ok)" />
            <KpiTile label="Shortfall gap" value={plan.gap_ml.toFixed(2)} unit="ML" sub={plan.all_floors_met ? 'All floors met' : 'Floor deficit flagged'} accent={plan.gap_ml > 0 ? 'var(--critical)' : 'var(--ok)'} />
          </div>

          {plan.status === 'approved' && plan.decided_at && (
            <div
              role="status"
              style={{
                padding: '12px 16px',
                borderRadius: 'var(--radius-panel)',
                border: '1px solid var(--ok-border)',
                borderLeft: '4px solid var(--ok)',
                background: 'var(--ok-soft)',
                color: 'var(--ok)',
                fontWeight: 600,
                fontSize: '13.5px',
              }}
            >
              Plan approved by {plan.decided_by ?? 'operator'} at {plan.decided_at.slice(0, 16).replace('T', ' ')}. Resident supply times updated.
            </div>
          )}

          {/* Interactive Allocation Analytics Chart */}
          <InteractiveChart
            title="Allocation vs demand, floor & equal-cut baseline (ML)"
            description="Hover any legend pill to isolate a series; click Expand to inspect exact zone numbers."
            data={chartData}
            xKey="zone"
            yUnit="ML"
            height={235}
            series={[
              { key: 'allocated_ml', label: 'Allocated (ML)', color: '#36C8F2', type: 'bar' },
              { key: 'demand_ml', label: 'Demand (ML)', color: '#7455F7', type: 'bar' },
              { key: 'equal_cut_ml', label: 'Equal % cut (ML)', color: '#F5B841', type: 'line', dashed: true },
              { key: 'floor_ml', label: 'Fairness floor (ML)', color: '#34D399', type: 'line' },
            ]}
          />

          <Panel
            title={`Zone allocations · Plan #${plan.id}`}
            action={
              <div style={{ display: 'flex', gap: '12px', fontSize: '11.5px', color: 'var(--muted)', flexWrap: 'wrap', alignItems: 'center' }}>
                <StatusBadge
                  severity={plan.status === 'approved' ? 'normal' : plan.status === 'rejected' ? 'critical' : 'watch'}
                  label={plan.status === 'approved' ? 'Plan approved' : plan.status === 'rejected' ? 'Rejected' : 'Draft'}
                />
                {compareEqual && (
                  <span style={{ color: 'var(--watch)', fontWeight: 600 }}>Amber tick = Equal % cut</span>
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
                      borderRadius: 'var(--radius-inner)',
                      padding: '13px 15px',
                      background: 'var(--paper-subtle)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: '14px' }}>
                          {row.zone_id} · {row.name}
                        </strong>
                        <span
                          style={{
                            padding: '1px 7px',
                            borderRadius: '6px',
                            border: `1px solid ${row.priority === 1 ? 'var(--violet-border)' : 'var(--line)'}`,
                            background: row.priority === 1 ? 'var(--violet-soft)' : 'var(--surface-solid)',
                            fontSize: '11px',
                            fontWeight: 700,
                            color: row.priority === 1 ? 'var(--violet)' : 'var(--muted)',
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
                        background: 'var(--surface-solid)',
                        border: '1px solid var(--line)',
                        borderRadius: '6px',
                        marginTop: '10px',
                      }}
                    >
                      <div
                        style={{
                          height: '100%',
                          width: `${allocPct}%`,
                          borderRadius: '5px',
                          background: row.floor_met
                            ? 'linear-gradient(90deg, #36C8F2 0%, #7455F7 100%)'
                            : 'var(--critical)',
                          transition: 'width 220ms ease',
                        }}
                      />
                      <div
                        title={`Fairness floor: ${row.floor_ml.toFixed(2)} ML`}
                        style={{
                          position: 'absolute',
                          top: '-3px',
                          bottom: '-3px',
                          left: `${floorPct}%`,
                          width: '2.5px',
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

                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: 'var(--muted)', marginTop: '7px', flexWrap: 'wrap', gap: '8px' }}>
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
                                border: '1px solid var(--line-strong)',
                                borderRadius: '6px',
                                background: 'var(--surface-solid)',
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
                                border: '1px solid var(--line-strong)',
                                borderRadius: '6px',
                                minWidth: '180px',
                                background: 'var(--surface-solid)',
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
                      padding: '8px 12px',
                      border: '1px solid var(--line-strong)',
                      borderRadius: '8px',
                      background: 'var(--paper-subtle)',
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
