import { isObject as object, hasOnlyKeys } from "./http-request";
import { validText } from "./notification-contract";
import { apiFailure } from "./api-response";

function fieldError(field: string, code: string, message: string): Response {
  return apiFailure(422, "validation_failed", message, { details: [{ field, code, message }] });
}

export function parseBuyer(value: unknown, field = "buyer"): { name: string; email: string; normalizedEmail: string } | Response {
  if (!object(value) || !hasOnlyKeys(value, ["name", "email"])) return fieldError(field, "invalid_object", "Provide a name and email.");
  if (typeof value.name !== "string" || !validText(value.name.trim(), 200)) {
    return fieldError(field + ".name", "invalid_name", "Provide the Buyer's name on one line using 1 to 200 printable characters.");
  }
  if (typeof value.email !== "string" || !validText(value.email.trim(), 254)
    || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.email.trim())) {
    return fieldError(field + ".email", "invalid_email", "Provide a valid email address using at most 254 characters.");
  }
  const email = value.email.trim();
  return { name: value.name.trim(), email, normalizedEmail: email.toLowerCase() };
}
