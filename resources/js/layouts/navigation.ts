export interface SharedAuthUser {
    id?: string;
    name?: string;
    email?: string;
    role?: string;
    role_label?: string;
    badge_color?: string;
    is_active?: boolean;
    can?: {
        access_studio?: boolean;
        curate_metadata?: boolean;
        publish?: boolean;
        system_commands?: boolean;
        manage_backups?: boolean;
        view_audit_logs?: boolean;
        view_restricted?: boolean;
        soft_delete?: boolean;
        force_delete?: boolean;
    };
}

export interface SharedAuth {
    user?: SharedAuthUser | null;
}

export interface SharedPageProps {
    [key: string]: unknown;
    status?: string | null;
    auth?: SharedAuth;
}

export interface NavigationItem {
    href: string;
    label: string;
    icon: string;
}

export interface NavigationGroup {
    id: string;
    label: string;
    icon: string;
    items: NavigationItem[];
    sovereign?: boolean;
}

const icons = {
    dashboard:
        'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6',
    search: 'M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z',
    books: 'M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253',
    manuscripts:
        'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z',
    audios: 'M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3',
    videos: 'M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z',
    authors: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z',
    publishers:
        'M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4',
    bookers:
        'M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z',
    categories: 'M3 7v10a2 2 0 002 2h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2zm5-3a2 2 0 100 4 2 2 0 000-4z',
    topics: 'M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z',
    series: 'M4 6h16M4 10h16M4 14h16M4 18h16',
    collections:
        'M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10',
    tags: 'M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z',
    languages:
        'M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9',
    shelves: 'M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4',
    comments:
        'M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z',
    notes: 'M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z',
    studio: 'M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z',
    cockpit:
        'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z',
    activities: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
    deletions:
        'M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16',
} as const;

export function buildNavigation(auth?: SharedAuth | null): NavigationGroup[] {
    const user = auth?.user ?? null;
    const can = user?.can ?? {};

    const groups: NavigationGroup[] = [
        {
            id: 'main',
            label: 'الرئيسية',
            icon: '🏠',
            items: [
                { href: '/dashboard', label: 'لوحة التحكم', icon: icons.dashboard },
                { href: '/search', label: 'البحث الشامل', icon: icons.search },
            ],
        },
        {
            id: 'library',
            label: 'المكتبة',
            icon: '📚',
            items: [
                { href: '/books', label: 'الكتب', icon: icons.books },
                { href: '/manuscripts', label: 'المخطوطات', icon: icons.manuscripts },
                { href: '/audios', label: 'الصوتيات', icon: icons.audios },
                { href: '/videos', label: 'المرئيات', icon: icons.videos },
            ],
        },
        {
            id: 'people',
            label: 'الأشخاص',
            icon: '👥',
            items: [
                { href: '/authors', label: 'المؤلفون', icon: icons.authors },
                { href: '/publishers', label: 'دور النشر', icon: icons.publishers },
                { href: '/bookers', label: 'المساهمون', icon: icons.bookers },
            ],
        },
        {
            id: 'organization',
            label: 'التنظيم',
            icon: '🏷️',
            items: [
                { href: '/categories', label: 'التصنيفات', icon: icons.categories },
                { href: '/topics', label: 'الموضوعات', icon: icons.topics },
                { href: '/series', label: 'السلاسل', icon: icons.series },
                { href: '/collections', label: 'المجموعات', icon: icons.collections },
                { href: '/tags', label: 'الوسوم', icon: icons.tags },
                { href: '/languages', label: 'اللغات', icon: icons.languages },
                { href: '/shelves', label: 'الرفوف', icon: icons.shelves },
            ],
        },
        {
            id: 'community',
            label: 'المجتمع',
            icon: '💬',
            items: [
                { href: '/comments', label: 'التعليقات', icon: icons.comments },
                { href: '/notes', label: 'الملاحظات', icon: icons.notes },
            ],
        },
    ];

    if (can.access_studio) {
        groups.push({
            id: 'studio',
            label: 'الاستوديو',
            icon: '✍️',
            items: [{ href: '/studio/resume', label: 'الاستوديو', icon: icons.studio }],
        });
    }

    const systemItems: NavigationItem[] = [];

    if (user?.role === 'super_admin') {
        systemItems.push({ href: '/superadmin/dashboard', label: 'قمرة القيادة', icon: icons.cockpit });
    }

    if (can.view_audit_logs) {
        systemItems.push({ href: '/activities', label: 'النشاطات', icon: icons.activities });
        systemItems.push({ href: '/deletions', label: 'المحذوفات', icon: icons.deletions });
    }

    if (systemItems.length > 0) {
        groups.push({
            id: 'system',
            label: 'النظام',
            icon: '👑',
            sovereign: true,
            items: systemItems,
        });
    }

    return groups;
}
