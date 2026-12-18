export function apiBase(path) {
    return `${window.location.origin}${path}`;
}

export function getMediaUrl(path) {
    if (!path) return '';
    if (typeof path !== 'string') return '';
    const trimmed = path.trim();
    if (!trimmed) return '';
    if (
        trimmed.startsWith('data:') ||
        trimmed.startsWith('blob:') ||
        trimmed.startsWith('http://') ||
        trimmed.startsWith('https://') ||
        trimmed.startsWith('/')
    ) {
        return trimmed;
    }
    return `/storage/${trimmed}`;
}

export function authHeaders(session, extra = {}) {
    const headers = {
        Accept: 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        ...extra,
    };

    if (session?.token) {
        headers.Authorization = `Bearer ${session.token}`;
    }

    return headers;
}

export async function apiFetch(path, session, options = {}) {
    const isJsonBody = options.body && typeof options.body === 'string' && (options.body.startsWith('{') || options.body.startsWith('['));

    const response = await fetch(apiBase(path), {
        credentials: 'same-origin',
        ...options,
        headers: authHeaders(session, {
            ...(isJsonBody ? { 'Content-Type': 'application/json' } : {}),
            ...(options.headers || {}),
        }),
    });

    const contentType = response.headers.get('content-type') || '';
    const payload = contentType.includes('application/json') ? await response.json() : await response.text();

    if (!response.ok) {
        if (response.status === 401) {
            localStorage.removeItem('sia-session');
            localStorage.setItem(
                'sia-session-message',
                'Sesi login Anda telah berakhir atau akun sedang digunakan di perangkat lain. Silakan login kembali.'
            );
            window.location.replace('/login');
            return;
        }
        let message = 'Request gagal.';
        if (typeof payload === 'string') {
            message = payload;
        } else if (payload?.errors && typeof payload.errors === 'object') {
            const firstKey = Object.keys(payload.errors)[0];
            const errVal = payload.errors[firstKey];
            message = Array.isArray(errVal) ? errVal[0] : (payload.message || 'Validasi gagal.');
        } else if (payload?.message) {
            message = payload.message;
        } else if (payload?.error) {
            message = payload.error;
        }
        throw new Error(message);
    }

    return payload;
}
