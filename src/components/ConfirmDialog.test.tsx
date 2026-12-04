import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ConfirmDialog from './ConfirmDialog';

const setup = (props: Partial<React.ComponentProps<typeof ConfirmDialog>> = {}) => {
  const onConfirm = vi.fn();
  const onCancel = vi.fn();
  render(
    <ConfirmDialog open title="Hapus invoice?" description="Tidak bisa dikembalikan." confirmLabel="Hapus" onConfirm={onConfirm} onCancel={onCancel} {...props} />
  );
  return { onConfirm, onCancel, user: userEvent.setup() };
};

describe('ConfirmDialog', () => {
  it('renders nothing when closed', () => {
    render(<ConfirmDialog open={false} title="x" onConfirm={() => {}} onCancel={() => {}} />);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('is an accessible modal that focuses Cancel first', async () => {
    setup();
    const dialog = screen.getByRole('alertdialog', { name: 'Hapus invoice?' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAccessibleDescription('Tidak bisa dikembalikan.');
    // Headless UI moves focus on the next frame.
    await waitFor(() => expect(screen.getByRole('button', { name: 'Batal' })).toHaveFocus());
  });

  it('confirms and cancels', async () => {
    const { onConfirm, onCancel, user } = setup();
    await user.click(screen.getByRole('button', { name: 'Hapus' }));
    expect(onConfirm).toHaveBeenCalledOnce();
    await user.click(screen.getByRole('button', { name: 'Batal' }));
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it('closes on Escape', async () => {
    const { onCancel, user } = setup();
    await user.keyboard('{Escape}');
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it('keeps focus inside the dialog', async () => {
    const { user } = setup();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Batal' })).toHaveFocus());
    await user.tab();
    expect(screen.getByRole('button', { name: 'Hapus' })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Batal' })).toHaveFocus();
  });

  it('disables the buttons and ignores Escape while loading', async () => {
    const { onCancel, user } = setup({ loading: true });
    expect(screen.getByRole('button', { name: 'Hapus' })).toBeDisabled();
    await user.keyboard('{Escape}');
    expect(onCancel).not.toHaveBeenCalled();
  });
});
