import { act, fireEvent, render, screen } from '@testing-library/react';
import { NewApiButton, NewApiModal } from '../app/components/modals/NewApiModal';

const mockCreateApiAction = jest.fn();

jest.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: jest.fn() }),
}));

// Unit-test the UI against a fake server response, without importing server dependencies.
jest.mock('@/app/actions/api', () => ({
  createApiAction: (...args: unknown[]) => mockCreateApiAction(...args),
}));

jest.mock('../app/components/Typewriter', () => ({
  __esModule: true,
  default: ({ text }: { text: string }) => text,
}));

function fillForm() {
  fireEvent.change(screen.getByTestId('api-name-input'), { target: { value: 'Test API' } });
  fireEvent.change(screen.getByPlaceholderText('https://api.yourdomain.com'), {
    target: { value: 'https://example.invalid' },
  });
}

describe('NewApiModal', () => {
  beforeEach(() => {
    mockCreateApiAction.mockReset();
  });

  it('opens and closes the modal via the NewApiButton', () => {
    jest.useFakeTimers();
    try {
      render(<NewApiButton />);
      expect(screen.queryByTestId('new-api-form')).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: '+ New API' }));
      expect(screen.getByTestId('new-api-form')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      act(() => jest.runOnlyPendingTimers());
      expect(screen.queryByTestId('new-api-form')).not.toBeInTheDocument();
      expect(mockCreateApiAction).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  it('shows the success step after the server action succeeds', async () => {
    mockCreateApiAction.mockResolvedValue({
      success: true,
      api: { slug: 'test-api' },
      key: { rawKey: 'fake-test-value', apiKey: { key_prefix: 'fake' } },
    });
    render(<NewApiModal open={true} onClose={jest.fn()} />);
    expect(screen.queryByTestId('new-api-success')).not.toBeInTheDocument();

    fillForm();
    fireEvent.click(screen.getByTestId('create-api-btn'));

    expect(await screen.findByTestId('new-api-success')).toBeInTheDocument();
    expect(screen.queryByTestId('new-api-form')).not.toBeInTheDocument();
    expect(screen.getByText('Test API')).toBeInTheDocument();
    expect(mockCreateApiAction).toHaveBeenCalledTimes(1);
    expect(mockCreateApiAction).toHaveBeenCalledWith(
      'Test API',
      'production',
      '',
      'https://example.invalid'
    );
  });

  it('keeps the form open and displays the server error on failure', async () => {
    mockCreateApiAction.mockResolvedValue({ success: false, error: 'Could not create API' });
    render(<NewApiModal open={true} onClose={jest.fn()} />);
    fillForm();
    fireEvent.click(screen.getByTestId('create-api-btn'));

    expect(await screen.findByText('Could not create API')).toBeInTheDocument();
    expect(screen.getByTestId('new-api-form')).toBeInTheDocument();
    expect(screen.queryByTestId('new-api-success')).not.toBeInTheDocument();
    expect(screen.getByTestId('create-api-btn')).toBeEnabled();
    expect(screen.getByTestId('api-name-input')).toHaveValue('Test API');
  });
});
