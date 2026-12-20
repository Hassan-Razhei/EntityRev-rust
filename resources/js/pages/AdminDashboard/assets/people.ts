import type { AssetTableConfig, SortOption } from '../../../composables/tableContracts';
import type { AuthorRow, PublisherRow } from '../../../composables/useAdminCockpit';

// ─── People sector ───────────────────────────────────────────────────────
// Authors and publishers are paginated assets with real bulk-destroy
// endpoints; sort labels mirror the backend whitelist exactly
// (src/actions/dashboard/cockpit.rs).

const newestFirst: SortOption = { label: 'الأحدث', sort: 'الأحدث', direction: 'desc' };
const oldestFirst: SortOption = { label: 'الأقدم', sort: 'الأقدم', direction: 'asc' };
const alphabetical: SortOption = { label: 'أبجدياً', sort: 'أبجدياً', direction: 'asc' };

/** Shared Arabic confirmation for the destructive bulk action. */
function confirmBulkDestroy(selected: { id: string }[]): string {
    return `سيتم حذف ${selected.length.toLocaleString()} سجلاً محدداً. هل تريد المتابعة؟`;
}

const authors: AssetTableConfig<AuthorRow> = {
    key: 'authors',
    title: 'المؤلفون',
    subtitle: 'سجل المؤلفين وأعمالهم',
    columns: [
        { key: 'serial', label: 'التسلسل', field: 'serial', mono: true, width: 'w-24' },
        {
            key: 'name',
            label: 'الاسم',
            field: 'name',
            required: true,
            truncate: true,
            cell: 'entity-link',
            cellProps: { hrefField: 'profile_url' },
            sortKey: 'أبجدياً',
        },
        { key: 'century', label: 'القرن', field: 'century_lived' },
        { key: 'lifespan', label: 'العصر', field: 'lifespan', hideBelow: 'lg' },
        { key: 'madhab', label: 'المذهب', field: 'madhab', hideBelow: 'md' },
        { key: 'books', label: 'الكتب', field: 'books_count', align: 'end', sortKey: 'الكتب', sortInitial: 'desc' },
        { key: 'actions', label: 'الإجراءات', cell: 'actions', required: true },
    ],
    cards: {
        titleField: 'name',
        meta: [
            { field: 'lifespan', label: 'العصر', icon: '⏳' },
            { field: 'books_count', label: 'الكتب', icon: '📚' },
        ],
    },
    sortOptions: [newestFirst, oldestFirst, alphabetical, { label: 'الكتب', sort: 'الكتب', direction: 'desc' }],
    searchPlaceholder: 'ابحث بالاسم أو السيرة…',
    bulkActions: [
        {
            key: 'destroy',
            label: 'حذف المحدد',
            endpoint: '/authors/bulk-destroy',
            ability: 'soft_delete',
            confirm: confirmBulkDestroy,
            danger: true,
        },
    ],
    emptyTitle: 'لا يوجد مؤلفون بعد',
    emptyDescription: 'أضف أول مؤلف ليظهر سجله هنا.',
};

const publishers: AssetTableConfig<PublisherRow> = {
    key: 'publishers',
    title: 'الناشرون',
    subtitle: 'دور النشر وبياناتها',
    columns: [
        { key: 'serial', label: 'التسلسل', field: 'serial', mono: true, width: 'w-24' },
        {
            key: 'name',
            label: 'الاسم',
            field: 'name',
            required: true,
            truncate: true,
            cell: 'entity-link',
            cellProps: { hrefField: 'profile_url' },
            sortKey: 'أبجدياً',
        },
        { key: 'country', label: 'الدولة', field: 'country' },
        { key: 'established', label: 'التأسيس', field: 'established_year' },
        { key: 'academic', label: 'النوع', field: 'is_academic' },
        { key: 'versions', label: 'الإصدارات', field: 'versions_count', align: 'end' },
        { key: 'actions', label: 'الإجراءات', cell: 'actions', required: true },
    ],
    cards: {
        titleField: 'name',
        badgeField: 'is_academic',
        badgeFormat: (value) => (value === true ? 'أكاديمي' : 'غير أكاديمي'),
        meta: [
            { field: 'country', label: 'الدولة', icon: '📍' },
            { field: 'established_year', label: 'التأسيس', icon: '📅' },
            { field: 'versions_count', label: 'الإصدارات', icon: '🗂️' },
        ],
    },
    sortOptions: [newestFirst, oldestFirst, alphabetical],
    searchPlaceholder: 'ابحث باسم الناشر…',
    bulkActions: [
        {
            key: 'destroy',
            label: 'حذف المحدد',
            endpoint: '/publishers/bulk-destroy',
            ability: 'soft_delete',
            confirm: confirmBulkDestroy,
            danger: true,
        },
    ],
    emptyTitle: 'لا يوجد ناشرون بعد',
    emptyDescription: 'أضف أول ناشر ليظهر سجله هنا.',
};

export const peopleConfigs = { authors, publishers };
