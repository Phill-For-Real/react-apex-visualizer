import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';

vi.mock('../api/apexLogService', () => ({
  listApexLogs: vi.fn(),
  getApexLogBody: vi.fn(),
}));

import { listApexLogs } from '../api/apexLogService';
import { ApexLogPicker } from './ApexLogPicker';
import { useExplorerStore } from '../store/explorerStore';

describe('ApexLogPicker', () => {
  beforeEach(() => {
    vi.mocked(listApexLogs).mockReset();
    useExplorerStore.setState({
      graph: { nodes: [{ id: 'process-1', kind: 'process', label: 'AccountHandler' }], edges: [] },
      activeTraceId: null,
      runtimeOverlayStatus: 'idle',
      runtimeOverlayMessage: null,
    });
  });

  it('renders a degraded, non-crashing state when the log list is unavailable (no live Salesforce session)', async () => {
    vi.mocked(listApexLogs).mockResolvedValue({
      logs: [],
      available: false,
      message: 'Failed to list Apex logs: No response from Apex REST endpoint',
    });

    render(<ApexLogPicker />);

    expect(screen.getByText('Overlay a Debug Log')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('No log data available')).toBeInTheDocument();
    });
  });

  it('renders the log table when logs are available, without crashing', async () => {
    vi.mocked(listApexLogs).mockResolvedValue({
      available: true,
      logs: [
        {
          id: '07L000000000001',
          operation: 'MyTrigger',
          status: 'Success',
          logUserId: '005000000000001',
          logLength: 2048,
          startTime: '2026-10-31T12:00:00.000Z',
          durationMilliseconds: 123,
        },
      ],
    });

    render(<ApexLogPicker />);

    await waitFor(() => {
      expect(screen.getByText('MyTrigger')).toBeInTheDocument();
    });
    expect(screen.getByText('Success')).toBeInTheDocument();
  });

  it('renders a prompt to load a component first when the graph is empty, without crashing', async () => {
    useExplorerStore.setState({ graph: { nodes: [], edges: [] } });
    vi.mocked(listApexLogs).mockResolvedValue({ logs: [], available: true });

    render(<ApexLogPicker />);

    expect(await screen.findByText('Load a component first')).toBeInTheDocument();
  });

  it('does not crash when the service call itself rejects', async () => {
    vi.mocked(listApexLogs).mockRejectedValue(new Error('network error'));

    expect(() => render(<ApexLogPicker />)).not.toThrow();
  });
});
