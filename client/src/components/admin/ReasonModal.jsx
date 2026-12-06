import { useEffect, useState } from 'react';
import { Alert, Button, Field, Modal, Textarea } from '../ui.jsx';

// Every admin decision asks for a written reason; it goes to the audit log and,
// where it applies, to the people affected.
export default function ReasonModal({
  open, onClose, title, description, label = 'Reason', confirmText, variant = 'danger-solid', minLength = 5, optional = false, onConfirm,
}) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (open) { setReason(''); setError(null); setBusy(false); }
  }, [open]);

  const valid = optional ? reason.trim().length === 0 || reason.trim().length >= minLength : reason.trim().length >= minLength;

  const submit = async (e) => {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    setError(null);
    try {
      await onConfirm(reason.trim() || undefined);
      onClose();
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open} onClose={onClose} title={title} description={description}
      footer={(
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="reason-form" variant={variant} loading={busy} disabled={!valid}>{confirmText}</Button>
        </>
      )}
    >
      <form id="reason-form" onSubmit={submit} className="space-y-3">
        <Field label={label} optional={optional} hint={`At least ${minLength} characters. Saved in the audit log.`}>
          <Textarea autoFocus maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        {error && <Alert tone="error">{error.message}</Alert>}
      </form>
    </Modal>
  );
}
