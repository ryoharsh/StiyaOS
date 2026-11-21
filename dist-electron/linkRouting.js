export function webLink(address) {
    try {
        const url = new URL(address);
        return (url.protocol === 'http:' || url.protocol === 'https:') && !url.username && !url.password ? url.href : null;
    }
    catch {
        return null;
    }
}
// Always deny native pop-up windows. Web destinations go to Stiya's tab router.
export function routeWindowOpens(source, openUrl) {
    source.setWindowOpenHandler(({ url }) => {
        const address = webLink(url);
        if (address)
            openUrl(address);
        return { action: 'deny' };
    });
}
