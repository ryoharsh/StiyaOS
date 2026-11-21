import { XMLParser } from "fast-xml-parser";
import { useCallback, useEffect, useState } from "react";

export type RSSItem = {
    id: string;
    title: string;
    description: string;
    link?: string;
    pubDate?: string;
    author?: string;
    authorImg?: string;
    image?: string;
};

export type FetchRssOptions = {
    url?: string; // defaults to the NDTV trending-news feed
    retries?: number;
    timeoutMs?: number;
    useProxyIfFailed?: boolean; // applies only to an explicitly configured proxyUrlBuilder
    cacheTtlMs?: number;
    cacheKey?: string;
    proxyUrlBuilder?: (url: string) => string;
};

declare global {
    interface Window {
        rssApi?: {
            fetchRss: (feedUrl: string) => Promise<string>;
        };
    }
}

const DEFAULT_RSS_URL = "https://feeds.feedburner.com/ndtvnews-trending-news";
const DEFAULT_CACHE_TTL = 1000 * 60 * 2; // 2 minutes

function sleep(ms: number) {
    return new Promise((r) => setTimeout(r, ms));
}

/** Read the body before clearing the timeout, so stalled downloads also abort. */
async function fetchTextWithTimeout(url: string, timeoutMs: number) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
        const response = await fetch(url, {
            headers: { Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml' },
            signal: controller.signal,
        });
        if (!response.ok) throw new Error(`The news feed returned HTTP ${response.status}. Please try again later.`);
        return await response.text();
    } finally { window.clearTimeout(timer); }
}

async function fetchRssText(rawUrl: string, opts: FetchRssOptions = {}): Promise<string> {
    const timeoutMs = opts.timeoutMs ?? 8000;
    // Match the bridge exposed by preload. Never fall back to a third-party
    // proxy after a desktop failure; preserve the actual feed error instead.
    if (window.rssApi?.fetchRss) return window.rssApi.fetchRss(rawUrl);

    const url = new URL(rawUrl);
    const local = url.origin === 'https://feeds.feedburner.com'
        && url.pathname === '/ndtvnews-trending-news' && !url.search
        && /^https?:$/.test(window.location.protocol);
    const target = local ? '/api/rss/ndtvnews-trending-news' : rawUrl;
    const retries = opts.retries ?? 2;
    let lastError: unknown;
    for (let attempt = 0; attempt <= retries; attempt++) {
        try { return await fetchTextWithTimeout(target, timeoutMs); }
        catch (error) {
            lastError = error;
            if (attempt < retries) await sleep(400 * (attempt + 1));
        }
    }
    // An explicitly configured proxy can be used by deployments with their own
    // endpoint. Normal requests never depend on a public CORS proxy.
    if (opts.proxyUrlBuilder && opts.useProxyIfFailed !== false) {
        return fetchTextWithTimeout(opts.proxyUrlBuilder(rawUrl), timeoutMs);
    }
    throw lastError ?? new Error('News is unavailable. Please try again later.');
}

/**
 * Builds a short, stable, ASCII-safe id fragment from arbitrary text.
 * btoa() throws on non-Latin1 characters (e.g. Hindi/Devanagari titles),
 * even after encodeURIComponent in some edge cases — TextEncoder + manual
 * base36 hashing avoids that entirely and never throws.
 */
function stableIdFragment(input: string): string {
    let hash = 0;
    for (let i = 0; i < input.length; i++) {
        hash = (hash << 5) - hash + input.charCodeAt(i);
        hash |= 0; // force 32-bit int, prevents unbounded growth
    }
    return Math.abs(hash).toString(36).slice(0, 12);
}

/**
 * Parse RSS/Atom XML string into array of RSSItem
 */
function parseRssXml(xml: string): RSSItem[] {
    const parser = new XMLParser({
        ignoreAttributes: false,
        attributeNamePrefix: "",
        removeNSPrefix: true,
        allowBooleanAttributes: true,
        textNodeName: "#text",
    });

    const json = parser.parse(xml);
    const channel = json?.rss?.channel ?? json?.feed ?? null;
    if (!channel) throw new Error('The news provider did not return a valid RSS or Atom feed.');

    let itemsRaw = [];
    if (Array.isArray(channel?.item)) itemsRaw = channel.item;
    else if (channel?.item) itemsRaw = [channel.item];
    else if (Array.isArray(json?.feed?.entry)) itemsRaw = json.feed.entry;
    else if (json?.feed?.entry) itemsRaw = [json.feed.entry];

    const items: RSSItem[] = (itemsRaw || []).map((it: any, idx: number) => {
        const title = it.title?.["#text"] ?? it.title ?? "";
        const description = it.description ?? it.summary ?? "";
        const link = it.link?.href ?? it.link ?? (Array.isArray(it.link) ? it.link[0] : undefined);
        const pubDate = it.pubDate ?? it.published ?? it.updated ?? "";
        let author: unknown = channel?.title ?? it.author ?? it.creator ?? "";
        const authorImg: string | undefined = channel?.image?.url;

        if (Array.isArray(author)) author = author.join(", ");

        let image: string | undefined;
        if (it["media:thumbnail"]?.url) image = it["media:thumbnail"].url;
        else if (it["thumbnail"]?.url) image = it["thumbnail"].url;
        else if (it["media:content"]?.url) image = it["media:content"].url;
        else if (it["content"]?.url) image = it["content"].url;
        else if (it.enclosure?.url && (it.enclosure.type ?? "").startsWith("image"))
            image = it.enclosure.url;
        else {
            const m = /<img[^>]+src=["']([^"']+)["']/i.exec(String(description));
            if (m) image = m[1];
        }

        // Stable id from link/title — content-based hash avoids both
        // timestamp churn AND btoa() crashes on non-Latin1 titles.
        const stableSource = link || title || `${idx}`;
        const cleanId = stableIdFragment(stableSource);

        return {
            id: `rss-item-${cleanId}-${idx}`,
            title: String(title).trim(),
            description: String(description).replace(/(<([^>]+)>)/gi, "").trim().slice(0, 320),
            link,
            pubDate,
            author: String(author).trim(),
            authorImg,
            image,
        } as RSSItem;
    });

    return items;
}

/**
 * Browser-friendly fetchRss: fetch + parse + cache (localStorage).
 */
export async function fetchRss(options?: FetchRssOptions): Promise<{ source: string; items: RSSItem[] }> {
    const url = options?.url ?? DEFAULT_RSS_URL;
    const cacheKey = options?.cacheKey ?? `rss_cache:${url}`;
    const cacheTtl = options?.cacheTtlMs ?? DEFAULT_CACHE_TTL;

    try {
        const cachedRaw = localStorage.getItem(cacheKey);
        if (cachedRaw) {
            const parsed = JSON.parse(cachedRaw) as { ts: number; data: { source: string; items: RSSItem[] } };
            if (parsed?.ts && Date.now() - parsed.ts < cacheTtl && parsed.data) {
                return parsed.data;
            }
        }
    } catch {
        // ignore localStorage errors (private mode)
    }

    const xml = await fetchRssText(url, options);
    const items = parseRssXml(xml);
    const payload = { source: url, items };

    try {
        localStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), data: payload }));
    } catch {
        // ignore if storage fails
    }

    return payload;
}

/**
 * Optimized React hook with stable dependency cycles and polling refresh tokens.
 */
export function useRssFeed(opts?: { url?: string; refreshMs?: number; initial?: { source: string; items: RSSItem[] } }) {
    const targetUrl = opts?.url ?? DEFAULT_RSS_URL;
    const refreshMs = opts?.refreshMs ?? 0;

    const [data, setData] = useState<{ source: string; items: RSSItem[] } | null>(opts?.initial ?? null);
    const [loading, setLoading] = useState<boolean>(!opts?.initial);
    const [error, setError] = useState<string | null>(null);

    const reload = useCallback(async (options?: FetchRssOptions) => {
        setLoading(true);
        setError(null);
        try {
            const res = await fetchRss({ url: targetUrl, ...options });
            setData(res);
            setLoading(false);
            return res;
        } catch (err: any) {
            setError(String(err?.message ?? err));
            setLoading(false);
            throw err;
        }
    }, [targetUrl]);

    useEffect(() => {
        let mounted = true;

        const loadFeed = async () => {
            try {
                const res = await fetchRss({ url: targetUrl });
                if (mounted) {
                    setData(res);
                    setError(null);
                }
            } catch (err: any) {
                if (mounted) setError(String(err?.message ?? err));
            } finally {
                if (mounted) setLoading(false);
            }
        };

        if (!data) {
            setLoading(true);
            loadFeed();
        }

        let timer: number | undefined;
        if (refreshMs > 0) {
            timer = window.setInterval(async () => {
                try {
                    const res = await fetchRss({ url: targetUrl });
                    if (mounted) setData(res);
                } catch {
                    // silent ignore polling refresh updates glitches
                }
            }, refreshMs);
        }

        return () => {
            mounted = false;
            if (timer) window.clearInterval(timer);
        };
    }, [targetUrl, refreshMs]);

    return { data, loading, error, reload };
}
