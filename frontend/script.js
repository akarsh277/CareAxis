/* ============================================================
   MediQueue — Shared JavaScript Utilities
   ============================================================ */

const API_BASE = window.API_BASE_URL || '';

/* ─── HTML Escaping (XSS Protection) ──────────────────────── */
function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

/* ─── Reduced Motion Helper ───────────────────────────────── */
function prefersReducedMotion() {
    return typeof window !== 'undefined' &&
        window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/* ─── API Wrapper ─────────────────────────────────────────── */
function formatApiError(data, status) {
    if (data && typeof data.detail === 'string' && data.detail.trim()) {
        return status >= 500 ? 'A server error occurred. Please try again shortly.' : data.detail;
    }
    if (data && Array.isArray(data.detail) && data.detail.length > 0) {
        const first = data.detail[0];
        if (first && first.msg) return String(first.msg);
    }
    if (status === 403) return 'You do not have permission to perform this action.';
    if (status === 404) return 'The requested record was not found.';
    if (status === 429) return 'Too many requests. Please wait a moment and try again.';
    if (status >= 500) return 'Service temporarily unavailable. Please try again shortly.';
    return `Request failed (${status})`;
}

async function api(path, method = 'GET', body = null) {
    if (!API_BASE) {
        throw new Error('Backend API URL is not configured.');
    }

    const opts = {
        method,
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store'
    };
    const session = getSession();
    if (session && session.token) {
        opts.headers['Authorization'] = `Bearer ${session.token}`;
    }
    if (body !== null) opts.body = JSON.stringify(body);

    let res;
    try {
        res = await fetch(API_BASE + path, opts);
    } catch (_networkErr) {
        const err = new Error('Unable to connect to MediQueue. Check your network connection and try again.');
        err.isNetworkError = true;
        throw err;
    }

    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
        if (res.status === 401 && path !== '/login' && path !== '/register/patient') {
            clearSession();
            window.location.href = 'login.html';
            throw new Error('Session expired. Please sign in again.');
        }
        const error = new Error(formatApiError(data, res.status));
        error.status = res.status;
        throw error;
    }

    return data;
}

/* ─── Session ─────────────────────────────────────────────── */
function setSession(userId, role, token) {
    localStorage.setItem('mq_user_id', userId);
    localStorage.setItem('mq_role', role);
    if (token) localStorage.setItem('mq_token', token);
}

function getSession() {
    return {
        userId: localStorage.getItem('mq_user_id'),
        role: localStorage.getItem('mq_role'),
        token: localStorage.getItem('mq_token')
    };
}

function clearSession() {
    localStorage.removeItem('mq_user_id');
    localStorage.removeItem('mq_role');
    localStorage.removeItem('mq_token');
    localStorage.removeItem('mq_doctor_id');
}

/* ─── Auth Guard ──────────────────────────────────────────── */
function requireRole(expectedRole) {
    const { userId, role, token } = getSession();

    if (!userId || !role || !token) {
        clearSession();
        window.location.href = 'login.html';
        return false;
    }

    if (expectedRole && role !== expectedRole) {
        const notifyMismatch = () => {
            showToast(`Active session is "${role}". Please sign in as ${expectedRole} to use this portal.`, 'warn');
        };
        if (document.readyState === 'complete') {
            notifyMismatch();
        } else {
            window.addEventListener('DOMContentLoaded', notifyMismatch, { once: true });
        }
        return false;
    }
    return true;
}

/* ─── Toast Notifications ─────────────────────────────────── */
const TOAST_DURATION = 4200;
const MAX_VISIBLE_TOASTS = 4;
let _lastToastKey = '';
let _lastToastTime = 0;

function flashToast(message, type = 'info') {
    try {
        sessionStorage.setItem('mq_flash_toast', JSON.stringify({ message, type }));
    } catch (_) { }
}

(function _drainFlashToast() {
    function showPending() {
        try {
            const raw = sessionStorage.getItem('mq_flash_toast');
            if (!raw) return;
            sessionStorage.removeItem('mq_flash_toast');
            const parsed = JSON.parse(raw);
            if (parsed && parsed.message) {
                showToast(parsed.message, parsed.type || 'info');
            }
        } catch (_) { }
    }
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', showPending, { once: true });
    } else {
        showPending();
    }
})();

function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const now = Date.now();
    const key = `${type}:${message}`;
    if (key === _lastToastKey && now - _lastToastTime < 800) {
        return;
    }
    _lastToastKey = key;
    _lastToastTime = now;

    while (container.children.length >= MAX_VISIBLE_TOASTS) {
        container.firstElementChild.remove();
    }

    const iconSvgs = {
        success: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>',
        error: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>',
        warn: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
        info: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>'
    };
    const titles = { success: 'Completed', error: 'Unable to complete', info: 'Notice', warn: 'Attention' };

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.setAttribute('role', type === 'error' ? 'alert' : 'status');
    toast.setAttribute('aria-live', type === 'error' ? 'assertive' : 'polite');
    toast.style.setProperty('--toast-duration', TOAST_DURATION + 'ms');
    toast.innerHTML = `
        <span class="toast-icon">${iconSvgs[type] || iconSvgs.info}</span>
        <span class="toast-body">
            <div class="toast-title">${escapeHtml(titles[type] || type)}</div>
            <div>${escapeHtml(message)}</div>
        </span>
        <button type="button" class="toast-close" aria-label="Dismiss notification">&times;</button>`;

    container.appendChild(toast);

    function dismiss() {
        if (toast.classList.contains('toast-exit')) return;
        toast.classList.add('toast-exit');
        setTimeout(() => toast.remove(), prefersReducedMotion() ? 0 : 200);
    }

    const timer = setTimeout(dismiss, TOAST_DURATION);

    toast.querySelector('.toast-close').addEventListener('click', () => {
        clearTimeout(timer);
        dismiss();
    });
}

/* ─── Spinner (button loading state) ─────────────────────── */
function setLoading(btn, loading) {
    if (!btn) return;
    if (loading) {
        if (!btn.dataset.loadingActive) {
            btn._origText = btn.innerHTML;
            btn.dataset.loadingActive = '1';
        }
        btn.disabled = true;
        btn.setAttribute('aria-busy', 'true');
        btn.innerHTML = `<span class="spinner" aria-hidden="true"></span> <span>Please wait…</span>`;
    } else {
        btn.disabled = false;
        btn.removeAttribute('aria-busy');
        if (btn._origText) {
            btn.innerHTML = btn._origText;
        }
        delete btn.dataset.loadingActive;
    }
}

/* ─── Priority & Status Badges ────────────────────────────── */
function priorityBadge(p) {
    const map = {
        1: ['badge-danger', '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>', 'Emergency'],
        2: ['badge-warn', '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M6 21v-2a6 6 0 0 1 12 0v2"/></svg>', 'Child'],
        3: ['badge-primary', '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/></svg>', 'Senior'],
        4: ['badge-muted', '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><circle cx="12" cy="12" r="4"/></svg>', 'Normal'],
        'Emergency': ['badge-danger', '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>', 'Emergency'],
        'Child': ['badge-warn', '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M6 21v-2a6 6 0 0 1 12 0v2"/></svg>', 'Child'],
        'Senior': ['badge-primary', '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/></svg>', 'Senior'],
        'Normal': ['badge-muted', '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><circle cx="12" cy="12" r="4"/></svg>', 'Normal'],
    };
    const [cls, icon, label] = map[p] || ['badge-muted', '', escapeHtml(String(p || 'Normal'))];
    return `<span class="badge ${cls}">${icon}<span>${label}</span></span>`;
}

function statusBadge(status) {
    const s = String(status || '').toLowerCase();
    const map = {
        waiting: ['badge-warn', 'Waiting'],
        serving: ['badge-primary', 'Serving'],
        completed: ['badge-success', 'Completed'],
        admission_requested: ['badge-warn', 'Admission Requested'],
        admitted: ['badge-danger', 'Admitted'],
        discharged: ['badge-muted', 'Discharged'],
        cancelled: ['badge-muted', 'Cancelled'],
    };
    const [cls, label] = map[s] || ['badge-muted', escapeHtml(status || 'Unknown')];
    return `<span class="badge ${cls}"><span class="status-dot" aria-hidden="true"></span><span>${label}</span></span>`;
}

/* ─── Format Minutes ──────────────────────────────────────── */
function fmtWait(mins) {
    if (mins === 0) return 'Next up';
    if (mins === null || mins === undefined || isNaN(mins)) return '—';
    return `~${mins} min`;
}

/* ─── Logout ──────────────────────────────────────────────── */
function logout() {
    clearSession();
    window.location.href = 'login.html';
}

/* ─── Relative Time ───────────────────────────────────────── */
function relativeTime(ts) {
    if (!ts) return '—';
    const now = Date.now();
    const tsStr = ts.endsWith('Z') ? ts : ts + 'Z';
    const then = new Date(tsStr).getTime();
    if (isNaN(then)) return '—';
    const diffSec = Math.floor((now - then) / 1000);

    if (diffSec < 10) return 'Just now';
    if (diffSec < 60) return `${diffSec}s ago`;
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin} min ago`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h ago`;

    const d = new Date(tsStr);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + ' · ' + d.toLocaleDateString();
}

/* ─── Accessible Confirm Modal ────────────────────────────── */
(function _initConfirmModal() {
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', _buildModal);
    } else {
        _buildModal();
    }

    function _buildModal() {
        if (document.getElementById('mq-confirm-overlay')) return;

        const overlay = document.createElement('div');
        overlay.id = 'mq-confirm-overlay';
        overlay.className = 'mq-modal-overlay';
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true');
        overlay.setAttribute('aria-labelledby', 'mq-confirm-title');
        overlay.setAttribute('aria-describedby', 'mq-confirm-msg');
        overlay.setAttribute('aria-hidden', 'true');
        overlay.innerHTML = `
            <div id="mq-confirm-box" class="mq-modal-box">
                <h2 id="mq-confirm-title" class="mq-modal-title">Confirm Action</h2>
                <p id="mq-confirm-msg" class="mq-modal-msg"></p>
                <div id="mq-confirm-actions" class="mq-modal-actions">
                    <button type="button" id="mq-confirm-cancel" class="btn btn-ghost">Cancel</button>
                    <button type="button" id="mq-confirm-ok" class="btn btn-danger">Confirm</button>
                </div>
            </div>`;
        document.body.appendChild(overlay);
    }
})();

function showConfirm(message, title = 'Confirm Action', options = {}) {
    return new Promise((resolve) => {
        const overlay = document.getElementById('mq-confirm-overlay');
        const msgEl = document.getElementById('mq-confirm-msg');
        const titleEl = document.getElementById('mq-confirm-title');
        const okBtn = document.getElementById('mq-confirm-ok');
        const cancelBtn = document.getElementById('mq-confirm-cancel');
        if (!overlay) { resolve(window.confirm(message)); return; }

        const previousFocus = document.activeElement;
        const variant = options.variant || 'danger';
        okBtn.className = `btn btn-${variant}`;
        okBtn.textContent = options.confirmText || 'Confirm';
        cancelBtn.textContent = options.cancelText || 'Cancel';

        titleEl.textContent = title;
        msgEl.textContent = message;
        overlay.classList.add('visible');
        overlay.setAttribute('aria-hidden', 'false');
        cancelBtn.focus();

        function cleanup(result) {
            overlay.classList.remove('visible');
            overlay.setAttribute('aria-hidden', 'true');
            okBtn.removeEventListener('click', onOk);
            cancelBtn.removeEventListener('click', onCancel);
            overlay.removeEventListener('click', onBgClick);
            document.removeEventListener('keydown', onKeyDown);
            if (previousFocus && typeof previousFocus.focus === 'function') {
                previousFocus.focus();
            }
            resolve(result);
        }
        function onOk() { cleanup(true); }
        function onCancel() { cleanup(false); }
        function onBgClick(e) { if (e.target === overlay) cleanup(false); }
        function onKeyDown(e) {
            if (e.key === 'Escape') {
                e.preventDefault();
                cleanup(false);
            }
        }

        okBtn.addEventListener('click', onOk);
        cancelBtn.addEventListener('click', onCancel);
        overlay.addEventListener('click', onBgClick);
        document.addEventListener('keydown', onKeyDown);
    });
}

/* ─── Count-up Animation ──────────────────────────────────── */
function animateCount(el, target, duration = 400) {
    if (!el) return;
    if (prefersReducedMotion()) {
        el.textContent = target;
        return;
    }
    const start = parseInt(el.textContent, 10) || 0;
    if (start === target) {
        el.textContent = target;
        return;
    }
    const startTime = performance.now();
    function step(now) {
        const progress = Math.min((now - startTime) / duration, 1);
        const eased = 1 - Math.pow(1 - progress, 3);
        el.textContent = Math.round(start + (target - start) * eased);
        if (progress < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
}

/* ─── Coalesced Refresh Scheduler ─────────────────────────── */
function createRefreshScheduler(fn) {
    let running = false;
    let queued = false;
    let debounceTimer = null;

    async function execute() {
        if (running) {
            queued = true;
            return;
        }
        running = true;
        try {
            await fn();
        } finally {
            running = false;
            if (queued) {
                queued = false;
                await execute();
            }
        }
    }

    return function schedule(immediate = false) {
        if (debounceTimer) {
            clearTimeout(debounceTimer);
            debounceTimer = null;
        }
        if (immediate) {
            return execute();
        }
        debounceTimer = setTimeout(() => {
            debounceTimer = null;
            execute();
        }, 50);
    };
}

/* ─── WebSocket Manager ───────────────────────────────────── */
window.mqWsConnected = false;

class MQWebSocketManager {
    constructor() {
        this.ws = null;
        this.reconnectTimer = null;
        this.reconnectAttempts = 0;
        this.hasOpenedOnce = false;
        this.connect();

        window.addEventListener('online', () => {
            if (!window.mqWsConnected) {
                this.reconnectAttempts = 0;
                this.connect();
            }
        });
    }

    emitStatus(status) {
        window.mqWsConnected = (status === 'connected');
        window.dispatchEvent(new CustomEvent('mq-ws-status', { detail: { status } }));
    }

    connect() {
        const session = getSession();
        const token = session && session.token ? session.token : null;
        if (!token || !API_BASE) return;

        if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
            return;
        }

        const url = API_BASE.replace(/^http:\/\//i, 'ws://').replace(/^https:\/\//i, 'wss://') + '/ws?token=' + encodeURIComponent(token);

        try {
            this.ws = new WebSocket(url);
        } catch (_err) {
            this.emitStatus('offline');
            return;
        }

        this.ws.onopen = () => {
            this.reconnectAttempts = 0;
            this.emitStatus('connected');
            if (this.reconnectTimer) {
                clearTimeout(this.reconnectTimer);
                this.reconnectTimer = null;
            }
            if (this.hasOpenedOnce) {
                // Re-sync state immediately after recovering from a disconnect
                window.dispatchEvent(new Event('mq-update'));
            }
            this.hasOpenedOnce = true;
        };

        this.ws.onmessage = (event) => {
            try {
                const data = JSON.parse(event.data);
                if (data.type === 'update') {
                    window.dispatchEvent(new Event('mq-update'));
                }
            } catch (_e) {
                // Ignore malformed non-JSON frames
            }
        };

        this.ws.onclose = () => {
            this.emitStatus('reconnecting');
            if (!this.reconnectTimer) {
                const delay = Math.min(1500 * Math.pow(1.6, this.reconnectAttempts), 15000);
                this.reconnectAttempts += 1;
                this.reconnectTimer = setTimeout(() => {
                    this.reconnectTimer = null;
                    this.connect();
                }, delay);
            }
        };

        this.ws.onerror = () => {
            this.emitStatus('offline');
            if (this.ws) {
                try { this.ws.close(); } catch (_) { }
            }
        };
    }
}

// Auto-initialize if logged in (except login/register pages)
if (
    window.location.pathname.indexOf('login.html') === -1 &&
    window.location.pathname.indexOf('patient_register.html') === -1
) {
    window.mqSocket = new MQWebSocketManager();
}
