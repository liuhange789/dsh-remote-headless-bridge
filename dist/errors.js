export var ErrorCode;
(function (ErrorCode) {
    ErrorCode["Unauthorized"] = "unauthorized";
    ErrorCode["InvalidRequest"] = "invalid_request";
    ErrorCode["NotFound"] = "not_found";
    ErrorCode["RequestTooLarge"] = "request_too_large";
    ErrorCode["RateLimited"] = "rate_limited";
    ErrorCode["ShuttingDown"] = "shutting_down";
    ErrorCode["SessionLimit"] = "session_limit";
    ErrorCode["Timeout"] = "timeout";
    ErrorCode["InternalError"] = "internal_error";
})(ErrorCode || (ErrorCode = {}));
const HTTP_STATUS = {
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
export function httpStatusFor(code) {
    return HTTP_STATUS[code];
}
export function buildErrorBody(code, message) {
    return message ? { error: code, message } : { error: code };
}
