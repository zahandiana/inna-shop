/**
 * Tipuri (parțiale) pentru răspunsurile WooCommerce REST v3 și WP REST v2.
 * Modelăm doar câmpurile folosite; restul se păstrează în `wpRaw`.
 */

export type WcMeta = { id: number; key: string; value: unknown };

export type WcAddress = {
  first_name?: string;
  last_name?: string;
  company?: string;
  address_1?: string;
  address_2?: string;
  city?: string;
  state?: string;
  postcode?: string;
  country?: string;
  email?: string;
  phone?: string;
};

export type WcTerm = { id: number; name: string; slug: string };

export type WcImage = { id: number; src: string; name?: string; alt?: string };

export type WcCategory = {
  id: number;
  name: string;
  slug: string;
  parent: number;
  description: string;
  display: string;
  image: WcImage | null;
  menu_order: number;
  count: number;
};

export type WcBrand = {
  id: number;
  name: string;
  slug: string;
  description?: string;
  image?: WcImage | null;
};

export type WcAttribute = { id: number; name: string; slug: string; type: string };
export type WcAttributeTerm = { id: number; name: string; slug: string; menu_order: number };

export type WcProductAttribute = {
  id: number;
  name: string;
  position: number;
  visible: boolean;
  variation: boolean;
  options: string[];
};

export type WcDimensions = { length: string; width: string; height: string };

export type WcProduct = {
  id: number;
  name: string;
  slug: string;
  permalink: string;
  date_created_gmt: string | null;
  date_modified_gmt: string | null;
  type: "simple" | "variable" | "grouped" | "external";
  status: string;
  featured: boolean;
  catalog_visibility: string;
  description: string;
  short_description: string;
  sku: string;
  price: string;
  regular_price: string;
  sale_price: string;
  date_on_sale_from_gmt: string | null;
  date_on_sale_to_gmt: string | null;
  total_sales: number | string;
  tax_status: string;
  tax_class: string;
  manage_stock: boolean;
  stock_quantity: number | null;
  stock_status: string;
  weight: string;
  dimensions: WcDimensions;
  upsell_ids: number[];
  cross_sell_ids: number[];
  average_rating: string;
  rating_count: number;
  categories: WcTerm[];
  tags: WcTerm[];
  brands?: WcTerm[];
  images: WcImage[];
  attributes: WcProductAttribute[];
  default_attributes: { id: number; name: string; option: string }[];
  variations: number[];
  menu_order: number;
  meta_data: WcMeta[];
  yoast_head_json?: Record<string, unknown>;
};

export type WcVariation = {
  id: number;
  sku: string;
  status: string;
  price: string;
  regular_price: string;
  sale_price: string;
  manage_stock: boolean | "parent";
  stock_quantity: number | null;
  stock_status: string;
  weight: string;
  dimensions: WcDimensions;
  image: WcImage | null;
  attributes: { id: number; name: string; option: string }[];
  menu_order: number;
};

export type WcReview = {
  id: number;
  date_created_gmt: string;
  product_id: number;
  status: string;
  reviewer: string;
  reviewer_email: string;
  review: string;
  rating: number;
  verified: boolean;
};

export type WcCustomer = {
  id: number;
  date_created_gmt: string | null;
  email: string;
  first_name: string;
  last_name: string;
  username: string;
  billing: WcAddress;
  shipping: WcAddress;
  is_paying_customer: boolean;
  meta_data: WcMeta[];
};

export type WcOrderLine = {
  id: number;
  name: string;
  product_id: number;
  variation_id: number;
  quantity: number;
  subtotal: string;
  total: string;
  total_tax: string;
  sku: string;
  price: number | string;
  meta_data: WcMeta[];
};

export type WcOrder = {
  id: number;
  number: string;
  status: string;
  currency: string;
  date_created_gmt: string | null;
  date_modified_gmt: string | null;
  date_paid_gmt: string | null;
  date_completed_gmt: string | null;
  discount_total: string;
  shipping_total: string;
  total: string;
  total_tax: string;
  customer_id: number;
  customer_note: string;
  billing: WcAddress;
  shipping: WcAddress;
  payment_method: string;
  payment_method_title: string;
  transaction_id: string;
  meta_data: WcMeta[];
  line_items: WcOrderLine[];
  tax_lines: unknown[];
  shipping_lines: unknown[];
  fee_lines: unknown[];
  coupon_lines: unknown[];
};

export type WcOrderNote = {
  id: number;
  author: string;
  date_created_gmt: string;
  note: string;
  customer_note: boolean;
};

export type WcCoupon = {
  id: number;
  code: string;
  amount: string;
  discount_type: string;
  description: string;
  date_expires_gmt: string | null;
  usage_count: number;
  individual_use: boolean;
  product_ids: number[];
  excluded_product_ids: number[];
  usage_limit: number | null;
  usage_limit_per_user: number | null;
  free_shipping: boolean;
  product_categories: number[];
  excluded_product_categories: number[];
  minimum_amount: string;
  maximum_amount: string;
  email_restrictions: string[];
};

export type WpRendered = { rendered: string };

export type WpContent = {
  id: number;
  date_gmt: string | null;
  modified_gmt: string | null;
  slug: string;
  status: string;
  type: string;
  link: string;
  title: WpRendered;
  content: WpRendered;
  excerpt: WpRendered;
  parent?: number;
  menu_order?: number;
  template?: string;
  featured_media: number;
  yoast_head_json?: Record<string, unknown>;
};

export type WpMedia = {
  id: number;
  source_url: string;
  mime_type: string;
  title: WpRendered;
  alt_text: string;
  media_details?: { width?: number; height?: number; filesize?: number };
};
