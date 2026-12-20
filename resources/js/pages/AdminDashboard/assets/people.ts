import { dbColumns, type AssetTableConfig, type SortOption } from '../../../composables/tableContracts';
import type { AuthorRow, PublisherRow } from '../../../composables/useAdminCockpit';
import { authorColumnSpecs, publisherColumnSpecs } from './dbColumns';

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
        ...dbColumns<AuthorRow>(authorColumnSpecs),
        {
            key: 'books_count',
            label: 'عدد الكتب',
            field: 'books_count',
            align: 'end',
            sortKey: 'الكتب',
            sortInitial: 'desc',
        },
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
        ...dbColumns<PublisherRow>(publisherColumnSpecs),
        { key: 'versions_count', label: 'عدد الإصدارات', field: 'versions_count', align: 'end' },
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
