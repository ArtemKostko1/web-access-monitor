import { useState } from 'react';

/** Filters and sorts named records before paging; callers may supply a domain-specific predicate. */
export function useDirectoryList<T extends { name: string }>(
  items: T[],
  include: (item: T) => boolean = () => true,
) {
  const [search, setSearchValue] = useState('');
  const [sort, setSort] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const setSearch = (value: string) => {
    setSearchValue(value);
    setPage(1);
  };
  const filtered = items
    .filter(include)
    .filter((item) =>
      item.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()),
    )
    .slice()
    .sort(
      (a, b) => a.name.localeCompare(b.name, 'ru') * (sort === 'asc' ? 1 : -1),
    );
  const pages = Math.max(1, Math.ceil(filtered.length / 20));
  const currentPage = Math.min(page, pages);
  return {
    search,
    setSearch,
    sort,
    toggleSort: () => setSort(sort === 'asc' ? 'desc' : 'asc'),
    setPage,
    currentPage,
    pages,
    total: filtered.length,
    records: filtered.slice((currentPage - 1) * 20, currentPage * 20),
  };
}
