export interface Product {
  id: string;
  name: string;
  price: number;
  stock: number;
  description?: string;
}
export interface ProductListResponse {
  data: Product[];
  meta: { total?: number; page?: number; limit?: number };
}
export interface LoginResponse {
  accessToken: string;
}
