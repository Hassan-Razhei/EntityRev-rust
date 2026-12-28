import '../css/app.css';
import { createInertiaApp, router } from '@inertiajs/vue3';

void createInertiaApp({
    serverHead: true,
    progress: {
        color: '#F53003',
    },
});

const COCKPIT_PATH = '/superadmin/dashboard';
const RETURN_PARAM = 'return_to';
const RETURN_HEADER = 'X-Cockpit-Return-To';
const MUTATION_METHODS = new Set(['post', 'put', 'patch', 'delete']);

function isSafeCockpitTarget(value: string | null): value is string {
    if (!value || value.length > 2048 || !value.startsWith(COCKPIT_PATH)) {
        return false;
    }

    const next = value.charAt(COCKPIT_PATH.length);
    if (next !== '' && next !== '?' && next !== '#') {
        return false;
    }

    for (let index = 0; index < value.length; index += 1) {
        const code = value.charCodeAt(index);
        if (code < 0x21 || code > 0x7e || value[index] === '\\' || value[index] === '"') {
            return false;
        }
    }

    return true;
}

function currentCockpitReturnTarget(): string | null {
    if (typeof window === 'undefined') {
        return null;
    }

    const current = new URL(window.location.href);

    if (current.pathname === COCKPIT_PATH) {
        const params = new URLSearchParams(current.search);
        params.delete(RETURN_PARAM);
        const query = params.toString();

        return `${current.pathname}${query ? `?${query}` : ''}${current.hash}`;
    }

    const carried = current.searchParams.get(RETURN_PARAM);

    return isSafeCockpitTarget(carried) ? carried : null;
}

function isEntityWorkspacePath(pathname: string): boolean {
    if (!pathname.startsWith('/') || pathname === COCKPIT_PATH || pathname === '/studio/resume') {
        return false;
    }

    if (['/api/', '/stream/', '/uploads/', '/system/'].some((prefix) => pathname.startsWith(prefix))) {
        return false;
    }

    return pathname.split('/').filter(Boolean).length >= 2;
}

router.on('before', (event) => {
    if (typeof window === 'undefined') {
        return;
    }

    const visit = event.detail.visit;
    const method = (visit.method ?? 'get').toLowerCase();
    const returnTo = currentCockpitReturnTarget();
    const headers = { ...visit.headers };

    if (MUTATION_METHODS.has(method)) {
        if (returnTo) {
            headers[RETURN_HEADER] = returnTo;
            visit.replace = true;
        } else {
            delete headers[RETURN_HEADER];
        }
        visit.headers = headers;
        return;
    }

    delete headers[RETURN_HEADER];
    visit.headers = headers;

    if (visit.url.origin !== window.location.origin) {
        return;
    }

    if (returnTo && isEntityWorkspacePath(visit.url.pathname)) {
        visit.url.searchParams.set(RETURN_PARAM, returnTo);
    } else {
        visit.url.searchParams.delete(RETURN_PARAM);
    }
});

if (import.meta.env.DEV && typeof document !== 'undefined') {
    document.addEventListener('laravel:restarted', (event) => {
        event.preventDefault();
        router.reload();
    });
}
