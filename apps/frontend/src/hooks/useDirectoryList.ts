import { useState } from 'react';
import { DEFAULT_DIRECTORY_PAGE_SIZE } from '../constants/pagination';

/** Searches and sorts named records before paging, with optional records placed first. */
export function useDirectoryList<T extends { name: string }>(
  items: T[],
  isPrioritized: (item: T) => boolean = () => false,
) {
  const [search, setSearchValue] = useState('');
  const [sort, setSort] = useState<'asc' | 'desc' | undefined>('asc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSizeValue] = useState(DEFAULT_DIRECTORY_PAGE_SIZE);
  const setPageSize = (value: number) => {
    setPageSizeValue(value);
    setPage(1);
  };
  const setSearch = (value: string) => {
    setSearchValue(value);
    setPage(1);
  };
  const filtered = items
    .filter((item) =>
      item.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()),
    )
    .slice()
    .sort(
      (a, b) =>
        Number(isPrioritized(b)) - Number(isPrioritized(a)) ||
        (sort
          ? a.name.localeCompare(b.name, 'ru') * (sort === 'asc' ? 1 : -1)
          : 0),
    );
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pages);
  return {
    search,
    setSearch,
    sort,
    toggleSort: () => {
      setSort(sort === undefined ? 'asc' : sort === 'asc' ? 'desc' : undefined);
      setPage(1);
    },
    setPage,
    pageSize,
    setPageSize,
    currentPage,
    pages,
    total: filtered.length,
    records: filtered.slice(
      (currentPage - 1) * pageSize,
      currentPage * pageSize,
    ),
  };
}
