import { fireEvent, render, screen } from '@testing-library/react';
import AnalyticsClient from '../app/(dashboard)/analytics/AnalyticsClient';

const mockPush = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
}));

describe('analytics time range', () => {
  beforeEach(() => mockPush.mockClear());

  it('navigates to the selected range so the server fetches matching data', () => {
    render(<AnalyticsClient analytics={null} range="all_time" />);
    fireEvent.click(screen.getByText('All Time'));
    fireEvent.click(screen.getByText('Last 7d'));
    expect(mockPush).toHaveBeenCalledWith('/analytics?range=7d', { scroll: false });
  });

  it('displays the range supplied by the server', () => {
    render(<AnalyticsClient analytics={null} range="24h" />);
    expect(screen.getByText('Last 24h')).toBeInTheDocument();
  });
});
