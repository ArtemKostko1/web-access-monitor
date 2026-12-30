import { useId } from 'react';
import { Group, NativeSelect, Pagination, Text } from '@mantine/core';
import { DIRECTORY_PAGE_SIZES } from '../../../constants/pagination';

/** Displays the total, page selection and configurable number of rows per page. */
export function TablePagination({
  total,
  pages,
  page,
  onChange,
  pageSize,
  onPageSizeChange,
  pageSizeOptions = DIRECTORY_PAGE_SIZES,
}: {
  total: number;
  pages: number;
  page: number;
  onChange: (page: number) => void;
  pageSize: number;
  onPageSizeChange: (pageSize: number) => void;
  pageSizeOptions?: readonly number[];
}) {
  const pageSizeId = useId();
  return (
    <Group justify="flex-end">
      <Group gap="xs" wrap="nowrap">
        <Text component="label" htmlFor={pageSizeId}>
          На странице
        </Text>
        <NativeSelect
          id={pageSizeId}
          w={80}
          value={String(pageSize)}
          onChange={(event) =>
            onPageSizeChange(Number(event.currentTarget.value))
          }
          data={pageSizeOptions.map(String)}
        />
      </Group>
      <Text>Всего: {total}</Text>
      <Pagination total={pages} value={page} onChange={onChange} />
    </Group>
  );
}
