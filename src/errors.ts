export enum ErrorCode {
  Unauthorized = 'unauthorized',
  InvalidRequest = 'invalid_request',
  NotFound = 'not_found',
  RequestTooLarge = 'request_too_large',
  RateLimited = 'rate_limited',
  ShuttingDown = 'shutting_down',
  SessionLimit = 'session_limit',
  Timeout = 'timeout',
  InternalError = 'internal_error',
}

export interface ErrorEnvelope {
  error: ErrorCode;
  message?: string;
}

const HTTP_STATUS: Record<ErrorCode, number> = {
  [ErrorCode.Unauthorized]: 401,
  [ErrorCode.InvalidRequest]: 400,
  [ErrorCode.NotFound]: 404,
  [ErrorCode.RequestTooLarge]: 413,
  [ErrorCode.RateLimited]: 429,
  [ErrorCode.ShuttingDown]: 503,
  [ErrorCode.SessionLimit]: 200,
  [ErrorCode.Timeout]: 200,
  [ErrorCode.InternalError]: 200,
};

export function httpStatusFor(code: ErrorCode): number {
  return HTTP_STATUS[code];
}

export function buildErrorBody(code: ErrorCode, message?: string): ErrorEnvelope {
  return message ? { error: code, message } : { error: code };
}