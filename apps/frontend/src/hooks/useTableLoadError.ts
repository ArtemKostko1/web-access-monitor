import { useEffect } from 'react';
import { notifications } from '@mantine/notifications';

export function useTableLoadError(isError: boolean, message: string) {
  useEffect(() => {
    if (isError) notifications.show({ message, color: 'red' });
  }, [isError, message]);
}
