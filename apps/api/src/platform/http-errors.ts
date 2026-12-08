import { Catch, HttpException, type ArgumentsHost, type HttpServer } from "@nestjs/common";
import { BaseExceptionFilter } from "@nestjs/core";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { Logger } from "pino";
import { apiError } from "@people-of-pune/contracts";
import { Prisma } from "../generated/prisma/client.js";
import { memberError } from "./errors.js";

function publicException(error: unknown): HttpException {
  if (error instanceof HttpException && apiError.safeParse(error.getResponse()).success) return error;
  const status = error instanceof HttpException ? error.getStatus()
    : (error && typeof error === "object" && "status" in error ? error.status : undefined);
  if (status === 413) return memberError(413, "TOO_LARGE", "Request body exceeds 16 KiB.");
  if (status === 400) return memberError(400, "INVALID_INPUT", "Request body must be valid JSON.");
  if (status === 404) return memberError(404, "NOT_AVAILABLE", "This resource is unavailable.");
  if (error instanceof Prisma.PrismaClientInitializationError ||
      (error instanceof Prisma.PrismaClientKnownRequestError && ["P1001", "P1002", "P1017", "P2024", "P2028"].includes(error.code))) {
    return memberError(503, "UNAVAILABLE", "Member data is temporarily unavailable.");
  }
  return memberError(500, "INTERNAL_ERROR", "The request could not be completed.");
}

@Catch()
export class MemberErrorFilter extends BaseExceptionFilter {
  constructor(adapter: HttpServer, private readonly log: Logger) { super(adapter); }

  catch(error: unknown, host: ArgumentsHost) {
    const context = host.switchToHttp();
    if (!context.getRequest<IncomingMessage>().url?.startsWith("/api/v1/")) {
      return super.catch(error, host);
    }
    const res = context.getResponse<ServerResponse>();
    const exception = publicException(error);
    const body = apiError.parse(exception.getResponse());
    res.statusCode = exception.getStatus();
    if (res.statusCode >= 500) {
      this.log.error({ ...body.error, status: res.statusCode }, "Member request failed");
    }
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify(body));
  }
}
