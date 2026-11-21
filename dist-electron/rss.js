// Fetch feeds in the main process; renderer CORS and public proxies aren't needed.
export function fetchRssFeed(createRequest, feedUrl, timeoutMs = 8000) {
    let url;
    try {
        url = new URL(feedUrl);
    }
    catch {
        return Promise.reject(new Error('Invalid RSS feed address.'));
    }
    if (url.protocol !== 'https:' || url.username || url.password) {
        return Promise.reject(new Error('RSS feeds must use an HTTPS address without credentials.'));
    }
    return new Promise((resolve, reject) => {
        const request = createRequest(url.href);
        const chunks = [];
        let bytes = 0;
        let settled = false;
        const finish = (error, text) => {
            if (settled)
                return;
            settled = true;
            clearTimeout(timer);
            if (error)
                reject(error);
            else
                resolve(text);
        };
        const timer = setTimeout(() => {
            finish(new Error('The news feed request timed out. Please try again.'));
            request.abort();
        }, timeoutMs);
        request.setHeader('Accept', 'application/rss+xml, application/atom+xml, application/xml, text/xml');
        request.on('response', response => {
            if (response.statusCode < 200 || response.statusCode >= 300) {
                finish(new Error(`The news feed returned HTTP ${response.statusCode}. Please try again later.`));
                request.abort();
                return;
            }
            response.on('data', chunk => {
                if (settled)
                    return;
                const buffer = Buffer.from(chunk);
                bytes += buffer.length;
                if (bytes > 2 * 1024 * 1024) {
                    finish(new Error('The news feed response is too large.'));
                    request.abort();
                    return;
                }
                chunks.push(buffer);
            });
            response.on('end', () => finish(null, Buffer.concat(chunks).toString('utf8')));
            response.on('error', () => finish(new Error('The news feed response was interrupted.')));
            response.on('aborted', () => finish(new Error('The news feed response was interrupted.')));
        });
        request.on('error', () => finish(new Error('Could not connect to the news feed. Check your connection and try again.')));
        request.end();
    });
}
