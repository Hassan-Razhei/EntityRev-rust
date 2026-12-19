import type { AssetTableConfig, SortOption } from '../../../composables/tableContracts';
import type { StudioRow, StudioType } from '../../../composables/useAdminCockpit';

// ─── Studio sector ───────────────────────────────────────────────────────
// The manuscript, audio and video queues are paginated studio assets backed
// by the cockpit page; the book queue and the version ledger arrive as plain
// arrays and are searched, sorted and paginated client-side. Every `field` is
// a real row field (useAdminCockpit.ts) and the shared AssetTable reads the
// rest from here.

const titleAscending: SortOption = { label: 'أبجدياً (أ-ي)', sort: 'أبجدياً', direction: 'asc', field: 'title' };
const titleDescending: SortOption = { label: 'أبجدياً (ي-أ)', sort: 'أبجدياً', direction: 'desc', field: 'title' };
const authorAscending: SortOption = { label: 'المؤلف (أ-ي)', sort: 'المؤلف', direction: 'asc', field: 'author' };
const progressDescending: SortOption = {
    label: 'نسبة الإنجاز (الأعلى أولاً)',
    sort: 'الإنجاز',
    direction: 'desc',
    field: 'progress_percent',
};
const editionDescending: SortOption = {
    label: 'الإصدار (الأعلى أولاً)',
    sort: 'الإصدار',
    direction: 'desc',
    field: 'edition_number',
};
const publisherAscending: SortOption = {
    label: 'الناشر (أ-ي)',
    sort: 'الناشر',
    direction: 'asc',
    field: 'publisher_name',
};

const studioBooks: AssetTableConfig<StudioRow> = {
    key: 'studio-books',
    title: 'الكتب',
    subtitle: 'متابعة مسار التحرير والمقابلة ونسبة الإنجاز في المصنفات النشطة.',
    icon: '✍️',
    static: true,
    clientSearch: true,
    searchPlaceholder: 'ابحث بالعنوان أو المؤلف أو المحرر…',
    emptyTitle: 'لا توجد كتب قيد التحرير حالياً',
    clientFilters: [
        {
            key: 'status',
            label: 'الحالة',
            field: 'status',
            placeholder: 'كل الحالات',
        },
    ],
    sortOptions: [titleAscending, titleDescending, authorAscending, progressDescending],
    columns: [
        {
            key: 'serial',
            label: 'التسلسل',
            field: 'serial_number',
            mono: true,
            width: 'w-24',
            sortField: 'serial_number',
        },
        {
            key: 'title',
            label: 'العنوان',
            field: 'title',
            required: true,
            truncate: true,
            sortField: 'title',
            cell: 'entity-link',
            cellProps: { hrefField: 'studio_url' },
        },
        { key: 'author', label: 'المؤلف', field: 'author', truncate: true, sortField: 'author' },
        { key: 'node', label: 'العقدة الحالية', field: 'current_node', truncate: true },
        {
            key: 'progress',
            label: 'نسبة الإنجاز',
            field: 'progress_percent',
            align: 'end',
            class: 'tabular-nums',
            sortField: 'progress_percent',
        },
        { key: 'editor', label: 'المحرر', field: 'editor_name' },
        { key: 'updated', label: 'آخر تحديث', field: 'updated_at_human', cell: 'date' },
        { key: 'actions', label: 'الإجراءات', cell: 'actions', required: true },
    ],
    cards: {
        titleField: 'title',
        meta: [
            { field: 'current_node', label: 'العقدة الحالية', icon: '📍' },
            { field: 'progress_percent', label: 'نسبة الإنجاز', icon: '✍️', format: (value) => `${String(value)}%` },
        ],
    },
};

const studioManuscripts: AssetTableConfig<StudioRow> = {
    key: 'studio-manuscripts',
    title: 'المخطوطات',
    subtitle: 'منصة مقارنة اللوحات الخطية وتفريغ النصوص المسندة.',
    icon: '📜',
    searchPlaceholder: 'ابحث بالعنوان أو المؤلف أو المكتبة المصدر…',
    emptyTitle: 'لا توجد مخطوطات قيد المقابلة حالياً',
    columns: [
        { key: 'serial', label: 'التسلسل', field: 'serial', mono: true, width: 'w-24' },
        { key: 'title', label: 'العنوان', field: 'title', required: true, truncate: true, sortKey: 'أبجدياً' },
        { key: 'author', label: 'المؤلف', field: 'author', truncate: true },
        { key: 'status', label: 'الحالة', field: 'status', cell: 'status' },
        { key: 'shelf', label: 'رقم الرف', field: 'shelf_number', mono: true, hideBelow: 'lg' },
        { key: 'source', label: 'المكتبة المصدر', field: 'source_library', hideBelow: 'xl' },
        {
            key: 'created',
            label: 'أضيف في',
            field: 'created_at_human',
            cell: 'date',
            sortKey: 'الأحدث',
            sortInitial: 'desc',
        },
        { key: 'actions', label: 'الإجراءات', cell: 'actions', required: true },
    ],
    cards: {
        titleField: 'title',
        statusField: 'status',
        meta: [{ field: 'author', label: 'المؤلف', icon: '👤' }],
    },
};

const studioAudios: AssetTableConfig<StudioRow> = {
    key: 'studio-audios',
    title: 'الصوتيات',
    subtitle: 'تجزئة المسارات الصوتية وتوليد الشرائح وتفريغ النصوص.',
    icon: '🎙️',
    searchPlaceholder: 'ابحث بالعنوان أو المؤلف أو الرمز…',
    emptyTitle: 'لا توجد جلسات صوتية قيد التقطيع حالياً',
    columns: [
        { key: 'serial', label: 'التسلسل', field: 'serial', mono: true, width: 'w-24' },
        { key: 'title', label: 'العنوان', field: 'title', required: true, truncate: true, sortKey: 'أبجدياً' },
        { key: 'author', label: 'المؤلف', field: 'author', truncate: true },
        { key: 'duration', label: 'المدة', field: 'duration', mono: true, sortKey: 'المدة', sortInitial: 'desc' },
        { key: 'format', label: 'الصيغة', field: 'format' },
        { key: 'status', label: 'الحالة', field: 'status', cell: 'status' },
        {
            key: 'created',
            label: 'أضيف في',
            field: 'created_at_human',
            cell: 'date',
            sortKey: 'الأحدث',
            sortInitial: 'desc',
        },
        { key: 'actions', label: 'الإجراءات', cell: 'actions', required: true },
    ],
    cards: {
        titleField: 'title',
        statusField: 'status',
        meta: [
            { field: 'author', label: 'المؤلف', icon: '👤' },
            { field: 'duration', label: 'المدة', icon: '⏱️' },
        ],
    },
};

const studioVideos: AssetTableConfig<StudioRow> = {
    key: 'studio-videos',
    title: 'المرئيات',
    subtitle: 'تقسيم المحاضرات والندوات المصورة وربط الفصول التفاعلية.',
    icon: '🎬',
    searchPlaceholder: 'ابحث بالعنوان أو المؤلف أو الرمز…',
    emptyTitle: 'لا توجد تسجيلات مرئية قيد التقطيع حالياً',
    columns: [
        { key: 'serial', label: 'التسلسل', field: 'serial', mono: true, width: 'w-24' },
        { key: 'title', label: 'العنوان', field: 'title', required: true, truncate: true, sortKey: 'أبجدياً' },
        { key: 'author', label: 'المؤلف', field: 'author', truncate: true },
        { key: 'duration', label: 'المدة', field: 'duration', mono: true, sortKey: 'المدة', sortInitial: 'desc' },
        { key: 'format', label: 'الصيغة', field: 'format' },
        { key: 'status', label: 'الحالة', field: 'status', cell: 'status' },
        {
            key: 'created',
            label: 'أضيف في',
            field: 'created_at_human',
            cell: 'date',
            sortKey: 'الأحدث',
            sortInitial: 'desc',
        },
        { key: 'actions', label: 'الإجراءات', cell: 'actions', required: true },
    ],
    cards: {
        titleField: 'title',
        statusField: 'status',
        meta: [
            { field: 'author', label: 'المؤلف', icon: '👤' },
            { field: 'duration', label: 'المدة', icon: '⏱️' },
        ],
    },
};

const versions: AssetTableConfig<StudioRow> = {
    key: 'versions',
    title: 'الإصدارات',
    subtitle: 'مقارنة النسخ والمطابقة النصية وتتبع تاريخ التعديلات.',
    icon: '🗂️',
    static: true,
    clientSearch: true,
    searchPlaceholder: 'ابحث بالعنوان أو الجهة أو الناشر…',
    emptyTitle: 'لا توجد إصدارات أو نسخ مقارنة حالياً',
    clientFilters: [
        {
            key: 'versionable_type',
            label: 'نوع الجهة',
            field: 'versionable_type',
            placeholder: 'كل الجهات',
        },
    ],
    sortOptions: [titleAscending, titleDescending, editionDescending, publisherAscending],
    columns: [
        { key: 'title', label: 'العنوان', field: 'title', required: true, truncate: true, sortField: 'title' },
        {
            key: 'edition',
            label: 'الإصدار',
            field: 'edition_number',
            align: 'end',
            mono: true,
            sortField: 'edition_number',
        },
        { key: 'entity', label: 'الجهة', field: 'versionable_title', truncate: true, sortField: 'versionable_title' },
        { key: 'publisher', label: 'الناشر', field: 'publisher_name', sortField: 'publisher_name' },
        { key: 'format', label: 'الصيغة', field: 'format' },
        { key: 'size', label: 'الحجم', field: 'file_size_human', align: 'end' },
        { key: 'created', label: 'أنشئ في', field: 'created_at_human', cell: 'date' },
    ],
    cards: {
        titleField: 'title',
        meta: [
            { field: 'edition_number', label: 'الإصدار', icon: '🗂️', mono: true },
            { field: 'versionable_title', label: 'الجهة', icon: '📚' },
        ],
    },
};

export const studioConfigs: Record<StudioType, AssetTableConfig<StudioRow>> = {
    'studio-books': studioBooks,
    'studio-manuscripts': studioManuscripts,
    'studio-audios': studioAudios,
    'studio-videos': studioVideos,
    versions,
};
