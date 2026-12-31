import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { App } from '../src/app/App';
import { AppProviders } from '../src/app/providers';

const mockOverview = {
  clock: { now: '2026-06-30T08:00:00', playing: false, speed_hours_per_sec: 1.0 },
  scenario: 'normal',
  simulated_data: true,
  headline: 'Suspected leak in Old Market. Night flow stayed above threshold for 3 nights.',
  headline_severity: 'watch',
  sources: [
    {
      source_id: 'R1',
      source_name: 'North Reservoir',
      capacity_ml: 400,
      dead_ml: 40,
      level_ml: 208,
      usable_ml: 168,
      median_daily_demand_ml: 18.8,
      expected_daily_inflow_ml: 12.0,
      days_of_cover: 8.9,
      shortage_threshold_ml: 56.4,
      prob_within_7d: 0.0,
      prob_within_14d: 0.0,
      median_first_shortage_day: null,
      severity: 'normal',
      days: [{ date: '2026-07-14', day_offset: 14, probability: 0, p10_usable_ml: 100, p50_usable_ml: 120, p90_usable_ml: 140 }],
    },
  ],
  zones: [
    {
      id: 'Z2',
      name: 'Old Market',
      population: 42000,
      type: 'Mixed',
      priority: 2,
      source_id: 'R1',
      pipe_condition: 'Poor',
      now_m3h: 280.0,
      expected_m3h: 240.0,
      diff_pct: 16.7,
      status: 'watch',
      open_alert_count: 1,
    },
  ],
  needs_action: [
    {
      id: 1,
      kind: 'leak',
      zone_id: 'Z2',
      severity: 'watch',
      status: 'open',
      opened_at: '2026-06-21T05:00:00',
      evidence: {},
    },
  ],
  latest_plan: null,
};

describe('Aqua Intelligence UI', () => {
  it('renders overview, supports theme modes, IR toggle, and background animation toggle', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => mockOverview,
      }),
    );

    render(
      <AppProviders>
        <App />
      </AppProviders>,
    );

    expect(screen.getByText('Simulated data')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText(/Suspected leak in Old Market/)).toBeInTheDocument();
    });
    expect(screen.getByText('North Reservoir')).toBeInTheDocument();
    expect(screen.getByText('Review plan')).toBeInTheDocument();

    // Switch to High Contrast mode
    fireEvent.click(screen.getByRole('button', { name: /Contrast/i }));
    expect(document.documentElement.getAttribute('data-theme')).toBe('high-contrast');

    // Toggle Ambient Background OFF
    fireEvent.click(screen.getByRole('button', { name: /Ambient BG/i }));
    expect(document.documentElement.getAttribute('data-bg-anim')).toBe('off');

    // Toggle IR Risk View ON
    fireEvent.click(screen.getByRole('button', { name: /IR risk view/i }));
    expect(screen.getByText(/Simulated analytical risk-intensity view/i)).toBeInTheDocument();

    vi.unstubAllGlobals();
  });
});
