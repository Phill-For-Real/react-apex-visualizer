import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NavigationBreadcrumb } from './NavigationBreadcrumb';
import { useExplorerStore } from '../store/explorerStore';
import { useApexComponentLoader } from '../hooks/useApexComponentLoader';

vi.mock('../hooks/useApexComponentLoader', () => ({
  useApexComponentLoader: vi.fn(() => ({
    loadComponent: vi.fn(),
    loading: false,
    error: null,
  })),
}));

describe('NavigationBreadcrumb', () => {
  beforeEach(() => {
    // Reset store to empty state
    useExplorerStore.setState({
      navigationHistory: [],
      positions: {},
      collapsedGroups: [],
      activeFilters: [],
      activeTraceId: null,
      notes: {},
      dependencyStatus: 'idle',
      dependencyMessage: null,
      runtimeOverlayStatus: 'idle',
      runtimeOverlayMessage: null,
      selectedNodeId: null,
      searchQuery: '',
    });
  });

  it('renders nothing when navigation history is empty', () => {
    const { container } = render(<NavigationBreadcrumb />);
    expect(container.firstChild).toBeNull();
  });

  it('renders breadcrumb with a single entry', () => {
    useExplorerStore.setState({
      navigationHistory: [{ id: '001', name: 'TestClass', type: 'Class' }],
    });

    render(<NavigationBreadcrumb />);

    expect(screen.getByText(/TestClass/)).toBeInTheDocument();
    expect(screen.getByText(/\(Class\)/)).toBeInTheDocument();
  });

  it('renders breadcrumb with multiple entries', () => {
    useExplorerStore.setState({
      navigationHistory: [
        { id: '001', name: 'FirstClass', type: 'Class' },
        { id: '002', name: 'SecondClass', type: 'Class' },
        { id: '003', name: 'MyTrigger', type: 'Trigger' },
      ],
    });

    render(<NavigationBreadcrumb />);

    expect(screen.getByText(/FirstClass/)).toBeInTheDocument();
    expect(screen.getByText(/SecondClass/)).toBeInTheDocument();
    expect(screen.getByText(/MyTrigger/)).toBeInTheDocument();
  });

  it('marks the last entry as the current page (not clickable)', () => {
    useExplorerStore.setState({
      navigationHistory: [
        { id: '001', name: 'FirstClass', type: 'Class' },
        { id: '002', name: 'CurrentClass', type: 'Class' },
      ],
    });

    render(<NavigationBreadcrumb />);

    // The last entry should have the aria-current="page" from BreadcrumbPage
    const lastItem = screen.getByText(/CurrentClass/).closest('[role="link"]');
    expect(lastItem).toHaveAttribute('aria-current', 'page');
  });

  it('renders earlier entries as clickable links', () => {
    useExplorerStore.setState({
      navigationHistory: [
        { id: '001', name: 'FirstClass', type: 'Class' },
        { id: '002', name: 'SecondClass', type: 'Class' },
      ],
    });

    render(<NavigationBreadcrumb />);

    // The first entry should be a button (link)
    const firstLink = screen.getByRole('button', { name: /FirstClass/ });
    expect(firstLink).toBeInTheDocument();
  });

  it('calls truncateNavigationHistory and loadComponent when a breadcrumb is clicked', async () => {
    const user = userEvent.setup();
    const loadComponentMock = vi.fn();

    vi.mocked(useApexComponentLoader).mockReturnValue({
      loadComponent: loadComponentMock,
      loading: false,
      error: null,
    });

    useExplorerStore.setState({
      navigationHistory: [
        { id: '001', name: 'FirstClass', type: 'Class' },
        { id: '002', name: 'SecondClass', type: 'Class' },
        { id: '003', name: 'ThirdClass', type: 'Class' },
      ],
    });

    const { rerender } = render(<NavigationBreadcrumb />);

    // Click on the first breadcrumb
    const firstLink = screen.getByRole('button', { name: /FirstClass/ });
    await user.click(firstLink);

    // Should have called loadComponent with the correct entry
    expect(loadComponentMock).toHaveBeenCalledWith({
      id: '001',
      name: 'FirstClass',
      type: 'Class',
    });

    // Rerender to get updated state
    rerender(<NavigationBreadcrumb />);

    // Check that history was truncated (in the store)
    const currentHistory = useExplorerStore.getState().navigationHistory;
    expect(currentHistory).toEqual([{ id: '001', name: 'FirstClass', type: 'Class' }]);
  });

  it('renders type labels alongside names', () => {
    useExplorerStore.setState({
      navigationHistory: [
        { id: '001', name: 'MyClass', type: 'Class' },
        { id: '002', name: 'MyTrigger', type: 'Trigger' },
      ],
    });

    render(<NavigationBreadcrumb />);

    const classLabel = screen.getAllByText(/\(Class\)/)[0];
    const triggerLabel = screen.getByText(/\(Trigger\)/);

    expect(classLabel).toBeInTheDocument();
    expect(triggerLabel).toBeInTheDocument();
  });
});
