import { dbColumns, type AssetTableConfig, type SortOption } from '../../../composables/tableContracts';
import type { CategoryRow, CollectionRow, SeriesRow, TagRow, TopicRow } from '../../../composables/useAdminCockpit';
import {
    categoryColumnSpecs,
    collectionColumnSpecs,
    seriesColumnSpecs,
    tagColumnSpecs,
    topicColumnSpecs,
} from './dbColumns';

// ─── Taxonomy sector ─────────────────────────────────────────────────────
// These lists arrive as plain server-truncated arrays (static: true): the
// toolbar offers local search, sorting and pagination over the fetched rows.
// Bulk destroy is wired only where the route really exists (every taxonomy
// asset but collections).

const nameAscending: SortOption = { label: 'أبجدياً (أ-ي)', sort: 'أبجدياً', direction: 'asc', field: 'name' };
const nameDescending: SortOption = { label: 'أبجدياً (ي-أ)', sort: 'أبجدياً', direction: 'desc', field: 'name' };
const titleAscending: SortOption = { label: 'أبجدياً (أ-ي)', sort: 'أبجدياً', direction: 'asc', field: 'title' };
const titleDescending: SortOption = { label: 'أبجدياً (ي-أ)', sort: 'أبجدياً', direction: 'desc', field: 'title' };
const booksDescending: SortOption = {
    label: 'المصنفات (الأكثر أولاً)',
    sort: 'المصنفات',
    direction: 'desc',
    field: 'books_count',
};
const entitiesDescending: SortOption = {
    label: 'الأصول المربوطة (الأكثر أولاً)',
    sort: 'الأصول',
    direction: 'desc',
    field: 'entities_count',
};
const orderAscending: SortOption = {
    label: 'الترتيب (الأصغر أولاً)',
    sort: 'الترتيب',
    direction: 'asc',
    field: 'order_column',
};
const serialAscending: SortOption = {
    label: 'التسلسل (الأصغر أولاً)',
    sort: 'التسلسل',
    direction: 'asc',
    field: 'serial_number',
};

/** Confirmation shared by the bulk destroy actions of one taxonomy noun. */
function confirmBulkDelete(noun: string): (selected: { id: string }[]) => string {
    return (selected) => `هل تريد حذف ${selected.length.toLocaleString()} من ${noun} المحددة؟`;
}

const collections: AssetTableConfig<CollectionRow> = {
    key: 'collections',
    title: 'المجموعات المعرفية',
    subtitle: 'تنظيم المصنفات في حقائب ومجموعات موضوعية متكاملة الأصول.',
    icon: '📦',
    static: true,
    clientSearch: true,
    searchText: (row) => `${row.name} ${row.description ?? ''} ${row.user_name ?? ''}`,
    searchPlaceholder: 'ابحث بالاسم أو الوصف أو المالك…',
    emptyTitle: 'لا توجد مجموعات معرفية مدرجة بعد',
    emptyDescription: 'ستظهر هنا كل مجموعة تُضاف إلى الفهرس من قاعدة البيانات.',
    clientFilters: [
        {
            key: 'is_public',
            label: 'الظهور',
            field: 'is_public',
            placeholder: 'الكل',
            labelFor: (value) => (value === 'true' ? 'عامة' : 'خاصة'),
        },
    ],
    sortOptions: [nameAscending, nameDescending, entitiesDescending],
    columns: [
        ...dbColumns<CollectionRow>(collectionColumnSpecs),
        { key: 'user_name', label: 'المالك', field: 'user_name', sortField: 'user_name' },
        {
            key: 'entities_count',
            label: 'الأصول المربوطة',
            field: 'entities_count',
            align: 'end',
            sortField: 'entities_count',
        },
        { key: 'actions', label: 'الإجراءات', cell: 'actions', required: true },
    ],
    cards: {
        titleField: 'name',
        meta: [{ field: 'entities_count', label: 'الأصول المربوطة', icon: '📦' }],
    },
};

const series: AssetTableConfig<SeriesRow> = {
    key: 'series',
    title: 'السلاسل العلمية',
    subtitle: 'إدارة السلاسل والموسوعات العلمية وترقيم الأجزاء والمجلدات.',
    icon: '📚',
    static: true,
    clientSearch: true,
    searchText: (row) => `${row.title} ${row.description ?? ''}`,
    searchPlaceholder: 'ابحث بعنوان السلسلة أو وصفها…',
    emptyTitle: 'لا توجد سلاسل علمية مدرجة بعد',
    emptyDescription: 'ستظهر هنا كل سلسلة تُضاف إلى الفهرس من قاعدة البيانات.',
    sortOptions: [titleAscending, titleDescending, orderAscending, booksDescending],
    columns: [
        ...dbColumns<SeriesRow>(seriesColumnSpecs),
        { key: 'books_count', label: 'المصنفات', field: 'books_count', align: 'end', sortField: 'books_count' },
        { key: 'actions', label: 'الإجراءات', cell: 'actions', required: true },
    ],
    cards: {
        titleField: 'title',
        meta: [{ field: 'books_count', label: 'المصنفات', icon: '📖' }],
    },
    bulkActions: [
        {
            key: 'destroy',
            label: 'حذف المحدد',
            endpoint: '/series/bulk-destroy',
            ability: 'soft_delete',
            danger: true,
            confirm: confirmBulkDelete('السلاسل'),
        },
    ],
};

const topics: AssetTableConfig<TopicRow> = {
    key: 'topics',
    title: 'الموضوعات التخصصية',
    subtitle: 'مكنز رؤوس الموضوعات والمسائل العلمية الدقيقة.',
    icon: '💡',
    static: true,
    clientSearch: true,
    searchText: (row) => `${row.name} ${row.slug}`,
    searchPlaceholder: 'ابحث باسم الموضوع أو معرّفه…',
    emptyTitle: 'لا توجد موضوعات تخصصية مفهرسة بعد',
    emptyDescription: 'ستظهر هنا كل الموضوعات المضافة إلى المكنز من قاعدة البيانات.',
    sortOptions: [nameAscending, nameDescending, booksDescending],
    columns: [
        ...dbColumns<TopicRow>(topicColumnSpecs),
        { key: 'books_count', label: 'المصنفات', field: 'books_count', align: 'end', sortField: 'books_count' },
    ],
    cards: {
        titleField: 'name',
        meta: [{ field: 'books_count', label: 'المصنفات', icon: '📖' }],
    },
    bulkActions: [
        {
            key: 'destroy',
            label: 'حذف المحدد',
            endpoint: '/topics/bulk-destroy',
            ability: 'soft_delete',
            danger: true,
            confirm: confirmBulkDelete('الموضوعات'),
        },
    ],
};

const tags: AssetTableConfig<TagRow> = {
    key: 'tags',
    title: 'الأوسمة والكلمات المفتاحية',
    subtitle: 'سحابة الأوسمة والدلالات الموضوعية والكلمات المفتاحية.',
    icon: '🏷️',
    static: true,
    clientSearch: true,
    searchText: (row) => `${row.name} ${row.slug}`,
    searchPlaceholder: 'ابحث باسم الوسم أو معرّفه…',
    emptyTitle: 'لا توجد أوسمة مفهرسة بعد',
    emptyDescription: 'ستظهر هنا كل الأوسمة المضافة من قاعدة البيانات.',
    sortOptions: [nameAscending, nameDescending, serialAscending, booksDescending],
    columns: [
        ...dbColumns<TagRow>(tagColumnSpecs),
        { key: 'books_count', label: 'المصنفات', field: 'books_count', align: 'end', sortField: 'books_count' },
    ],
    cards: {
        titleField: 'name',
        meta: [{ field: 'books_count', label: 'المصنفات', icon: '📖' }],
    },
    bulkActions: [
        {
            key: 'destroy',
            label: 'حذف المحدد',
            endpoint: '/tags/bulk-destroy',
            ability: 'soft_delete',
            danger: true,
            confirm: confirmBulkDelete('الأوسمة'),
        },
    ],
};

const categories: AssetTableConfig<CategoryRow> = {
    key: 'categories',
    title: 'التصنيفات والفئات',
    subtitle: 'شجرة العلوم الهرمية لتصنيف المعارف والفنون.',
    icon: '📁',
    static: true,
    clientSearch: true,
    rowClickable: true,
    rowHref: (row) => row.show_url,
    searchText: (row) => `${row.name} ${row.slug} ${row.serial_number}`,
    searchPlaceholder: 'ابحث بالاسم أو المعرّف أو التسلسل…',
    emptyTitle: 'لا توجد تصنيفات مفهرسة بعد',
    emptyDescription: 'ستظهر هنا كل التصنيفات المضافة من قاعدة البيانات.',
    sortOptions: [nameAscending, nameDescending, serialAscending, booksDescending],
    columns: [
        ...dbColumns<CategoryRow>(categoryColumnSpecs),
        { key: 'books_count', label: 'المصنفات', field: 'books_count', align: 'end', sortField: 'books_count' },
        { key: 'actions', label: 'الإجراءات', cell: 'actions', required: true },
    ],
    cards: {
        titleField: 'name',
        meta: [{ field: 'books_count', label: 'المصنفات', icon: '📖' }],
    },
    bulkActions: [
        {
            key: 'destroy',
            label: 'حذف المحدد',
            endpoint: '/categories/bulk-destroy',
            ability: 'soft_delete',
            danger: true,
            confirm: confirmBulkDelete('التصنيفات'),
        },
    ],
};

export const taxonomyConfigs = { collections, series, topics, tags, categories };
