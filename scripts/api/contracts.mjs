import { id, text, email, time, flag, amount, currency, quantity, positive, limit, choice, ref, nullable, array,
  object, input, page, visibility, kinds, statuses, eventFields, schemas } from "./schemas.mjs";

const actor = ref("Actor");
const worker = ref("Worker");
const guard = { actor, expected_version: positive };
const resolution = { ...guard, reason: text, verification_reference: text };
const access = ref("AccessRequest");
const adminEvent = ref("AdminEvent");
const job = ref("Notification");
const attempt = ref("Attempt");
const checkout = { actor, connection_id: id, provider_checkout_reference: text };
const closure = { provider_checkout_closed: { const: true }, payment_outcome: choice("not_started", "failed", "canceled") };
const observation = { source_reference: text, observed_at: time };
const fee = { actor, attempt_id: id, connection_id: id, scope_type: choice("payment", "refund"),
  scope_reference: text, category: choice("processing", "platform"), observed_at: time };
const payment = { ...observation, connection_id: id, provider_checkout_reference: text, payment_started_at: nullable(time),
  provider_can_take_payment: nullable(flag) };
const unpaid = { ...payment, outcome: choice("processing", "failed", "canceled", "unknown"), provider_payment_reference: nullable(text) };
schemas.PaymentReport = { oneOf: [
  input({ ...payment, outcome: choice("paid"), provider_payment_reference: text, amount: positive, currency, provider_buyer: ref("Person") },
    [...Object.keys(payment), "outcome", "provider_payment_reference", "amount", "currency"]),
  input(unpaid), input({ ...unpaid, amount, currency }),
] };
const get = (summary, result) => ({ summary, result });
const list = (summary, result, filters) => ({ summary, result: array(result), query: { ...page, ...filters }, paginated: true });
const write = (summary, body, result, codes = [200], example) => ({ summary, body, result, codes, example });
const exampleActor = { type: "user", reference: "staff-01" };
const sampleId = "baf8149a-760d-42ab-8847-69eae48be767";

export const actions = {
  changeEventState: choice("publish", "stop_sales", "resume_sales", "cancel", "archive", "delete"),
  decideAccessRequest: choice("approve", "reject", "undo_decision"),
  recoverOrder: choice("retry_ticket_issuance", "resend_ticket_email", "correct_delivery_email"),
};

export const contracts = {
  listEvents: list("List published Events", ref("Event"), { period: { ...choice("current", "past"), default: "current" } }),
  getEvent: get("Read a published Event", ref("Event")),
  createQuote: write("Quote a price for ten minutes without reserving capacity",
    input({ quantity, access_request_token: text }, ["quantity"]), ref("Quote"), [201], { quantity: 2 }),
  createOrder: write("Reserve the quoted quantity and create an unpaid Order",
    input({ quote_id: id, buyer: ref("Person"), access_request_token: text }, ["quote_id"]), ref("NewOrder"), [201],
    { quote_id: sampleId, buyer: { name: "Alex Lee", email: "alex@example.test" } }),
  getBuyerOrder: get("Read an Order with its buyer token", ref("BuyerOrder")),
  recoverOrders: write("Request recovery without revealing whether an Order exists", input({ email }), object({ accepted: flag }), [202]),
  getBuyerTicket: get("Read a Ticket with its buyer token", ref("Ticket")),
  getBuyerWalletData: get("Read unsigned pass data with a Ticket token", ref("WalletData")),
  requestAccess: write("Request access to a private Event", ref("Person"), object({ received: flag }), [201]),
  getApproval: get("Check a private approval before checkout", ref("Approval")),
  listAdminEvents: list("List Site Events including drafts", adminEvent, {
    publication_status: choice("draft", "published"), visibility, is_archived: flag, is_canceled: flag }),
  createEvent: write("Create a draft Event", input({ actor, ...eventFields }, ["actor"]), adminEvent, [201],
    { actor: exampleActor, title: "Evening Session", visibility: "public" }),
  getAdminEvent: get("Read Event settings and the current version", adminEvent),
  updateEvent: write("Change selected Event fields", input({ ...guard, ...eventFields }, Object.keys(guard)), adminEvent),
  changeEventState: write("Apply an Event action to the version you read", input(guard),
    { oneOf: [adminEvent, object({ event_id: id, deleted: flag, actor })] }),
  setProviderMapping: write("Associate a verified provider resource with an offering",
    input({ ...guard, resource_type: choice("square_item_variation", "stripe_price"), resource_reference: text, verified_at: time }), adminEvent),
  deleteProviderMapping: write("Remove an offering mapping", input(guard), adminEvent),
  listAccessRequests: list("List private access requests", access, { status: choice("pending", "approved", "rejected"), email }),
  getAccessRequest: get("Read an access request", access),
  updateAccessRequest: write("Correct attendee details", input({ ...guard, name: text, email }, Object.keys(guard)), access),
  decideAccessRequest: write("Approve, reject or undo a decision", input(guard), access),
  listOrders: list("List Orders for one Event", ref("OrderSummary"), { ...statuses, email, order_reference: text }),
  listTickets: list("List Tickets and admission eligibility", ref("AdminTicket"), { admission_status: choice("unused", "admitted"), can_admit: flag, email }),
  getEventTotals: get("Read sales by currency and Ticket counts", ref("Totals")),
  getWalletData: get("Read unsigned pass data by Ticket ID", ref("WalletData")),
  admitTicket: write("Admit a Ticket once by QR token or Ticket ID", { oneOf: [input({ actor, qr_token: text }), input({ actor, ticket_id: id })] },
    object({ admission_id: id, ticket_id: id, event_id: id, admitted_at: time }), [201], { actor: exampleActor, ticket_id: sampleId }),
  lookupTickets: { ...write("Find Tickets by Order reference or email without admitting them", {
    oneOf: [input({ email: { ...text, pattern: "^\\s*[^\\s@]+@[^\\s@]+\\.[^\\s@]+\\s*$" }, ...page }, ["email"]), input({ order_reference: text, ...page }, ["order_reference"])],
  }, array(object({ order_id: id, order_reference: text, buyer_name: nullable(text), delivery_email: nullable(text),
    checkout_status: text, payment_status: text, issuance_status: text, delivery_status: text,
    tickets: array(object({ ticket_id: id })) }))), paginated: true },
  getOrder: get("Read an Order for staff", ref("Order")),
  getPaymentStatus: get("Check payment and issuance after a redirect", ref("PaymentStatus")),
  recoverOrder: write("Retry issuance, resend email or correct a verified address",
    { oneOf: [input(guard), input({ ...resolution, email })] }, ref("Order"), [202]),
  getPaymentConfiguration: get("Read the active payment assignment", object({ active_connection: nullable(ref("Connection")) })),
  getPaymentConnection: get("Read a current or historical payment connection", ref("Connection")),
  createPaymentAttempt: write("Start a payment attempt for an Order", input({ actor }), attempt, [201]),
  listPaymentAttempts: list("Find attempts that need provider verification or reports", ref("AttemptListItem"),
    { requires_verification: flag, requires_report_work: flag, event_id: id }),
  getPaymentAttempt: get("Inspect a payment attempt and its reported history", ref("Investigation")),
  registerCheckout: write("Record a checkout reference before redirecting the buyer", input({ ...checkout, provider_can_take_payment: { const: true } }), attempt),
  reportSetupFailure: write("Report that checkout setup failed and payment is closed",
    input({ actor, reason: choice("provider_unavailable", "quote_mismatch"), ...closure }), attempt),
  reportClosure: write("Record verified provider closure", input({ ...checkout, ...observation, ...closure }), attempt),
  reportPayment: write("Report a verified provider observation", ref("PaymentReport"), ref("PaymentResult"), [200, 201]),
  resolvePayment: write("Resolve a payment conflict with new evidence", input({ ...resolution, report: ref("PaymentReport") }), ref("PaymentResult")),
  reportRefund: write("Record a provider refund observation", input({ ...observation, attempt_id: id, connection_id: id,
    provider_payment_reference: text, provider_refund_reference: text, outcome: choice("processing", "completed", "failed", "unknown"), amount: positive, currency }),
    object({ report_id: id, applied: flag, order_id: id }), [200, 201]),
  reportFee: write("Report a fee component or revision", input({ ...fee, ...observation, source_revision: positive,
    direction: choice("charge", "return"), amount, currency }), object({ fee_record_id: id, applied: flag, order_id: id }), [200, 201]),
  confirmFees: write("Confirm complete fee totals by currency", input({ ...fee, totals: {
    ...array(input({ currency, charged: amount, returned: amount })), minItems: 1, maxItems: 100 } }),
    object({ order_id: id, scope_type: fee.scope_type, scope_reference: text, category: fee.category, reporting_status: text })),
  listJobs: list("Inspect notification jobs", job, { status: choice("pending", "failed", "completed"), kind: kinds,
    event_id: id, order_id: id, requires_verification: flag }),
  getJob: get("Inspect one job and recent delivery history", job),
  claimJobs: write("Lease pending jobs for five minutes", input({ actor: worker, limit, kinds: { ...array(kinds), uniqueItems: true, minItems: 1 } }, ["actor"]),
    ref("Claim"), [200], { actor: { type: "system", reference: "worker-01" }, limit: 10, kinds: ["tickets_ready"] }),
  renewClaim: write("Extend an active lease", input({ actor: worker }), object({ claim_id: id, lease_expires_at: time })),
  reportDispatch: write("Report a send attempt under its current lease", input({ actor: worker, claim_id: id, lease_fence: positive,
    outcome: choice("completed", "failed", "unknown"), provider_message_reference: nullable(text), observed_at: time,
    error_code: nullable(text), failure_class: nullable(choice("transient", "permanent")) },
  ["actor", "claim_id", "lease_fence", "outcome", "provider_message_reference", "observed_at", "error_code"]), job),
  reportDelivery: write("Record a delivery event from the provider", input({ actor: worker, observed_at: time,
    provider_message_reference: text, provider_event_reference: text, outcome: choice("delivered", "failed") }), job),
};
