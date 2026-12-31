import type { ErrorRequestHandler, RequestHandler } from "express";
import { ZodError } from "zod";

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export const notFound: RequestHandler = () => {
  throw new HttpError(404, "Route not found");
};

export const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  if (error instanceof ZodError) {
    res.status(400).json({ error: "Invalid input", issues: error.issues });
    return;
  }

  // Express errors (malformed JSON, body too large...) also carry a status.
  const status = error?.status ?? 500;
  if (status >= 500) {
    console.error(error);
    res.status(status).json({ error: "Internal server error" });
    return;
  }
  res.status(status).json({ error: error.message });
};
