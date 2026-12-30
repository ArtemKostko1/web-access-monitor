import { useState } from 'react';

/** Guards closing a dirty form: `requestClose` opens confirmation when `isDirty` and not `isLoading`, otherwise calls `onClose` immediately. */
export function useConfirmDiscard(
  isDirty: boolean,
  isLoading: boolean,
  onClose: () => void,
) {
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const requestClose = () => {
    if (isLoading) return;
    if (isDirty) setConfirmDiscard(true);
    else onClose();
  };
  const stay = () => setConfirmDiscard(false);
  const discard = () => {
    setConfirmDiscard(false);
    onClose();
  };
  return { confirmDiscard, requestClose, stay, discard };
}
