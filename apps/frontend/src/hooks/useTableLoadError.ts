import { useEffect } from 'react';
import { notifications } from '@mantine/notifications';

/** Shows a red Mantine notification with `message` when `isError` is true on mount or transitions to true (and if `message` changes while still true). */
export function useTableLoadError(isError: boolean, message: string) {
  useEffect(() => {
    if (isError) notifications.show({ message, color: 'red' });
  }, [isError, message]);
}
