// Stable operation IDs are also the public names used by the TypeScript client.
// Each entry specifies the HTTP method, route template and handler group.
export const operations = {
  listEvents: ["GET", "/public/events", "events"],
  getEvent: ["GET", "/public/events/{event_id}", "events"],
  createQuote: ["POST", "/public/events/{event_id}/quotes", "checkout"],
  createOrder: ["POST", "/public/orders", "checkout"],
  getBuyerOrder: ["GET", "/public/orders/{order_token}", "buyerOrder"],
  recoverOrders: ["POST", "/public/order-recovery", "recovery"],
  getBuyerTicket: ["GET", "/public/tickets/{ticket_token}", "buyerTicket"],
  getBuyerWalletData: ["GET", "/public/tickets/{ticket_token}/apple-wallet-data", "wallet"],
  requestAccess: ["POST", "/public/events/{event_id}/access-requests", "requestAccess"],
  getApproval: ["GET", "/public/access-requests/{access_request_token}", "access"],
  listAdminEvents: ["GET", "/admin/events", "events"],
  createEvent: ["POST", "/admin/events", "createEvent"],
  getAdminEvent: ["GET", "/admin/events/{event_id}", "events"],
  updateEvent: ["PATCH", "/admin/events/{event_id}", "patchEvent"],
  changeEventState: ["POST", "/admin/events/{event_id}/actions/{action}", "eventAction"],
  setProviderMapping: ["PUT", "/admin/events/{event_id}/provider-mappings/{connection_id}", "setMapping"],
  deleteProviderMapping: ["DELETE", "/admin/events/{event_id}/provider-mappings/{connection_id}", "deleteMapping"],
  listAccessRequests: ["GET", "/admin/events/{event_id}/access-requests", "access"],
  getAccessRequest: ["GET", "/admin/access-requests/{request_id}", "access"],
  updateAccessRequest: ["PATCH", "/admin/access-requests/{request_id}", "editAccess"],
  decideAccessRequest: ["POST", "/admin/access-requests/{request_id}/actions/{action}", "requestAccess"],
  listOrders: ["GET", "/admin/events/{event_id}/orders", "reporting"],
  listTickets: ["GET", "/admin/events/{event_id}/tickets", "reporting"],
  getEventTotals: ["GET", "/admin/events/{event_id}/totals", "reporting"],
  getWalletData: ["GET", "/admin/tickets/{ticket_id}/apple-wallet-data", "wallet"],
  admitTicket: ["POST", "/admin/events/{event_id}/admissions", "admissions"],
  lookupTickets: ["POST", "/admin/events/{event_id}/ticket-lookup", "admissions"],
  getOrder: ["GET", "/admin/orders/{order_id}", "order"],
  getPaymentStatus: ["GET", "/admin/orders/{order_id}/payment-status", "paymentStatus"],
  recoverOrder: ["POST", "/admin/orders/{order_id}/actions/{action}", "orderAction"],
  getPaymentConfiguration: ["GET", "/admin/payment-configuration", "configuration"],
  getPaymentConnection: ["GET", "/admin/payment-connections/{connection_id}", "connection"],
  createPaymentAttempt: ["POST", "/admin/orders/{order_id}/payment-attempts", "newAttempt"],
  listPaymentAttempts: ["GET", "/admin/payment-attempts", "attempts"],
  getPaymentAttempt: ["GET", "/admin/payment-attempts/{attempt_id}", "investigation"],
  registerCheckout: ["POST", "/admin/payment-attempts/{attempt_id}/checkout-reference", "newAttempt"],
  reportSetupFailure: ["POST", "/admin/payment-attempts/{attempt_id}/setup-failure", "newAttempt"],
  reportClosure: ["POST", "/admin/payment-attempts/{attempt_id}/closure-reports", "newAttempt"],
  reportPayment: ["POST", "/admin/payment-attempts/{attempt_id}/payment-reports", "payment"],
  resolvePayment: ["POST", "/admin/payment-attempts/{attempt_id}/actions/resolve", "resolve"],
  reportRefund: ["POST", "/admin/orders/{order_id}/refund-reports", "refund"],
  reportFee: ["POST", "/admin/orders/{order_id}/fee-reports", "fees"],
  confirmFees: ["POST", "/admin/orders/{order_id}/fee-confirmations", "fees"],
  listJobs: ["GET", "/admin/notification-jobs", "jobs"],
  getJob: ["GET", "/admin/notification-jobs/{job_id}", "jobs"],
  claimJobs: ["POST", "/admin/notification-jobs/claims", "claim"],
  renewClaim: ["POST", "/admin/notification-jobs/claims/{claim_id}/renew", "claim"],
  reportDispatch: ["POST", "/admin/notification-jobs/{job_id}/outcome-reports", "claim"],
  reportDelivery: ["POST", "/admin/notification-jobs/{job_id}/delivery-reports", "claim"],
} as const;

export type OperationId = keyof typeof operations;
export type HandlerGroup = typeof operations[OperationId][2];

const routes = (Object.keys(operations) as OperationId[]).map(id => {
  const [method, template, group] = operations[id];
  return { id, method, template, group, segments: template.slice(1).split("/") };
});

export function matchRoute(method: string, path: string[]) {
  return routes.find(route => route.method === method && route.segments.length === path.length &&
    route.segments.every((part, i) => part.startsWith("{") || part === path[i]));
}
