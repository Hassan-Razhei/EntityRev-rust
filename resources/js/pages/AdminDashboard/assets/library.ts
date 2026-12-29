import { dbColumns, type AssetTableConfig, type RowAction, type SortOption } from '../../../composables/tableContracts';
import type { AudioRow, BookRow, ManuscriptRow, VideoRow } from '../../../composables/useAdminCockpit';
import { audioColumnSpecs, bookColumnSpecs, manuscriptColumnSpecs, videoColumnSpecs } from './dbColumns';

// ─── Library sector ───────────────────────────────────────────────────────
// One config per library asset. Every `field` is a real row field
// (useAdminCockpit.ts) and every sort label is the exact backend whitelist
// term (the order_by_cockpit_sort! arms in src/actions/dashboard/cockpit.rs).

const newestFirst: SortOption = { label: 'الأحدث', sort: 'الأحدث', direction: 'desc' };
const oldestFirst: SortOption = { label: 'الأقدم', sort: 'الأقدم', direction: 'asc' };
const alphabetical: SortOption = { label: 'أبجدياً', sort: 'أبجدياً', direction: 'asc' };
const manuscriptCopySymbol: SortOption = { label: 'رمز النسخة', sort: 'رمز النسخة', direction: 'asc' };
const recordingCopySymbol: SortOption = { label: 'رمز التسجيل', sort: 'رمز التسجيل', direction: 'asc' };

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
        ...dbColumns<BookRow>(bookColumnSpecs),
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
        ...dbColumns<ManuscriptRow>(manuscriptColumnSpecs),
        { key: 'actions', label: 'الإجراءات', cell: 'actions', required: true },
    ],
    cards: {
        titleField: 'title',
        statusField: 'status',
        meta: [
            { field: 'author', label: 'المؤلف', icon: '👤' },
            { field: 'work_code', label: 'رمز المصنف', icon: '🔗', mono: true },
            { field: 'copy_symbol', label: 'رمز النسخة', icon: '🏷️' },
        ],
    },
    sortOptions: [
        newestFirst,
        oldestFirst,
        alphabetical,
        { label: 'الأجزاء', sort: 'الأجزاء', direction: 'desc' },
        manuscriptCopySymbol,
    ],
    searchPlaceholder: 'ابحث بالعنوان أو الناسخ أو الرقم المفهرس أو رمز المصنف…',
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
        ...dbColumns<AudioRow>(audioColumnSpecs),
        { key: 'actions', label: 'الإجراءات', cell: 'actions', required: true },
    ],
    cards: {
        titleField: 'title',
        statusField: 'status',
        meta: [
            { field: 'author', label: 'المؤلف', icon: '👤' },
            { field: 'duration', label: 'المدة', icon: '⏱️' },
            { field: 'copy_symbol', label: 'رمز التسجيل', icon: '🏷️' },
        ],
    },
    sortOptions: [
        newestFirst,
        oldestFirst,
        alphabetical,
        { label: 'المدة', sort: 'المدة', direction: 'desc' },
        recordingCopySymbol,
    ],
    searchPlaceholder: 'ابحث بالعنوان أو رمز الحدث…',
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
        ...dbColumns<VideoRow>(videoColumnSpecs),
        { key: 'actions', label: 'الإجراءات', cell: 'actions', required: true },
    ],
    cards: {
        titleField: 'title',
        statusField: 'status',
        meta: [
            { field: 'author', label: 'المؤلف', icon: '👤' },
            { field: 'duration', label: 'المدة', icon: '⏱️' },
            { field: 'copy_symbol', label: 'رمز التسجيل', icon: '🏷️' },
        ],
    },
    sortOptions: [
        newestFirst,
        oldestFirst,
        alphabetical,
        { label: 'المدة', sort: 'المدة', direction: 'desc' },
        recordingCopySymbol,
    ],
    searchPlaceholder: 'ابحث بالعنوان أو رمز الحدث…',
    emptyTitle: 'لا توجد تسجيلات مرئية بعد',
    emptyDescription: 'أضف أول تسجيل مرئي إلى المكتبة ليظهر هنا.',
    rowActions: [attachAction],
    attachEntityType: 'video',
};

export const libraryConfigs = { books, manuscripts, audios, videos };
