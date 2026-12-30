import { Group, NativeSelect, Pagination, Text } from '@mantine/core';

/** Displays the total, page selection and configurable number of rows per page. */
export function TablePagination({
  total,
  pages,
  page,
  onChange,
  pageSize,
  onPageSizeChange,
  pageSizeOptions = [10, 15, 25, 50],
}: {
  total: number;
  pages: number;
  page: number;
  onChange: (page: number) => void;
  pageSize: number;
  onPageSizeChange: (pageSize: number) => void;
  pageSizeOptions?: number[];
}) {
  return (
    <Group justify="flex-end">
      <NativeSelect
        label="На странице"
        value={String(pageSize)}
        onChange={(event) =>
          onPageSizeChange(Number(event.currentTarget.value))
        }
        data={pageSizeOptions.map(String)}
      />
      <Text>Всего: {total}</Text>
      <Pagination total={pages} value={page} onChange={onChange} />
    </Group>
  );
}
