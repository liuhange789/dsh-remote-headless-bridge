export declare enum ErrorCode {
    Unauthorized = "unauthorized",
    InvalidRequest = "invalid_request",
    NotFound = "not_found",
    RequestTooLarge = "request_too_large",
    RateLimited = "rate_limited",
    ShuttingDown = "shutting_down",
    SessionLimit = "session_limit",
    Timeout = "timeout",
    InternalError = "internal_error"
}
export interface ErrorEnvelope {
    error: ErrorCode;
    message?: string;
}
export declare function httpStatusFor(code: ErrorCode): number;
export declare function buildErrorBody(code: ErrorCode, message?: string): ErrorEnvelope;
