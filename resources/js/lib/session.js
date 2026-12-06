export const STORAGE_KEY = 'sia-session';

export function hasActiveSession(session) {
    return Boolean(session && (session.authenticated || session.token || session.user?.id_pengguna));
}

export function getSession() {
    try {
        const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
        if (!raw || typeof raw !== 'object') return null;

        // Bersihkan field token lama dari localStorage jika masih tersisa dari versi sebelumnya
        if ('token' in raw) {
            const sanitized = {
                authenticated: true,
                role: raw.role,
                user: raw.user,
            };
            localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitized));
            return sanitized;
        }

        return raw;
    } catch {
        return null;
    }
}

export function setSession(session) {
    if (!session) {
        clearSession();
        return;
    }
    // Jangan pernah menyimpan token autentikasi di localStorage (token berada di HttpOnly cookie)
    const sanitized = {
        authenticated: true,
        role: session.role || session.user?.role,
        user: session.user,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitized));
}

export function clearSession() {
    localStorage.removeItem(STORAGE_KEY);
}
