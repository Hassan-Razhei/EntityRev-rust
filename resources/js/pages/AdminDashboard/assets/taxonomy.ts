import type { AssetTableConfig } from '../../../composables/tableContracts';
import type { CategoryRow, CollectionRow, SeriesRow, TagRow, TopicRow } from '../../../composables/useAdminCockpit';

// ─── Taxonomy sector ─────────────────────────────────────────────────────
// These lists arrive as plain server-truncated arrays (static: true): the
// toolbar only offers the local client search and there is no pager. Bulk
// destroy is wired only where the route really exists (every taxonomy asset
// but collections).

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
    searchText: (row) => `${row.name} ${row.description} ${row.user_name}`,
    searchPlaceholder: 'ابحث بالاسم أو الوصف أو المالك…',
    emptyTitle: 'لا توجد مجموعات معرفية مدرجة بعد',
    emptyDescription: 'ستظهر هنا كل مجموعة تُضاف إلى الفهرس من قاعدة البيانات.',
    columns: [
        {
            key: 'name',
            label: 'الاسم',
            field: 'name',
            required: true,
            cell: 'entity-link',
            cellProps: { hrefField: 'show_url' },
        },
        { key: 'description', label: 'الوصف', field: 'description', truncate: true, hideBelow: 'md' },
        { key: 'visibility', label: 'الظهور', field: 'is_public', align: 'center' },
        { key: 'owner', label: 'المالك', field: 'user_name', hideBelow: 'md' },
        { key: 'entities', label: 'الأصول المربوطة', field: 'entities_count', align: 'end' },
        { key: 'created', label: 'أنشئت في', field: 'created_at_human', cell: 'date', hideBelow: 'md' },
        { key: 'actions', label: 'الإجراءات', cell: 'actions', required: true },
    ],
};

const series: AssetTableConfig<SeriesRow> = {
    key: 'series',
    title: 'السلاسل العلمية',
    subtitle: 'إدارة السلاسل والموسوعات العلمية وترقيم الأجزاء والمجلدات.',
    icon: '📚',
    static: true,
    clientSearch: true,
    searchText: (row) => `${row.title} ${row.description}`,
    searchPlaceholder: 'ابحث بعنوان السلسلة أو وصفها…',
    emptyTitle: 'لا توجد سلاسل علمية مدرجة بعد',
    emptyDescription: 'ستظهر هنا كل سلسلة تُضاف إلى الفهرس من قاعدة البيانات.',
    columns: [
        {
            key: 'title',
            label: 'العنوان',
            field: 'title',
            required: true,
            cell: 'entity-link',
            cellProps: { hrefField: 'show_url' },
        },
        { key: 'order', label: 'الترتيب', field: 'order_column', align: 'end', hideBelow: 'md' },
        { key: 'books', label: 'المصنفات', field: 'books_count', align: 'end' },
        { key: 'created', label: 'أنشئت في', field: 'created_at_human', cell: 'date', hideBelow: 'md' },
        { key: 'actions', label: 'الإجراءات', cell: 'actions', required: true },
    ],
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
    columns: [
        { key: 'name', label: 'الاسم', field: 'name', required: true, truncate: true },
        { key: 'slug', label: 'المعرف', field: 'slug', mono: true, hideBelow: 'md' },
        { key: 'books', label: 'المصنفات', field: 'books_count', align: 'end' },
    ],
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
    columns: [
        { key: 'name', label: 'الاسم', field: 'name', required: true, truncate: true },
        { key: 'slug', label: 'المعرف', field: 'slug', mono: true, hideBelow: 'md' },
        { key: 'books', label: 'المصنفات', field: 'books_count', align: 'end' },
    ],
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
    searchText: (row) => `${row.name} ${row.slug} ${row.serial_number}`,
    searchPlaceholder: 'ابحث بالاسم أو المعرّف أو التسلسل…',
    emptyTitle: 'لا توجد تصنيفات مفهرسة بعد',
    emptyDescription: 'ستظهر هنا كل التصنيفات المضافة من قاعدة البيانات.',
    columns: [
        { key: 'serial', label: 'التسلسل', field: 'serial_number', mono: true, align: 'end', width: 'w-24' },
        { key: 'name', label: 'الاسم', field: 'name', required: true, truncate: true },
        { key: 'slug', label: 'المعرف', field: 'slug', mono: true, hideBelow: 'md' },
        { key: 'books', label: 'المصنفات', field: 'books_count', align: 'end' },
    ],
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
