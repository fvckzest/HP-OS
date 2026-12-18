import { apiFailure, withRequestCorrelation } from "@/server/api-response";
import { apiFailureContract, classifyApiFailure, emitServerDiagnostic, operationForV1, requestId } from "@/server/api-diagnostics";
import { authenticateSiteRequest } from "@/server/site-auth";
import { requestContext } from "@/server/request-context";
import { handlers } from "@/server/v1-handlers";
import { matchRoute } from "@/server/v1-routes";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ path: string[] }>;
}

async function dispatch(request: Request, method: string, path: string[]) {
  const auth = await authenticateSiteRequest(request);
  if (auth.error) return auth.error;
  const route = matchRoute(method, path);
  const result = route && await handlers[route.group](request, auth.site, path);
  return result ?? apiFailure(404, "not_found", "The requested API operation is unavailable.");
}

function handle(method: string) {
  return async (request: Request, context: RouteContext): Promise<Response> => {
    const started = performance.now();
    const trace = { id: requestId(), databaseCalls: 0 };
    return requestContext.run(trace, async () => {
      let operation = "UNKNOWN /v1";
      let response: Response;
      try {
        const { path } = await context.params;
        operation = operationForV1(method, path);
        response = await dispatch(request, method, path);
        if (response.status >= 500) {
          emitServerDiagnostic({ requestId: trace.id, operation,
            failureCategory: response.status === 503 ? "temporary_dependency" : "unexpected_application" });
        }
      } catch (error) {
        const failureCategory = classifyApiFailure(error);
        const failure = apiFailureContract(failureCategory, 1);
        emitServerDiagnostic({ requestId: trace.id, operation, failureCategory, error });
        response = apiFailure(failure.status, failure.code, failure.message, { retryAfter: failure.retryAfter });
      }
      if (response.headers.get("X-Request-Id") !== trace.id) {
        response = await withRequestCorrelation(response, trace.id);
      }
      if (process.env.HPOS_REQUEST_METRICS === "1") {
        console.info(JSON.stringify({
          event: "hpos.request", request_id: trace.id, operation, status: response.status,
          duration_ms: Number((performance.now() - started).toFixed(2)), database_calls: trace.databaseCalls,
        }));
      }
      return response;
    });
  };
}

export const GET = handle("GET");
export const POST = handle("POST");
export const PATCH = handle("PATCH");
export const PUT = handle("PUT");
export const DELETE = handle("DELETE");
