import { HttpException } from "@nestjs/common";
import { randomUUID } from "node:crypto";

export function memberError(status: number, code: string, message: string) {
  return new HttpException({ error: { code, message, requestId: randomUUID() } }, status);
}
export const unauthenticated = () => memberError(401, "UNAUTHENTICATED", "Sign in with a verified email to continue.");
export const forbidden = () => memberError(403, "FORBIDDEN", "This account cannot perform that action.");
