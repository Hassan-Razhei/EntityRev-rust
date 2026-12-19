import type { AssetTableConfig, RowAction, SortOption } from '../../../composables/tableContracts';
import type { AudioRow, BookRow, ManuscriptRow, VideoRow } from '../../../composables/useAdminCockpit';

// ─── Library sector ───────────────────────────────────────────────────────
// One config per library asset. Every `field` is a real row field
// (useAdminCockpit.ts) and every sort label is the exact backend whitelist
// term (the order_by_cockpit_sort! arms in src/actions/dashboard/cockpit.rs).

const newestFirst: SortOption = { label: 'الأحدث', sort: 'الأحدث', direction: 'desc' };
const oldestFirst: SortOption = { label: 'الأقدم', sort: 'الأقدم', direction: 'asc' };
const alphabetical: SortOption = { label: 'أبجدياً', sort: 'أبجدياً', direction: 'asc' };

const attachAction: RowAction = {
    key: 'attach',
    label: 'ضم إلى مجموعة أو سلسلة',
    icon: '📦',
    ability: 'curate_metadata',
};

const books: AssetTableConfig<BookRow> = {
    key: 'books',
    title: 'الكتب',
    subtitle: 'إدارة الأوعية الببليوغرافية وبياناتها الوصفية',
    createLabel: 'إضافة كتاب',
    columns: [
        { key: 'cover', label: 'الغلاف', field: 'title', cell: 'thumbnail', width: 'w-14' },
        {
            key: 'serial',
            label: 'التسلسل',
            field: 'serial',
            mono: true,
            width: 'w-24',
            sortKey: 'الصفحات',
            sortInitial: 'desc',
        },
        { key: 'title', label: 'العنوان', field: 'title', required: true, truncate: true, sortKey: 'أبجدياً' },
        { key: 'author', label: 'المؤلف', field: 'author', truncate: true },
        { key: 'isbn', label: 'ISBN', field: 'isbn', mono: true, hideBelow: 'lg' },
        { key: 'status', label: 'الحالة', field: 'status', cell: 'status' },
        {
            key: 'created',
            label: 'أضيف في',
            field: 'created_at_human',
            cell: 'date',
            hideBelow: 'md',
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
            { field: 'isbn', label: 'ISBN', icon: '🔗', mono: true },
        ],
    },
    sortOptions: [newestFirst, oldestFirst, alphabetical, { label: 'الصفحات', sort: 'الصفحات', direction: 'desc' }],
    searchPlaceholder: 'ابحث بالعنوان أو المؤلف أو ISBN…',
    emptyTitle: 'لا توجد كتب بعد',
    emptyDescription: 'أضف أول كتاب إلى المكتبة ليظهر هنا.',
    rowActions: [attachAction],
    attachEntityType: 'book',
};

const manuscripts: AssetTableConfig<ManuscriptRow> = {
    key: 'manuscripts',
    title: 'المخطوطات',
    subtitle: 'خزانة المخطوطات النادرة وبيانات النسخ',
    createLabel: 'إضافة مخطوطة',
    columns: [
        { key: 'serial', label: 'التسلسل', field: 'serial', mono: true, width: 'w-24' },
        { key: 'title', label: 'العنوان', field: 'title', required: true, truncate: true, sortKey: 'أبجدياً' },
        { key: 'author', label: 'المؤلف', field: 'author', truncate: true, hideBelow: 'md' },
        { key: 'century', label: 'القرن', field: 'century', hideBelow: 'lg' },
        { key: 'dimensions', label: 'الأبعاد', field: 'dimensions', hideBelow: 'xl' },
        { key: 'shelf_number', label: 'رقم الحفظ', field: 'shelf_number', mono: true, hideBelow: 'lg' },
        { key: 'source_library', label: 'المصدر', field: 'source_library', truncate: true, hideBelow: 'xl' },
        { key: 'status', label: 'الحالة', field: 'status', cell: 'status' },
        {
            key: 'created',
            label: 'أضيف في',
            field: 'created_at_human',
            cell: 'date',
            hideBelow: 'md',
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
            { field: 'code', label: 'الرمز', icon: '🔗', mono: true },
        ],
    },
    sortOptions: [newestFirst, oldestFirst, alphabetical, { label: 'الأجزاء', sort: 'الأجزاء', direction: 'desc' }],
    searchPlaceholder: 'ابحث بالعنوان أو الناسخ أو الرقم المفهرس…',
    emptyTitle: 'لا توجد مخطوطات بعد',
    emptyDescription: 'أضف أول مخطوطة إلى الخزانة ليظهر هنا.',
    rowActions: [attachAction],
    attachEntityType: 'manuscript',
};

const audios: AssetTableConfig<AudioRow> = {
    key: 'audios',
    title: 'الصوتيات',
    subtitle: 'التسجيلات الصوتية وبيانات جودتها',
    createLabel: 'إضافة تسجيل صوتي',
    columns: [
        { key: 'serial', label: 'التسلسل', field: 'serial', mono: true, width: 'w-24' },
        { key: 'title', label: 'العنوان', field: 'title', required: true, truncate: true, sortKey: 'أبجدياً' },
        { key: 'author', label: 'المؤلف', field: 'author', truncate: true, hideBelow: 'md' },
        { key: 'duration', label: 'المدة', field: 'duration', mono: true, sortKey: 'المدة', sortInitial: 'desc' },
        { key: 'format', label: 'الصيغة', field: 'format', mono: true, hideBelow: 'lg' },
        { key: 'bitrate', label: 'الجودة', field: 'bitrate', mono: true, hideBelow: 'xl' },
        { key: 'file_size', label: 'الحجم', field: 'file_size', mono: true, hideBelow: 'lg' },
        { key: 'status', label: 'الحالة', field: 'status', cell: 'status' },
        {
            key: 'created',
            label: 'أضيف في',
            field: 'created_at_human',
            cell: 'date',
            hideBelow: 'md',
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
    sortOptions: [newestFirst, oldestFirst, alphabetical, { label: 'المدة', sort: 'المدة', direction: 'desc' }],
    searchPlaceholder: 'ابحث بالعنوان أو الرمز…',
    emptyTitle: 'لا توجد تسجيلات صوتية بعد',
    emptyDescription: 'أضف أول تسجيل صوتي إلى المكتبة ليظهر هنا.',
    rowActions: [attachAction],
    attachEntityType: 'audio',
};

const videos: AssetTableConfig<VideoRow> = {
    key: 'videos',
    title: 'المرئيات',
    subtitle: 'المرئيات والندوات المصورة',
    createLabel: 'إضافة تسجيل مرئي',
    columns: [
        { key: 'serial', label: 'التسلسل', field: 'serial', mono: true, width: 'w-24' },
        { key: 'title', label: 'العنوان', field: 'title', required: true, truncate: true, sortKey: 'أبجدياً' },
        { key: 'author', label: 'المؤلف', field: 'author', truncate: true, hideBelow: 'md' },
        { key: 'duration', label: 'المدة', field: 'duration', mono: true, sortKey: 'المدة', sortInitial: 'desc' },
        { key: 'format', label: 'الصيغة', field: 'format', mono: true, hideBelow: 'lg' },
        { key: 'file_size', label: 'الحجم', field: 'file_size', mono: true, hideBelow: 'lg' },
        { key: 'status', label: 'الحالة', field: 'status', cell: 'status' },
        {
            key: 'created',
            label: 'أضيف في',
            field: 'created_at_human',
            cell: 'date',
            hideBelow: 'md',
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
    sortOptions: [newestFirst, oldestFirst, alphabetical, { label: 'المدة', sort: 'المدة', direction: 'desc' }],
    searchPlaceholder: 'ابحث بالعنوان أو الرمز…',
    emptyTitle: 'لا توجد تسجيلات مرئية بعد',
    emptyDescription: 'أضف أول تسجيل مرئي إلى المكتبة ليظهر هنا.',
    rowActions: [attachAction],
    attachEntityType: 'video',
};

export const libraryConfigs = { books, manuscripts, audios, videos };
