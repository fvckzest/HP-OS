import { apiFailure } from "./api-response";

export function listLimit(value: string | null): number | Response {
  if (value === null) return 50;
  if (/^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= 100) return Number(value);
  const message = "limit must be an integer from 1 to 100.";
  return apiFailure(422, "validation_failed", message, {
    details: [{ field: "limit", code: "out_of_range", message }],
  });
}
