import { isPaymentConnectionId, readSitePaymentConfiguration, readSitePaymentConnection } from "./site-payment-configuration";
import { handleNotificationGet, handleNotificationPost } from "./notification-worker";
import { handleCheckoutPost } from "./checkout";
import { handlePaymentAttemptGet, handlePaymentAttemptPost } from "./payment-attempts";
import { handleAdminOrderGet, handleAdminOrderPaymentStatusGet } from "./admin-order";
import { handleAdminOrderActionPost } from "./ticket-recovery";
import { handleBuyerOrderGet, handleBuyerTicketGet } from "./buyer-access";
import { handlePaymentInvestigationGet, handlePaymentReportPost, handlePaymentResolutionPost } from "./payment-reports";
import { handleRefundReportPost } from "./refunds";
import { handleEventActionPost, handleEventGet, handleEventPatch, handleEventPost } from "./events";
import { handleAdmissionPost } from "./admissions";
import { handleBuyerOrderRecoveryPost } from "./buyer-order-recovery";
import { handleProviderMappingDelete, handleProviderMappingPut } from "./provider-mappings";
import { handleFeeReportPost } from "./fee-reports";
import { handleAdminReportingGet } from "./admin-reporting";
import { handleAccessRequestGet, handleAccessRequestPost, handleAccessRequestPatch } from "./access-requests";
import { handleWalletDataGet } from "./wallet-data";

import type { AuthenticatedSite } from "./site-auth";
import type { HandlerGroup } from "./v1-routes";
import { apiFailure, apiSuccess } from "./api-response";

type Handler = (request: Request, site: AuthenticatedSite, path: string[]) => Promise<Response | null>;

export const handlers: Record<HandlerGroup, Handler> = {
  events: handleEventGet,
  createEvent: handleEventPost,
  patchEvent: handleEventPatch,
  eventAction: handleEventActionPost,
  checkout: handleCheckoutPost,
  access: handleAccessRequestGet,
  editAccess: handleAccessRequestPatch,
  requestAccess: handleAccessRequestPost,
  admissions: handleAdmissionPost,
  buyerOrder: (_, site, path) => handleBuyerOrderGet(site, path),
  buyerTicket: (_, site, path) => handleBuyerTicketGet(site, path),
  wallet: (_, site, path) => handleWalletDataGet(site, path),
  recovery: handleBuyerOrderRecoveryPost,
  order: (_, site, path) => handleAdminOrderGet(site, path),
  paymentStatus: (_, site, path) => handleAdminOrderPaymentStatusGet(site, path),
  orderAction: handleAdminOrderActionPost,
  reporting: handleAdminReportingGet,
  setMapping: handleProviderMappingPut,
  deleteMapping: handleProviderMappingDelete,
  attempts: handlePaymentAttemptGet,
  investigation: handlePaymentInvestigationGet,
  newAttempt: handlePaymentAttemptPost,
  payment: handlePaymentReportPost,
  resolve: handlePaymentResolutionPost,
  refund: handleRefundReportPost,
  fees: handleFeeReportPost,
  jobs: handleNotificationGet,
  claim: handleNotificationPost,
  configuration: async (_, site) => apiSuccess({ active_connection: await readSitePaymentConfiguration(site.siteId) }),
  connection: async (_, site, path) => {
    const connection = isPaymentConnectionId(path[2]) && await readSitePaymentConnection(site.siteId, path[2]);
    return connection ? apiSuccess(connection) : apiFailure(404, "not_found", "The payment connection is not available to this Site.");
  },
};
