export interface User {
  id: number;
  name: string;
  email: string;
  role: 'user' | 'admin';
  status: 'active' | 'suspended';
  avatar_url: string | null;
  created_at: string;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string | null;
}

export interface ProductImage {
  id: number;
  image_url: string;
  sort_order: number;
}

export interface Product {
  id: number;
  seller_id: number;
  category_id: number;
  title: string;
  slug: string;
  description: string;
  price_inr: number;
  status: 'pending' | 'approved' | 'rejected' | 'suspended';
  file_original_name: string;
  file_mime: string;
  file_size: number;
  download_count: number;
  created_at: string;
  seller_name: string;
  seller_avatar?: string | null;
  seller_joined_at?: string;
  category_name: string;
  category_slug: string;
  avg_rating: number;
  review_count: number;
  sales_count: number;
  images: ProductImage[];
}

export interface Review {
  id: number;
  rating: number;
  comment: string;
  created_at: string;
  user_name: string;
  user_avatar: string | null;
  verified_purchase: number;
}

export interface OrderRecord {
  id: number;
  order_number: string;
  total_inr: number;
  status: 'pending' | 'paid' | 'failed' | 'refunded';
  razorpay_order_id: string;
  created_at: string;
  product_id: number;
  price_inr: number;
  product_title: string;
  product_slug: string;
  file_original_name: string;
  file_size: number;
  file_mime: string;
  seller_name: string;
  cover_image: string | null;
  payment_method: string | null;
}

export interface SellerProductRow {
  id: number;
  title: string;
  slug: string;
  description: string;
  price_inr: number;
  status: 'pending' | 'approved' | 'rejected' | 'suspended';
  category_id: number;
  category_name: string;
  file_original_name: string;
  file_size: number;
  download_count: number;
  created_at: string;
  cover_image: string | null;
  total_orders: number;
  total_sales_inr: number;
  total_net_inr: number;
}

export interface SellerDashboardData {
  stats: {
    publishedProducts: number;
    totalProducts: number;
    totalOrders: number;
    totalGrossSalesInr: number;
    totalPlatformFeesInr: number;
    totalEarningsInr: number;
    pendingEarningsInr: number;
    availablePayoutInr: number;
    totalWithdrawnInr: number;
    refundedInr: number;
  };
  recentTransactions: {
    id: number;
    order_id: number | null;
    order_number: string | null;
    type: 'sale_credit' | 'platform_fee' | 'refund_debit' | 'payout_debit';
    amount_inr: number;
    description: string;
    created_at: string;
  }[];
  chartSeries: {
    day: string;
    gross_inr: number;
    net_inr: number;
    orders: number;
  }[];
}

export interface BankAccountInfo {
  id?: number;
  bankName: string;
  accountHolderName: string;
  maskedAccountNumber: string;
  ifscCode: string;
  verified: boolean;
  updatedAt?: string;
}

export interface PayoutRecord {
  id: number;
  seller_id: number;
  amount_inr: number;
  status: 'pending' | 'processing' | 'completed' | 'rejected';
  reference_id: string;
  created_at: string;
  seller_name?: string;
  bank_name?: string;
  account_last4?: string;
}

export interface NotificationItem {
  id: number;
  title: string;
  message: string;
  type: string;
  is_read: number;
  created_at: string;
}

export interface CheckoutOrderPayload {
  id: number;
  orderNumber: string;
  amountPaise: number;
  totalInr: number;
  currency: string;
  razorpayOrderId: string;
  checkoutMode: 'razorpay' | 'sandbox';
  keyId: string | null;
  challengeToken: string | null;
  productTitle: string;
  buyerName: string;
  buyerEmail: string;
}

export type AppRoute =
  | 'home'
  | 'product'
  | 'orders'
  | 'sell'
  | 'my-products'
  | 'dashboard'
  | 'payment'
  | 'profile'
  | 'admin'
  | 'terms'
  | 'privacy'
  | 'contact'
  | 'faq';
