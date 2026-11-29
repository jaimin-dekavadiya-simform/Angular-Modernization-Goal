// Shapes of the shoplab-api JSON. Checked against the real responses, not guessed.

export interface Category {
  id: number;
  name: string;
  slug: string;
}

export interface Product {
  id: number;
  name: string;
  slug: string;
  description: string;
  price: number;
  stock: number;
  imageUrl: string | null;
  images: { width: number; url: string }[];
  rating: number;
  reviewCount: number;
  categoryId: number | null;
  category?: Category | null;
}

/** What the admin form sends to POST/PATCH /products. */
export interface ProductDraft {
  name: string;
  description: string;
  price: number;
  stock: number;
  categoryId?: number;
}

export interface Paginated<T> {
  data: T[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

export interface ProductQuery {
  search?: string;
  category?: string;
  sort?: string;
  page?: number;
  limit?: number;
}

export interface Review {
  id: number;
  rating: number;
  comment: string;
  createdAt: string;
  user?: { name: string };
}

export type Role = 'admin' | 'customer';

export interface AuthUser {
  id: number;
  email: string;
  name: string;
  role: Role;
}

export interface Order {
  id: number;
  status: string;
  total: number;
}
