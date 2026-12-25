import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/client/api';
import { fakeServer, show } from '@/lib/client/testing';
import { FieldProblem, useForm } from '@/lib/client/useForm';
import { Avatar } from './Avatar';
import { Button } from './Button';
import { Dialog } from './Dialog';
import { FormError, LoadError } from './Feedback';
import { SelectField, TextField } from './Field';
import { Picture } from './Picture';
import { useStatus } from './Status';

describe('fields', () => {
  it('tie the label, hint and error to the input', () => {
    const { rerender } = render(<TextField label="Email" name="email" hint="Work or home" />);
    const input = screen.getByLabelText('Email');
    expect(input).toHaveAccessibleDescription('Work or home');
    expect(input).toBeValid();
    rerender(<TextField label="Email" name="email" hint="Work or home" error="Fill this in." />);
    expect(input).toHaveAccessibleDescription('Fill this in.');
    expect(input).toBeInvalid();
  });

  it('offer choices', async () => {
    const options = [{ value: 'a', label: 'First' }, { value: 'b', label: 'Second' }];
    render(<SelectField label="Order" options={options} defaultValue="a" />);
    await userEvent.selectOptions(screen.getByLabelText('Order'), 'Second');
    expect(screen.getByLabelText('Order')).toHaveValue('b');
  });
});

describe('Picture', () => {
  it('shows a placeholder of the same size without an address', () => {
    render(<Picture src={null} alt="Oslo" className="w-full h-56" />);
    expect(screen.getByRole('img', { name: 'Oslo' })).toHaveClass('w-full', 'h-56');
  });

  it('replaces a broken picture, and tries again with another address', () => {
    const { rerender } = render(<Picture src="https://img.example/a.jpg" alt="Oslo" className="h-56" />);
    const image = screen.getByRole('img', { name: 'Oslo' });
    expect(image).toHaveAttribute('referrerpolicy', 'no-referrer');
    fireEvent.error(image);
    expect(screen.getByRole('img', { name: 'Oslo' })).not.toHaveAttribute('src');
    expect(screen.getByRole('img', { name: 'Oslo' })).toHaveClass('h-56');
    rerender(<Picture src="https://img.example/b.jpg" alt="Oslo" className="h-56" />);
    expect(screen.getByRole('img', { name: 'Oslo' })).toHaveAttribute('src', 'https://img.example/b.jpg');
  });

  it('is silent when it only decorates', () => {
    render(<Picture src={null} alt="" />);
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });
});

it('Avatar falls back to initials in any script', () => {
  const { container, rerender } = render(<Avatar name="Ana Maria Lima" photoUrl="https://img.example/a.jpg" />);
  fireEvent.error(container.querySelector('img')!);
  expect(container).toHaveTextContent('AL');
  rerender(<Avatar name="𠮷田" photoUrl={null} />);
  expect(container).toHaveTextContent('𠮷');
});

it('Dialog takes the focus, closes on Escape and gives the focus back', async () => {
  fakeServer();
  function Page() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button onClick={() => setOpen(true)}>open</button>
        {open && (
          <Dialog title="Delete trip" onClose={() => setOpen(false)}>
            <button data-autofocus>Keep it</button>
          </Dialog>
        )}
      </>
    );
  }
  show(<Page />);
  await userEvent.click(screen.getByText('open'));
  const dialog = screen.getByRole('dialog', { name: 'Delete trip' });
  expect(screen.getByText('Keep it')).toHaveFocus();
  // What a browser does on Escape.
  fireEvent(dialog, new Event('cancel', { cancelable: true }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.getByText('open')).toHaveFocus();
});

describe('a dialog that the browser closes by itself', () => {
  // Chromium does this on repeated Escapes, without asking first.
  const closeNatively = (dialog: HTMLElement) => {
    (dialog as HTMLDialogElement).close();
    fireEvent(dialog, new Event('close'));
  };

  it('is open again when its owner wants to keep it', () => {
    fakeServer();
    const onClose = vi.fn();
    show(<Dialog title="Saving" onClose={onClose}><button data-autofocus>wait</button></Dialog>);
    closeNatively(screen.getByRole('dialog'));
    expect(onClose).toHaveBeenCalledOnce();
    expect(screen.getByRole('dialog', { name: 'Saving' })).toHaveAttribute('open');
    expect(screen.getByText('wait')).toHaveFocus();
  });

  it('is gone for its owner too', () => {
    fakeServer();
    function Page() {
      const [open, setOpen] = useState(true);
      return open ? <Dialog title="Note" onClose={() => setOpen(false)}>text</Dialog> : 'closed';
    }
    show(<Page />);
    closeNatively(screen.getByRole('dialog'));
    expect(screen.getByText('closed')).toBeInTheDocument();
  });
});

it('messages appear inside an open dialog, where they can be read and dismissed, and outlive it', async () => {
  fakeServer();
  function Page() {
    const showStatus = useStatus();
    const [open, setOpen] = useState(true);
    if (!open) return 'closed';
    return (
      <Dialog title="Delete" onClose={() => setOpen(false)}>
        <button onClick={() => showStatus('Broken', 'error')}>go</button>
      </Dialog>
    );
  }
  show(<Page />);
  const dialog = screen.getByRole('dialog');
  // There before its text, or it would not be read out.
  const inside = within(dialog).getByRole('status');
  expect(inside).toBeEmptyDOMElement();
  await userEvent.click(screen.getByText('go'));
  expect(inside).toHaveTextContent('Broken');
  expect(screen.getAllByText('Broken')).toHaveLength(1);
  await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
  expect(screen.getByRole('status')).toHaveTextContent('Broken');
  await userEvent.click(screen.getByRole('button', { name: 'Dismiss message' }));
  expect(screen.queryByText('Broken')).not.toBeInTheDocument();
});

it('LoadError says what happened and offers to try again', async () => {
  fakeServer();
  const retry = vi.fn();
  show(<LoadError error={new ApiError(0, 'NETWORK')} retry={retry} />);
  expect(screen.getByRole('alert')).toHaveTextContent('No connection');
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(retry).toHaveBeenCalledTimes(1);
});

it('messages are read out, replace each other and can be dismissed', async () => {
  fakeServer();
  function Page() {
    const showStatus = useStatus();
    return (
      <>
        <button onClick={() => showStatus('Saved')}>one</button>
        <button onClick={() => showStatus('Broken', 'error')}>two</button>
      </>
    );
  }
  show(<Page />);
  await userEvent.click(screen.getByText('one'));
  expect(screen.getByRole('status')).toHaveTextContent('Saved');
  await userEvent.click(screen.getByText('two'));
  expect(screen.getByRole('status')).toHaveTextContent(/^Broken$/);
  await userEvent.click(screen.getByRole('button', { name: 'Dismiss message' }));
  expect(screen.getByRole('status')).toBeEmptyDOMElement();
});

describe('useForm', () => {
  function Form({ send }: { send: (values: FormData) => Promise<void | 'leaving'> }) {
    const { onSubmit, busy, error, fields } = useForm(send);
    return (
      <form onSubmit={onSubmit}>
        <FormError>{error}</FormError>
        <TextField label="Name" name="name" error={fields.name} />
        <TextField label="Email" name="email" error={fields.email} />
        <Button type="submit" busy={busy}>{busy ? 'Sending' : 'Send'}</Button>
      </form>
    );
  }
  const press = () => fireEvent.submit(screen.getByRole('button').closest('form')!);

  it('sends once, however often it is pressed', async () => {
    let finish = () => {};
    const send = vi.fn(() => new Promise<void>((done) => (finish = done)));
    render(<Form send={send} />);
    press();
    press();
    press();
    expect(send).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button')).toHaveTextContent('Sending');
    finish();
    await waitFor(() => expect(screen.getByRole('button')).toHaveTextContent('Send'));
    press();
    expect(send).toHaveBeenCalledTimes(2);
    finish();
    await screen.findByText('Send');
  });

  it('stays busy while another page loads', async () => {
    const send = vi.fn(async () => 'leaving' as const);
    render(<Form send={send} />);
    press();
    await new Promise((done) => setTimeout(done, 10));
    press();
    expect(send).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button')).toHaveTextContent('Sending');
  });

  it('puts problems beside their fields, focuses the first and keeps what was typed', async () => {
    const send = async () => {
      throw new ApiError(400, 'BAD_INPUT', { issues: [{ path: 'email', code: 'invalid_format' }] });
    };
    render(<Form send={send} />);
    await userEvent.type(screen.getByLabelText('Email'), 'nobody');
    press();
    await waitFor(() => expect(screen.getByLabelText('Email')).toBeInvalid());
    expect(screen.getByLabelText('Email')).toHaveFocus();
    expect(screen.getByLabelText('Email')).toHaveValue('nobody');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows problems of fields that the form does not have', async () => {
    const send = async () => {
      throw new ApiError(400, 'BAD_INPUT', { issues: [{ path: 'token', code: 'too_big' }] });
    };
    render(<Form send={send} />);
    press();
    expect(await screen.findByRole('alert')).toHaveTextContent('Something in the form is not right');
  });

  it('takes problems that the browser finds itself', async () => {
    const send = async () => {
      throw new FieldProblem({ name: 'Two names, please.' });
    };
    render(<Form send={send} />);
    press();
    expect(await screen.findByText('Two names, please.')).toBeInTheDocument();
  });
});
