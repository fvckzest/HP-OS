// Response objects permit new fields. Request bodies reject misspelled fields.
export const text = { type: "string" };
export const flag = { type: "boolean" };
export const id = { ...text, format: "uuid" };
export const time = { ...text, format: "date-time" };
export const email = { ...text, format: "email", maxLength: 254 };
export const integer = { type: "integer" };
export const positive = { ...integer, minimum: 1 };
export const limit = { ...positive, maximum: 100, default: 50 };
export const choice = (...values) => ({ ...text, enum: values });
export const ref = name => ({ $ref: "#/components/schemas/" + name });
export const nullable = schema => ({ anyOf: [schema, { type: "null" }] });
export const array = items => ({ type: "array", items });
export const object = (properties, required = Object.keys(properties)) => ({
  type: "object", properties, ...(required.length && { required }),
});
export const input = (...args) => ({ ...object(...args), additionalProperties: false });
export const page = { limit, cursor: { ...text, description: "Opaque next_cursor from the previous page. Keep the same Site, filters and limit." } };
export const visibility = choice("public", "private");
export const kinds = choice("access_approved", "tickets_ready", "order_recovery", "event_changed", "event_canceled", "wallet_update");
export const statuses = {
  payment_status: choice("unpaid", "processing", "paid", "failed", "unknown", "conflicted"),
  issuance_status: choice("not_started", "pending", "issued", "failed", "blocked"),
  delivery_status: choice("not_sent", "pending", "sent", "delivered", "failed"),
  refund_status: choice("none", "partial", "full"),
};
export const currency = { ...text, pattern: "^[A-Z]{3}$" };
export const amount = { ...integer, minimum: 0, maximum: Number.MAX_SAFE_INTEGER, description: "Integer in the smallest currency unit." };
export const quantity = { ...positive, maximum: 8, description: "Private checkout requires exactly one Ticket." };
const money = ref("Money");
const names = { ...array({ ...text, minLength: 1, maxLength: 200 }), maxItems: 100 };
const actorRef = { ...text, pattern: "^[A-Za-z0-9][A-Za-z0-9._:-]{0,199}$" };
const timestamps = { created_at: time, updated_at: time };
const venue = { name: nullable(text), address: nullable(text) };
const fee = input({ code: text, label: text, amount, currency });
const offering = {
  price: nullable(input({ amount: positive, currency })), capacity: nullable(amount),
  sales_opens_at: nullable(time), sales_closes_at: nullable(time), tax_amount: nullable(amount), buyer_fees: nullable(array(fee)),
};
const event = {
  title: nullable({ ...text, maxLength: 200 }), description: nullable({ ...text, maxLength: 20000 }),
  event_type: nullable(choice("concert", "exhibition", "festival", "club")), logo_path: nullable(text),
  performers: names, artists: names, vendors: names, starts_at: nullable(time), ends_at: nullable(time),
  time_zone: nullable(text), check_in_opens_at: nullable(time), visibility: nullable(visibility),
};
export const eventFields = { ...event, venue: input(venue, []), ticket_offering: input(offering, []) };
const publicEvent = {
  event_id: id, ...event, venue: object(venue), purchase_mode: choice("public_checkout", "access_request"),
  is_archived: flag, is_canceled: flag, sales_status: choice("canceled", "closed", "not_configured", "scheduled", "paused", "sold_out", "open"),
  ticket_offering: object({ price: nullable(money), max_quantity_per_order: quantity }),
};
const order = { order_id: id, order_reference: text, buyer_name: nullable(text), delivery_email: nullable(text),
  checkout_status: text, payment_status: text, issuance_status: text };
const checkout = { ...order, quantity, created_at: time, checkout_expires_at: time, pricing: ref("Pricing") };
const admission = { admission_status: choice("unused", "admitted"), admitted_at: nullable(time), can_admit: flag, admission_blockers: array(text) };
const ticket = { ticket_id: id, ordinal: positive, issued_at: time, ...admission };
const qr = { ticket_id: id, event: ref("Event"), qr_payload: text, attendee_name: nullable(text) };
const feeTotals = object({ reporting_status: choice("pending", "complete"), charged: nullable(money), returned: nullable(money), net: nullable(money) });
const connection = { connection_id: id, provider: choice("stripe", "square"), environment: choice("test", "live"),
  account_reference: text, location_reference: nullable(text), account_eligibility_status: text, platform_fee_eligibility_status: text };
const attempt = { attempt_id: id, order_id: id, connection: object(connection), total: money, platform_fee: money,
  provider_checkout_reference: nullable(text), provider_payment_reference: nullable(text), provider_can_take_payment: nullable(flag),
  last_outcome: nullable(text), status: text, version: positive, ...timestamps };
const detail = object({
  field: text, code: text, message: text,
  available_quantity: { ...integer, description: "Remaining capacity at the time of the failed check. Request a new quote before checkout." },
}, ["field", "code", "message"]);
const auditRows = array({ type: "object", additionalProperties: true });

const jobEvent = { event_id: id, event_reference: text, title: text, starts_at: time, ends_at: time,
  time_zone: text, venue: object(venue) };
const orderRef = { order_id: id, order_reference: text };
const message = { recipient_email: email, order: object(orderRef) };
const payloads = {
  access_approved: object({ attendee: ref("Person"), approval_token: text }),
  tickets_ready: object({ recipient_email: email, buyer_name: text, event: object(jobEvent),
    order: object({ ...orderRef, order_token: text }) }),
  order_recovery: object({ recipient_email: email, orders: array(object({ ...orderRef, order_token: text, expires_at: time })) }),
  event_changed: object({ ...message, event: object({ ...jobEvent, changed_fields: array(text) }) }),
  event_canceled: object({ ...message, event: object(jobEvent), canceled_at: time }),
  wallet_update: object({ ticket_id: id, data_version: text }),
};
const versionChange = { actor: ref("Actor"), previous_version: positive, new_version: positive };
const issue = object({ issue_id: id, code: text, status: text, message: text, created_at: time, resolved_at: nullable(time),
  resolution: nullable(object({ ...versionChange, resolution_id: id, reason: text, verification_reference: text })) });

export const schemas = {
  Failure: object({ request_id: id, error: object({ code: text, message: text, details: array(detail) }) }),
  Actor: input({ type: choice("user", "system"), reference: actorRef }),
  Worker: input({ type: choice("system"), reference: actorRef }),
  Person: input({ name: { ...text, minLength: 1, maxLength: 200 }, email }),
  Money: object({ amount: integer, currency }),
  Event: object(publicEvent),
  AdminEvent: object({ ...publicEvent, version: positive, publication_status: choice("draft", "published"),
    ...timestamps, sales_paused: flag, check_in_uses_event_start: flag,
    ticket_offering: object({ ...offering, offering_id: id, reserved_quantity: integer, available_quantity: nullable(integer),
      max_quantity_per_order: quantity, provider_mappings: array(object({ connection_id: id, resource_type: text, resource_reference: text, verified_at: time })) }) }),
  Pricing: object({ unit_price: money, subtotal: money, buyer_fees: array(fee), tax_total: money, total: money,
    platform_fee: money, platform_fee_basis_points: integer }),
  Quote: { allOf: [ref("Pricing"), object({ quote_id: id, event_id: id, quantity, expires_at: time })] },
  Reservation: object({ reservation_id: id, quantity, status: text, expires_at: time, awaiting_provider_verification: flag }),
  // Orders saved before this field was added can still replay without it.
  NewOrder: object({ ...checkout, event_id: id, order_token: text, reservation: ref("Reservation"), tickets: array(ref("Ticket")) },
    [...Object.keys(checkout), "order_token", "reservation", "tickets"]),
  BuyerOrder: object({ ...checkout, updated_at: time, event: ref("Event"), tickets: array(ref("Ticket")), delivery_status: text, refund_status: text, refunds: auditRows }),
  Ticket: object({ ...qr, ...ticket, ticket_number: text, ticket_token: text }),
  AdminTicket: object({ ...ticket, event_id: id, order_id: id, order_reference: text, version: positive, ...timestamps,
    buyer_id: nullable(id), buyer_name: nullable(text), delivery_email: nullable(text), approved_attendee: nullable(ref("Person")) }),
  WalletData: object({ ...qr, used: flag, voided: flag, data_version: text }),
  OrderSummary: object({ ...order, delivery_status: text, refund_status: text, tickets: array(ref("AdminTicket")) }),
  Order: object({ ...checkout, ...timestamps, version: positive, buyer_id: nullable(id), quote_id: id, event: ref("Event"),
    access_request_id: nullable(id), approved_attendee: nullable(ref("Person")), reservation: ref("Reservation"),
    delivery_status: text, refund_status: text, tickets: array(ref("AdminTicket")),
    checkout_identity: nullable(ref("Person")), issues: array(issue),
    payment_attempts: array(object({ attempt_id: id, connection_id: id, status: text, version: positive,
      provider: connection.provider, environment: connection.environment, provider_checkout_reference: nullable(text),
      provider_can_take_payment: nullable(flag), last_outcome: nullable(text) })),
    notification_jobs: array(object({ job_id: id, kind: kinds, status: text, requires_verification: flag, is_superseded: flag })),
    refunds: auditRows, refund_reports: auditRows, fee_records: auditRows,
    recovery_actions: array(object({ ...versionChange, action_id: id, action: text, created_at: time, reason: nullable(text), verification_reference: nullable(text) })) }),
  PaymentStatus: object({ order_id: id, order_reference: text, payment_status: text, issuance_status: text,
    delivery_status: text, refund_status: text, version: positive, ticket_count: integer, updated_at: time }),
  AccessRequest: object({ request_id: id, event_id: id, name: text, email, status: text, version: positive, ...timestamps,
    decision_at: nullable(time), paid_order_id: nullable(id) }),
  Approval: object({ request_id: id, event: ref("Event"), approved_attendee: ref("Person"), max_quantity_per_order: quantity,
    purchase_completed: flag, checkout_in_progress: flag }),
  Totals: object({ event_id: id, as_of: time, tickets: object({ issued: integer, valid: integer, admitted: integer }),
    sales: array(object({ currency, gross_paid_sales: money, refunded_amount: money, net_sales: money, processing_fees: feeTotals, platform_fees: feeTotals })) }),
  Connection: object({ ...connection, eligibility_validated_at: nullable(time), eligibility_evidence_reference: nullable(text) }),
  Attempt: object(attempt),
  AttemptStatus: object({ ...attempt, checkout_status: text, checkout_expires_at: time, payment_status: text, reservation_status: nullable(text), requires_verification: flag }),
  PaymentResult: object({ report_id: id, applied: flag, attempt: ref("Attempt"), order_id: id }),
  AttemptListItem: { allOf: [ref("AttemptStatus"), object({ event_id: id, requires_report_work: flag })] },
  Investigation: { allOf: [ref("AttemptStatus"), object({ issuance_status: text, issues: array(issue),
    reports: array(object({ report_id: id, attempt_id: id, connection_id: id, outcome: text, applied: flag,
      observed_at: time, provider_payment_reference: nullable(text), conflict_code: nullable(text) })) })] },
  Notification: { allOf: [ref("JobState"), { oneOf: Object.entries(payloads).map(([kind, payload]) =>
    object({ kind: choice(kind), payload })) }] },
  JobState: object({ job_id: id, status: text, event_id: nullable(id), order_id: nullable(id),
    access_request_id: nullable(id), ticket_id: nullable(id), is_superseded: flag, attempt_count: integer, available_at: time,
    ...timestamps, requires_verification: flag, provider_message_reference: nullable(text), failure_class: nullable(text),
    claim_id: nullable(id), lease_expires_at: nullable(time),
    lease_fence: integer, dispatch_attempts: auditRows, delivery_status: nullable(text), delivery_reports: auditRows }),
  Claim: object({ claim_id: nullable(id), lease_expires_at: nullable(time), jobs: array(ref("Notification")) }),
};
