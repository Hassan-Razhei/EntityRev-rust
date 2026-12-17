import type { AssetTableConfig } from '../../../composables/tableContracts';
import type { DeletedRow, RecentActivity, RecentUser } from '../../../composables/useAdminCockpit';

// ─── System sector ───────────────────────────────────────────────────────
// Users, trash and activity feed arrive as plain arrays (static: true), so
// each config filters its own server-truncated rows through the toolbar.

const users: AssetTableConfig<RecentUser> = {
    key: 'users',
    title: 'المستخدمون',
    subtitle: 'إدارة حسابات المشرفين والمحققين وأدوار الصلاحيات.',
    icon: '👤',
    static: true,
    clientSearch: true,
    columns: [
        { key: 'name', label: 'الاسم', field: 'name', required: true, truncate: true },
        { key: 'email', label: 'البريد الإلكتروني', field: 'email', mono: true, hideBelow: 'md' },
        { key: 'role', label: 'الدور', field: 'role' },
        { key: 'created', label: 'تاريخ الانضمام', field: 'created_at', hideBelow: 'sm' },
    ],
    searchPlaceholder: 'ابحث بالاسم أو البريد أو الدور…',
    emptyTitle: 'لا توجد حسابات مسجلة',
    emptyDescription: 'ستظهر الحسابات هنا فور تسجيلها في المنظومة.',
};

const deletions: AssetTableConfig<DeletedRow> = {
    key: 'deletions',
    title: 'المهملات',
    subtitle: 'سلة المحذوفات مع نافذة الاستعادة قبل الحذف النهائي.',
    icon: '♻️',
    static: true,
    clientSearch: true,
    columns: [
        { key: 'title', label: 'العنصر', field: 'title', required: true, truncate: true },
        { key: 'type', label: 'النوع', field: 'type_label' },
        { key: 'deleted', label: 'حُذف', field: 'deleted_at_human', hideBelow: 'md' },
        { key: 'days', label: 'المتبقي', field: 'days_remaining' },
        { key: 'actions', label: 'الإجراءات', required: true },
    ],
    // `type_chip` is a styling token, not searchable text.
    searchText: (row) => [row.title, row.type_label, row.deleted_at_human, row.days_remaining].join(' '),
    searchPlaceholder: 'ابحث في سلة المحذوفات…',
    emptyTitle: 'سلة المحذوفات فارغة',
    emptyDescription: 'لا توجد عناصر محذوفة مؤقتاً قابلة للاستعادة.',
};

const activities: AssetTableConfig<RecentActivity> = {
    key: 'activities',
    title: 'النشاطات',
    subtitle: 'سجل تدقيق الخط الزمني لكافة العمليات في المنظومة.',
    icon: '🕘',
    static: true,
    clientSearch: true,
    columns: [
        { key: 'user', label: 'المستخدم', field: 'user_name' },
        { key: 'activity', label: 'النشاط', field: 'activity_type' },
        { key: 'entity', label: 'العنصر', field: 'entity_title', truncate: true },
        { key: 'description', label: 'الوصف', field: 'description', truncate: true, hideBelow: 'md' },
        { key: 'created', label: 'التاريخ', field: 'created_at', hideBelow: 'sm' },
    ],
    // The avatar glyph and the entity type token are not meaningful search text.
    searchText: (row) => [row.user_name, row.activity_type, row.entity_title, row.description ?? ''].join(' '),
    searchPlaceholder: 'ابحث بالمستخدم أو النشاط أو العنصر…',
    emptyTitle: 'لا توجد نشاطات مسجلة',
    emptyDescription: 'ستظهر العمليات هنا فور تنفيذها في المنظومة.',
};

export const systemConfigs = { users, deletions, activities };
