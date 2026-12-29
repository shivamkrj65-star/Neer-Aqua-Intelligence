import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { App } from '../src/app/App';
import { AppProviders } from '../src/app/providers';

describe('Phase 0 App shell', () => {
  it('displays simulated data badge and connected API status', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          status: 'ok',
          service: 'neer-api',
          version: '0.1.0',
          simulated_data: true,
          phase: '0',
        }),
      }),
    );

    render(
      <AppProviders>
        <App />
      </AppProviders>,
    );

    expect(screen.getByText('Simulated data')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText('API connected')).toBeInTheDocument();
    });

    vi.unstubAllGlobals();
  });
});
