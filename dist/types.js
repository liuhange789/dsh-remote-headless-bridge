export function createLog(ctx) {
    return (level, message, fields) => {
        const logger = ctx.logger;
        if (logger) {
            const write = level === 'warn' || level === 'error' ? logger.warn : level === 'debug' ? logger.debug : logger.info;
            if (typeof write === 'function') {
                write.call(logger, fields ? `${message} ${JSON.stringify(fields)}` : message);
                return;
            }
        }
        if (typeof ctx.log === 'function') {
            ctx.log(level === 'debug' ? 'info' : level, message, fields);
            return;
        }
        const write = level === 'warn' || level === 'error' ? console.warn : console.log;
        write(fields ? `[headless-bridge] ${message} ${JSON.stringify(fields)}` : `[headless-bridge] ${message}`);
    };
}
