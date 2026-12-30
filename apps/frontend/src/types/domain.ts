import type { Category } from './category';

export interface Domain {
  id: number;
  name: string;
  category: Category;
}

export interface DomainQuery {
  token: string;
  search?: string;
  categoryId?: number;
  sort?: 'name' | 'category';
  direction?: 'asc' | 'desc';
  page?: number;
  limit?: number;
}
