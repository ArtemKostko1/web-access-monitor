import { Group, Pagination, Text } from '@mantine/core';

/** Displays the total number of records and selects a page in the range 1..pages. */
export function TablePagination({
  total,
  pages,
  page,
  onChange,
}: {
  total: number;
  pages: number;
  page: number;
  onChange: (page: number) => void;
}) {
  return (
    <Group justify="flex-end">
      <Text>Всего: {total}</Text>
      <Pagination total={pages} value={page} onChange={onChange} />
    </Group>
  );
}
