export const QUEUE_NAMES = {
  ORDER_INGESTION: 'order-ingestion',
  ORDER_PROCESSING: 'order-processing',
  WEBHOOK_DELIVERY: 'webhook-delivery',
  INTEGRATION_SYNC: 'integration-sync',
} as const;

export const JOB_NAMES = {
  INGEST_ORDER: 'ingest-order',
  PROCESS_ORDER: 'process-order',
  DELIVER_WEBHOOK: 'deliver-webhook',
  SYNC_INTEGRATION: 'sync-integration',
} as const;
