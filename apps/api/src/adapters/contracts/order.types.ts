export type CanonicalOrderStatus =
  | 'RECEIVED'
  | 'ACKNOWLEDGED'
  | 'PREPARING'
  | 'READY_FOR_PICKUP'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'REFUNDED'
  | 'FAILED';

export interface NormalizedOrderItem {
  externalItemId: string;
  name: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  modifiers?: Array<{
    externalModifierId: string;
    name: string;
    quantity: number;
    unitPrice: number;
    totalPrice: number;
  }>;
  notes?: string;
}

export interface NormalizedCustomer {
  name?: string;
  phone?: string;
  email?: string;
  address?: {
    street?: string;
    city?: string;
    state?: string;
    postalCode?: string;
    country?: string;
    coordinates?: {
      latitude: number;
      longitude: number;
    };
  };
}

export interface NormalizedPayment {
  status: 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED';
  method?: string;
  transactionId?: string;
  amount: number;
  paidAt?: string;
}

export interface NormalizedPricing {
  currency: string;
  subtotal: number;
  taxAmount: number;
  discountAmount: number;
  deliveryFee: number;
  totalAmount: number;
}

export interface NormalizedDelivery {
  type: 'DELIVERY' | 'PICKUP';
  provider?: string;
  trackingId?: string;
  instructions?: string;
  estimatedDeliveryAt?: string;
}

export interface NormalizedOrder {
  externalOrderId: string;
  platformStatus: string;
  status: CanonicalOrderStatus;
  customer: NormalizedCustomer;
  items: NormalizedOrderItem[];
  pricing: NormalizedPricing;
  payment?: NormalizedPayment;
  delivery?: NormalizedDelivery;
  placedAt: string;
  platformMetadata?: Record<string, unknown>;
}
