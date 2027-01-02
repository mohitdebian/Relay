import { fireEvent, render, screen } from '@testing-library/react';
import LogsClient from '../app/(dashboard)/logs/LogsClient';

jest.mock('../app/components/LocalTime', () => ({
  __esModule: true,
  default: () => null,
}));

const logs = [
  {
    id: 1,
    time: '2027-01-01T00:00:00Z',
    method: 'GET',
    path: '/items',
    status: 200,
    latency: '1ms',
    api: 'Catalog',
  },
  {
    id: 2,
    time: '2027-01-01T00:00:00Z',
    method: 'PATCH',
    path: '/items/1',
    status: 404,
    latency: '2ms',
    api: 'Orders',
  },
  {
    id: 3,
    time: '2027-01-01T00:00:00Z',
    method: 'GET',
    path: '/redirect',
    status: 302,
    latency: '3ms',
    api: 'Catalog',
  },
];

function selectFilter(label: string, option: string) {
  fireEvent.click(screen.getByText(label));
  fireEvent.click(screen.getByText(option, { selector: '.cd-option-label' }));
}

it('filters by the actual API name rather than the request path', () => {
  render(<LogsClient initialLogs={logs} />);
  selectFilter('API', 'Orders');
  expect(screen.getByText('/items/1')).toBeInTheDocument();
  expect(screen.queryByText('/items')).not.toBeInTheDocument();
  expect(screen.queryByText('/redirect')).not.toBeInTheDocument();
});

it('includes methods present in the logs and combines filters', () => {
  render(<LogsClient initialLogs={logs} />);
  selectFilter('Method', 'PATCH');
  selectFilter('Status', 'Success (2xx)');
  expect(screen.getByText('No logs found matching filters.')).toBeInTheDocument();
});

it('does not classify redirects as errors', () => {
  render(<LogsClient initialLogs={logs} />);
  selectFilter('Status', 'Error (4xx/5xx)');
  expect(screen.getByText('/items/1')).toBeInTheDocument();
  expect(screen.queryByText('/redirect')).not.toBeInTheDocument();
  expect(screen.queryByText('/items')).not.toBeInTheDocument();
});
