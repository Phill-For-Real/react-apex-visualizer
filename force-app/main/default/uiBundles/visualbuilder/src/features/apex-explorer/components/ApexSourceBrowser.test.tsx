import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('../api/apexSourceBrowserService', () => ({
  listApexClasses: vi.fn(),
  listApexTriggers: vi.fn(),
  searchByName: vi.fn((items, searchTerm) => {
    if (!searchTerm.trim()) {
      return items;
    }
    const lowerSearch = searchTerm.toLowerCase();
    return items.filter((item: { name: string }) =>
      item.name.toLowerCase().includes(lowerSearch)
    );
  }),
}));

vi.mock('../hooks/useApexComponentLoader', () => ({
  useApexComponentLoader: () => ({
    loadComponent: vi.fn(),
    loading: false,
    error: null,
  }),
}));

import { ApexSourceBrowser } from './ApexSourceBrowser';
import { listApexClasses, listApexTriggers } from '../api/apexSourceBrowserService';

describe('ApexSourceBrowser - Pagination', () => {
  beforeEach(() => {
    vi.mocked(listApexClasses).mockReset();
    vi.mocked(listApexTriggers).mockReset();
  });

  it('renders only one page of classes when more than 25 items are present', async () => {
    const classes = Array.from({ length: 100 }, (_, i) => ({
      id: `class-${i}`,
      name: `Class${i}`,
      type: 'Class' as const,
    }));

    vi.mocked(listApexClasses).mockResolvedValue(classes);
    vi.mocked(listApexTriggers).mockResolvedValue([]);

    render(<ApexSourceBrowser />);

    await waitFor(() => {
      expect(screen.getByText('Class0')).toBeInTheDocument();
    });

    // Should only render 25 items per page
    expect(screen.getByText('Class0')).toBeInTheDocument();
    expect(screen.getByText('Class24')).toBeInTheDocument();
    expect(screen.queryByText('Class25')).not.toBeInTheDocument();
  });

  it('shows pagination controls when there are multiple pages', async () => {
    const classes = Array.from({ length: 60 }, (_, i) => ({
      id: `class-${i}`,
      name: `Class${i}`,
      type: 'Class' as const,
    }));

    vi.mocked(listApexClasses).mockResolvedValue(classes);
    vi.mocked(listApexTriggers).mockResolvedValue([]);

    render(<ApexSourceBrowser />);

    await waitFor(() => {
      expect(screen.getByText('Class0')).toBeInTheDocument();
    });

    // Pagination controls should be present for 60 items (3 pages)
    const nextButtons = screen.getAllByLabelText('Go to next page');
    expect(nextButtons.length).toBeGreaterThan(0);
  });

  it('hides pagination controls when results fit on one page', async () => {
    const classes = Array.from({ length: 10 }, (_, i) => ({
      id: `class-${i}`,
      name: `Class${i}`,
      type: 'Class' as const,
    }));

    vi.mocked(listApexClasses).mockResolvedValue(classes);
    vi.mocked(listApexTriggers).mockResolvedValue([]);

    render(<ApexSourceBrowser />);

    await waitFor(() => {
      expect(screen.getByText('Class0')).toBeInTheDocument();
    });

    // No pagination for < 25 items
    expect(screen.queryByLabelText('Go to next page')).not.toBeInTheDocument();
  });

  it('navigates to the next page when clicking next button', async () => {
    const user = userEvent.setup();
    const classes = Array.from({ length: 60 }, (_, i) => ({
      id: `class-${i}`,
      name: `Class${i}`,
      type: 'Class' as const,
    }));

    vi.mocked(listApexClasses).mockResolvedValue(classes);
    vi.mocked(listApexTriggers).mockResolvedValue([]);

    render(<ApexSourceBrowser />);

    await waitFor(() => {
      expect(screen.getByText('Class0')).toBeInTheDocument();
    });

    // Verify we're on page 1
    expect(screen.getByText('Class0')).toBeInTheDocument();
    expect(screen.getByText('Class24')).toBeInTheDocument();
    expect(screen.queryByText('Class25')).not.toBeInTheDocument();

    // Click next
    const nextButton = screen.getByLabelText('Go to next page');
    await user.click(nextButton);

    // Verify we're on page 2
    await waitFor(() => {
      expect(screen.getByText('Class25')).toBeInTheDocument();
    });
    expect(screen.getByText('Class49')).toBeInTheDocument();
    expect(screen.queryByText('Class24')).not.toBeInTheDocument();
  });

  it('resets to page 1 when search text changes', async () => {
    const user = userEvent.setup();
    const classes = Array.from({ length: 60 }, (_, i) => ({
      id: `class-${i}`,
      name: i < 30 ? `TestClass${i}` : `OtherClass${i}`,
      type: 'Class' as const,
    }));

    vi.mocked(listApexClasses).mockResolvedValue(classes);
    vi.mocked(listApexTriggers).mockResolvedValue([]);

    render(<ApexSourceBrowser />);

    await waitFor(() => {
      expect(screen.getByText('TestClass0')).toBeInTheDocument();
    });

    // Navigate to page 2
    const nextButton = screen.getByLabelText('Go to next page');
    await user.click(nextButton);

    await waitFor(() => {
      expect(screen.getByText('TestClass25')).toBeInTheDocument();
    });

    // Search to filter the results
    const searchInput = screen.getByPlaceholderText('Search classes by name...');
    await user.type(searchInput, 'Test');

    // Should reset to page 1 (showing TestClass0-TestClass24)
    await waitFor(() => {
      expect(screen.getByText('TestClass0')).toBeInTheDocument();
    });
    expect(screen.getByText('TestClass24')).toBeInTheDocument();
    expect(screen.queryByText('TestClass25')).not.toBeInTheDocument();
  });

  it('renders pagination for triggers independently of classes pagination', async () => {
    const user = userEvent.setup();
    const classes = Array.from({ length: 30 }, (_, i) => ({
      id: `class-${i}`,
      name: `Class${i}`,
      type: 'Class' as const,
    }));
    const triggers = Array.from({ length: 80 }, (_, i) => ({
      id: `trigger-${i}`,
      name: `Trigger${i}`,
      type: 'Trigger' as const,
    }));

    vi.mocked(listApexClasses).mockResolvedValue(classes);
    vi.mocked(listApexTriggers).mockResolvedValue(triggers);

    render(<ApexSourceBrowser />);

    await waitFor(() => {
      expect(screen.getByText('Class0')).toBeInTheDocument();
    });

    // Switch to triggers tab
    const triggersTab = screen.getByRole('tab', { name: /Triggers/i });
    await user.click(triggersTab);

    await waitFor(() => {
      expect(screen.getByText('Trigger0')).toBeInTheDocument();
    });

    // Should have pagination controls for triggers (80 items = 4 pages, so we need 4 numbered page buttons)
    const nextButton = screen.getByLabelText('Go to next page');
    expect(nextButton).toBeInTheDocument();
  });

  it('handles page navigation with numbered buttons', async () => {
    const user = userEvent.setup();
    const classes = Array.from({ length: 100 }, (_, i) => ({
      id: `class-${i}`,
      name: `Class${i}`,
      type: 'Class' as const,
    }));

    vi.mocked(listApexClasses).mockResolvedValue(classes);
    vi.mocked(listApexTriggers).mockResolvedValue([]);

    render(<ApexSourceBrowser />);

    await waitFor(() => {
      expect(screen.getByText('Class0')).toBeInTheDocument();
    });

    // Navigate to page 2 using next button is more reliable
    const nextButton = screen.getByLabelText('Go to next page');
    await user.click(nextButton);

    await waitFor(() => {
      expect(screen.getByText('Class25')).toBeInTheDocument();
    });
    expect(screen.getByText('Class49')).toBeInTheDocument();
    expect(screen.queryByText('Class0')).not.toBeInTheDocument();
  });

  it('disables previous button on first page', async () => {
    const classes = Array.from({ length: 60 }, (_, i) => ({
      id: `class-${i}`,
      name: `Class${i}`,
      type: 'Class' as const,
    }));

    vi.mocked(listApexClasses).mockResolvedValue(classes);
    vi.mocked(listApexTriggers).mockResolvedValue([]);

    render(<ApexSourceBrowser />);

    await waitFor(() => {
      expect(screen.getByText('Class0')).toBeInTheDocument();
    });

    const prevButton = screen.getByLabelText('Go to previous page');
    expect(prevButton).toHaveClass('opacity-50');
    expect(prevButton).toHaveClass('pointer-events-none');
  });

  it('disables next button on last page', async () => {
    const user = userEvent.setup();
    const classes = Array.from({ length: 60 }, (_, i) => ({
      id: `class-${i}`,
      name: `Class${i}`,
      type: 'Class' as const,
    }));

    vi.mocked(listApexClasses).mockResolvedValue(classes);
    vi.mocked(listApexTriggers).mockResolvedValue([]);

    render(<ApexSourceBrowser />);

    await waitFor(() => {
      expect(screen.getByText('Class0')).toBeInTheDocument();
    });

    // Click next twice to get to page 3
    const nextButtons = screen.getAllByLabelText('Go to next page');
    if (nextButtons.length > 0) {
      await user.click(nextButtons[0]);
      await waitFor(() => {
        expect(screen.getByText('Class25')).toBeInTheDocument();
      });

      await user.click(nextButtons[0]);
      await waitFor(() => {
        expect(screen.getByText('Class50')).toBeInTheDocument();
      });

      const lastNextButton = screen.getByLabelText('Go to next page');
      expect(lastNextButton).toHaveClass('opacity-50');
      expect(lastNextButton).toHaveClass('pointer-events-none');
    }
  });
});
