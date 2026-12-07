// Global Runtime Configuration
// Resolution order:
// 1. Explicit runtime override via window.__MEDIQUEUE_CONFIG__.apiBaseUrl
// 2. HTML <meta name="mq-api-base" content="https://...">
// 3. Local development hostnames (localhost, 127.0.0.1, file://) -> local FastAPI port 8000
// 4. Configured production backend URL
(function configureApiBase() {
    var runtimeConfig = window.__MEDIQUEUE_CONFIG__ || {};
    var metaEl = typeof document !== 'undefined'
        ? document.querySelector('meta[name="mq-api-base"]')
        : null;
    var metaUrl = metaEl ? metaEl.getAttribute('content') : '';

    var configured = (runtimeConfig.apiBaseUrl || metaUrl || '').trim();
    if (configured) {
        window.API_BASE_URL = configured.replace(/\/+$/, '');
        return;
    }

    var hostname = window.location.hostname;
    var isLocal = hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '';

    if (isLocal) {
        window.API_BASE_URL = 'http://' + (hostname || 'localhost') + ':8000';
    } else {
        window.API_BASE_URL = 'https://mediqueue-project.onrender.com';
    }
})();
