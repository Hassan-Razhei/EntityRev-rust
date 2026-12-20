import { dbColumns, type AssetTableConfig, type SortOption } from '../../../composables/tableContracts';
import type { StudioRow, StudioType } from '../../../composables/useAdminCockpit';
import {
    audioColumnSpecs,
    bookColumnSpecs,
    manuscriptColumnSpecs,
    versionColumnSpecs,
    videoColumnSpecs,
} from './dbColumns';

// ─── Studio sector ───────────────────────────────────────────────────────
// The manuscript, audio and video queues are paginated studio assets backed
// by the cockpit page; the book queue and the version ledger arrive as plain
// arrays and are searched, sorted and paginated client-side. Every `field` is
// a real row field (useAdminCockpit.ts) and the shared AssetTable reads the
// rest from here.

const titleAscending: SortOption = { label: 'أبجدياً (أ-ي)', sort: 'أبجدياً', direction: 'asc', field: 'title' };
const titleDescending: SortOption = { label: 'أبجدياً (ي-أ)', sort: 'أبجدياً', direction: 'desc', field: 'title' };
const authorAscending: SortOption = { label: 'المؤلف (أ-ي)', sort: 'المؤلف', direction: 'asc', field: 'author' };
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
    subtitle: 'متابعة مسار التحرير والمقابلة وآخر عقدة محررة في المصنفات النشطة.',
    icon: '✍️',
    static: true,
    clientSearch: true,
    searchPlaceholder: 'ابحث بالعنوان أو المؤلف أو المحرر…',
    emptyTitle: 'لا توجد كتب قيد التحرير حالياً',
    sortOptions: [titleAscending, titleDescending, authorAscending],
    columns: [
        ...dbColumns<StudioRow>(bookColumnSpecs),
        { key: 'current_node', label: 'العقدة الحالية', field: 'current_node', truncate: true, class: 'max-w-64' },
        { key: 'editor_name', label: 'آخر محرر', field: 'editor_name' },
        { key: 'updated_at_human', label: 'آخر تحديث', field: 'updated_at_human', cell: 'date' },
        { key: 'actions', label: 'الإجراءات', cell: 'actions', required: true },
    ],
    cards: {
        titleField: 'title',
        meta: [
            { field: 'current_node', label: 'العقدة الحالية', icon: '📍' },
            { field: 'editor_name', label: 'آخر محرر', icon: '✍️' },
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
        ...dbColumns<StudioRow>(manuscriptColumnSpecs),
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
        ...dbColumns<StudioRow>(audioColumnSpecs),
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
        ...dbColumns<StudioRow>(videoColumnSpecs),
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
        ...dbColumns<StudioRow>(versionColumnSpecs),
        {
            key: 'versionable_title',
            label: 'عنوان الأصل',
            field: 'versionable_title',
            sortField: 'versionable_title',
            truncate: true,
            class: 'max-w-64',
        },
        { key: 'publisher_name', label: 'اسم الناشر', field: 'publisher_name', sortField: 'publisher_name' },
        { key: 'file_size_human', label: 'الحجم (مقروء)', field: 'file_size_human', align: 'end' },
        { key: 'created_at_human', label: 'أنشئ منذ', field: 'created_at_human', cell: 'date' },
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
