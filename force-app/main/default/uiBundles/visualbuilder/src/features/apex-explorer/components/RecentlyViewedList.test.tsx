import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { RecentlyViewedList } from './RecentlyViewedList';
import { useExplorerStore } from '../store/explorerStore';

vi.mock('../hooks/useApexComponentLoader', () => ({
  useApexComponentLoader: vi.fn(() => ({
    loadComponent: vi.fn(),
    loading: false,
    error: null,
  })),
}));

describe('RecentlyViewedList', () => {
  beforeEach(() => {
    useExplorerStore.setState({
      recentlyViewed: [],
    });
  });

  it('renders nothing when recentlyViewed is empty', () => {
    const { container } = render(<RecentlyViewedList />);
    expect(container.firstChild).toBeNull();
  });

  it('renders recently viewed components with type badges', () => {
    useExplorerStore.setState({
      recentlyViewed: [
        { id: '01p000000000001', name: 'AccountHandler', type: 'Class' },
        { id: '01p000000000002', name: 'InvoiceTrigger', type: 'Trigger' },
      ],
    });

    render(<RecentlyViewedList />);

    expect(screen.getByText('AccountHandler')).toBeInTheDocument();
    expect(screen.getByText('InvoiceTrigger')).toBeInTheDocument();
    expect(screen.getAllByText('Class')).toHaveLength(1);
    expect(screen.getAllByText('Trigger')).toHaveLength(1);
  });

  it('displays recently viewed header', () => {
    useExplorerStore.setState({
      recentlyViewed: [
        { id: '01p000000000001', name: 'AccountHandler', type: 'Class' },
      ],
    });

    render(<RecentlyViewedList />);
    expect(screen.getByText('Recently Viewed')).toBeInTheDocument();
  });

  it('applies correct badge colors for different types', () => {
    useExplorerStore.setState({
      recentlyViewed: [
        { id: '01p000000000001', name: 'AccountHandler', type: 'Class' },
        { id: '01p000000000002', name: 'InvoiceTrigger', type: 'Trigger' },
      ],
    });

    render(<RecentlyViewedList />);

    const classBadge = screen.getByText('Class');
    const triggerBadge = screen.getByText('Trigger');

    expect(classBadge).toHaveClass('bg-blue-100', 'text-blue-700');
    expect(triggerBadge).toHaveClass('bg-purple-100', 'text-purple-700');
  });
});
