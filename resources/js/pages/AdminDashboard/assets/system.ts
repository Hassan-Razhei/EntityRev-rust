import type { AssetTableConfig, SortOption } from '../../../composables/tableContracts';
import type { DeletedRow, RecentActivity, RecentUser } from '../../../composables/useAdminCockpit';

// ─── System sector ───────────────────────────────────────────────────────
// Users, trash and activity feed arrive as plain arrays (static: true), so
// each config filters, sorts and paginates its own fetched rows locally.

export const roleLabels: Record<string, string> = {
    super_admin: 'مشرف عام',
    system_auditor: 'مدقق نظام',
    chief_editor: 'رئيس المحررين',
    editor: 'محرر',
    transcriber: 'مفرّغ',
    reviewer: 'مراجع',
    viewer: 'مشاهد',
};

export function roleLabel(role: string): string {
    return roleLabels[role] ?? role;
}

export const activityLabels: Record<string, string> = {
    created: 'إنشاء',
    updated: 'تحديث',
    deleted: 'حذف',
    restored: 'استعادة',
};

export function activityLabel(type: string): string {
    return activityLabels[type] ?? type;
}

const nameAscending: SortOption = { label: 'أبجدياً (أ-ي)', sort: 'أبجدياً', direction: 'asc', field: 'name' };
const nameDescending: SortOption = { label: 'أبجدياً (ي-أ)', sort: 'أبجدياً', direction: 'desc', field: 'name' };
const emailAscending: SortOption = { label: 'البريد (أ-ي)', sort: 'البريد', direction: 'asc', field: 'email' };
const titleAscending: SortOption = { label: 'أبجدياً (أ-ي)', sort: 'أبجدياً', direction: 'asc', field: 'title' };
const titleDescending: SortOption = { label: 'أبجدياً (ي-أ)', sort: 'أبجدياً', direction: 'desc', field: 'title' };
const userAscending: SortOption = { label: 'المستخدم (أ-ي)', sort: 'المستخدم', direction: 'asc', field: 'user_name' };
const userDescending: SortOption = { label: 'المستخدم (ي-أ)', sort: 'المستخدم', direction: 'desc', field: 'user_name' };
const activityAscending: SortOption = {
    label: 'النشاط (أ-ي)',
    sort: 'النشاط',
    direction: 'asc',
    field: 'activity_type',
};
const activityDescending: SortOption = {
    label: 'النشاط (ي-أ)',
    sort: 'النشاط',
    direction: 'desc',
    field: 'activity_type',
};
const entityAscending: SortOption = { label: 'العنصر (أ-ي)', sort: 'العنصر', direction: 'asc', field: 'entity_title' };
const entityDescending: SortOption = {
    label: 'العنصر (ي-أ)',
    sort: 'العنصر',
    direction: 'desc',
    field: 'entity_title',
};

const users: AssetTableConfig<RecentUser> = {
    key: 'users',
    title: 'المستخدمون',
    subtitle: 'إدارة حسابات المشرفين والمحققين وأدوار الصلاحيات.',
    icon: '👤',
    static: true,
    clientSearch: true,
    columns: [
        { key: 'name', label: 'الاسم', field: 'name', required: true, truncate: true, sortField: 'name' },
        { key: 'email', label: 'البريد الإلكتروني', field: 'email', mono: true, hideBelow: 'md', sortField: 'email' },
        { key: 'role', label: 'الدور', field: 'role', sortField: 'role' },
        { key: 'created', label: 'تاريخ الانضمام', field: 'created_at', hideBelow: 'sm' },
    ],
    cards: {
        titleField: 'name',
        meta: [
            { field: 'email', label: 'البريد الإلكتروني', icon: '📧', mono: true },
            { field: 'role', label: 'الدور', icon: '👤' },
        ],
    },
    clientFilters: [
        {
            key: 'role',
            label: 'الدور',
            field: 'role',
            placeholder: 'كل الأدوار',
            labelFor: (value) => roleLabel(value),
        },
    ],
    searchPlaceholder: 'ابحث بالاسم أو البريد أو الدور…',
    emptyTitle: 'لا توجد حسابات مسجلة',
    emptyDescription: 'ستظهر الحسابات هنا فور تسجيلها في المنظومة.',
    sortOptions: [nameAscending, nameDescending, emailAscending],
};

const deletions: AssetTableConfig<DeletedRow> = {
    key: 'deletions',
    title: 'المهملات',
    subtitle: 'سلة المحذوفات مع نافذة الاستعادة قبل الحذف النهائي.',
    icon: '♻️',
    static: true,
    clientSearch: true,
    columns: [
        { key: 'title', label: 'العنصر', field: 'title', required: true, truncate: true, sortField: 'title' },
        { key: 'type', label: 'النوع', field: 'type_label', sortField: 'type_label' },
        { key: 'deleted', label: 'حُذف', field: 'deleted_at_human', hideBelow: 'md' },
        { key: 'days', label: 'المتبقي', field: 'days_remaining' },
        { key: 'actions', label: 'الإجراءات', required: true },
    ],
    cards: {
        titleField: 'title',
        badgeField: 'type_label',
        meta: [{ field: 'days_remaining', label: 'المتبقي', icon: '⏳' }],
    },
    clientFilters: [
        {
            key: 'type_label',
            label: 'النوع',
            field: 'type_label',
            placeholder: 'كل الأنواع',
        },
    ],
    // `type_chip` is a styling token, not searchable text.
    searchText: (row) => [row.title, row.type_label, row.deleted_at_human, row.days_remaining].join(' '),
    searchPlaceholder: 'ابحث في سلة المحذوفات…',
    emptyTitle: 'سلة المحذوفات فارغة',
    emptyDescription: 'لا توجد عناصر محذوفة مؤقتاً قابلة للاستعادة.',
    sortOptions: [titleAscending, titleDescending],
};

const activities: AssetTableConfig<RecentActivity> = {
    key: 'activities',
    title: 'النشاطات',
    subtitle: 'سجل تدقيق الخط الزمني لكافة العمليات في المنظومة.',
    icon: '🕘',
    static: true,
    clientSearch: true,
    columns: [
        { key: 'user', label: 'المستخدم', field: 'user_name', sortField: 'user_name' },
        { key: 'activity', label: 'النشاط', field: 'activity_type', sortField: 'activity_type' },
        { key: 'entity', label: 'العنصر', field: 'entity_title', truncate: true, sortField: 'entity_title' },
        { key: 'description', label: 'الوصف', field: 'description', truncate: true, hideBelow: 'md' },
        { key: 'created', label: 'التاريخ', field: 'created_at', hideBelow: 'sm' },
    ],
    cards: {
        titleField: 'entity_title',
        meta: [
            { field: 'user_name', label: 'المستخدم', icon: '👤' },
            { field: 'activity_type', label: 'النشاط', icon: '🕘' },
        ],
    },
    clientFilters: [
        {
            key: 'activity_type',
            label: 'النشاط',
            field: 'activity_type',
            placeholder: 'كل النشاطات',
            labelFor: (value) => activityLabel(value),
        },
    ],
    // The avatar glyph and the entity type token are not meaningful search text.
    searchText: (row) => [row.user_name, row.activity_type, row.entity_title, row.description ?? ''].join(' '),
    searchPlaceholder: 'ابحث بالمستخدم أو النشاط أو العنصر…',
    emptyTitle: 'لا توجد نشاطات مسجلة',
    emptyDescription: 'ستظهر العمليات هنا فور تنفيذها في المنظومة.',
    sortOptions: [
        userAscending,
        userDescending,
        activityAscending,
        activityDescending,
        entityAscending,
        entityDescending,
    ],
};

export const systemConfigs = { users, deletions, activities };
