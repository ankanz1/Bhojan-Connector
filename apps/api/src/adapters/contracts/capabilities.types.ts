export interface AdapterCapabilities {
  receiveOrders: boolean;
  acknowledgeOrders: boolean;
  updateOrderStatus: boolean;
  cancelOrders: boolean;
  syncMenu: boolean;
  syncInventory: boolean;
  receiveWebhooks: boolean;
  pollOrders: boolean;
  supportsIdempotency: boolean;
  supportedStatuses: string[];
}
