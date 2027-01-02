// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

const mock = vi.hoisted(() => ({
    routerGet: vi.fn(),
    routerPost: vi.fn(),
    routerReload: vi.fn(),
    routerVisit: vi.fn(),
    confirmAction: vi.fn(),
    page: {
        url: '/admin/dashboard?page=1#books',
        props: {
            auth: {
                user: {
                    can: { curate_metadata: true } as Record<string, boolean>,
                },
            },
        },
    },
}));

vi.mock('@inertiajs/vue3', async () => {
    const { defineComponent, h } = await import('vue');

    const Link = defineComponent({
        name: 'Link',
        props: { href: { type: String, required: true } },
        setup(props, { slots, attrs }) {
            return () => h('a', { ...attrs, href: props.href }, slots.default?.());
        },
    });

    return {
        Link,
        usePage: () => mock.page,
        router: {
            get: mock.routerGet,
            post: mock.routerPost,
            reload: mock.routerReload,
            visit: mock.routerVisit,
        },
    };
});

vi.mock('../../../composables/confirmDialog', () => ({
    confirmAction: mock.confirmAction,
}));

import AssetTable from '../AssetTable.vue';

const META = { total: 1, per_page: 25, current_page: 1, last_page: 1, from: 1, to: 1 };
const FILTERS = { page: 1, per_page: 25, status: null, search: null, sort: null, direction: null, category: null };
const ROW = { id: 'book-1', title: 'كتاب البداية' };
const CARD_ROW = {
    id: 'book-1',
    title: 'كتاب البداية',
    status: 'published',
    author: 'مؤلف الكتاب',
    isbn: '978-1',
    description: 'وصف الكتاب',
    reader_url: '/books/book-1/reader',
    edit_url: '/books/book-1/edit',
    studio_url: '/studio/book/book-1',
};
const PUBLISHED_META = {
    published: { label: 'منشور', color: '#10b981', group: 'نشر', weight: 1 },
};

const config = {
    key: 'books',
    title: 'الكتب',
    columns: [
        { key: 'title', label: 'العنوان', field: 'title', required: true },
        { key: 'actions', label: 'الإجراءات', cell: 'actions', required: true },
    ],
    rowActions: [
        {
            key: 'attach',
            label: 'ضم إلى مجموعة أو سلسلة',
            icon: '📦',
            ability: 'curate_metadata',
        },
    ],
    attachEntityType: 'book',
    attachTargets: {
        collections: [{ id: 'collection-1', name: 'المجموعة الأولى' }],
        series: [{ id: 'series-1', name: 'السلسلة الأولى' }],
    },
};

const cardsConfig = {
    ...config,
    cards: {
        titleField: 'title',
        statusField: 'status',
        descriptionField: 'description',
        thumbnail: true,
        meta: [
            { field: 'author', label: 'المؤلف' },
            { field: 'isbn', label: 'ISBN', mono: true },
        ],
    },
    bulkActions: [
        {
            key: 'destroy',
            label: 'حذف المحدد',
            endpoint: '/books/bulk-destroy',
            ability: 'soft_delete',
            danger: true,
        },
    ],
};

interface StaticRow {
    id: string;
    name: string | null;
    count: number | null;
}

function staticRows(total = 30): StaticRow[] {
    return Array.from({ length: total }, (_, index) => ({
        id: `row-${index + 1}`,
        name: `عنصر ${String(index + 1).padStart(2, '0')}`,
        count: index + 1,
    }));
}

const staticSortOptions = [
    { label: 'الاسم (أ-ي)', sort: 'الاسم', direction: 'asc', field: 'name' },
    { label: 'الاسم (ي-أ)', sort: 'الاسم', direction: 'desc', field: 'name' },
    { label: 'العدد (تصاعدي)', sort: 'العدد', direction: 'asc', field: 'count' },
];

const staticConfig = {
    key: 'static-topics',
    title: 'الموضوعات',
    static: true,
    clientSearch: true,
    searchText: (row: StaticRow) => `${row.name ?? ''} ${row.count ?? ''}`,
    columns: [
        { key: 'name', label: 'الاسم', field: 'name', required: true, sortField: 'name' },
        { key: 'count', label: 'المصنفات', field: 'count', align: 'end', sortField: 'count' },
    ],
    sortOptions: staticSortOptions,
};

interface FilterRow {
    id: string;
    title: string;
    status: string | null;
    rank: number;
}

function filterRows(total = 60): FilterRow[] {
    return Array.from({ length: total }, (_, index) => {
        const number = index + 1;

        return {
            id: `filter-row-${number}`,
            title: `عنوان ${number}`,
            status: number % 2 === 0 ? 'published' : 'draft',
            rank: number,
        };
    });
}

const statusLabels: Record<string, string> = { published: 'منشور', draft: 'مسودة' };

const filterConfig = {
    key: 'static-filters',
    title: 'قائمة مفلترة',
    static: true,
    clientSearch: true,
    searchText: (row: FilterRow) => `${row.title} ${row.status ?? ''}`,
    columns: [
        { key: 'title', label: 'العنوان', field: 'title', required: true, sortField: 'title' },
        { key: 'status', label: 'الحالة', field: 'status' },
        { key: 'rank', label: 'الرقم', field: 'rank', align: 'end', sortField: 'rank' },
    ],
    clientFilters: [
        {
            key: 'status',
            label: 'الحالة',
            field: 'status',
            placeholder: 'كل الحالات',
            labelFor: (value: string) => statusLabels[value] ?? value,
        },
    ],
    sortOptions: [
        { label: 'العنوان (أ-ي)', sort: 'العنوان', direction: 'asc', field: 'title' },
        { label: 'العنوان (ي-أ)', sort: 'العنوان', direction: 'desc', field: 'title' },
        { label: 'الرقم (الأكبر أولاً)', sort: 'الرقم', direction: 'desc', field: 'rank' },
    ],
};

const serverSortConfig = {
    key: 'books',
    title: 'الكتب',
    columns: [
        { key: 'title', label: 'العنوان', field: 'title', required: true, sortKey: 'أبجدياً' },
        { key: 'serial', label: 'التسلسل', field: 'serial', mono: true, sortKey: 'الصفحات', sortInitial: 'desc' },
        { key: 'created', label: 'أضيف في', field: 'created_at_human', sortKey: 'الأحدث', sortInitial: 'desc' },
        { key: 'status', label: 'الحالة', field: 'status' },
        { key: 'actions', label: 'الإجراءات', cell: 'actions', required: true },
    ],
};

const otherStaticConfig = {
    ...staticConfig,
    key: 'static-other',
    title: 'قائمة أخرى',
};

const staticCardsConfig = {
    ...staticConfig,
    cards: {
        titleField: 'name',
        meta: [{ field: 'count', label: 'المصنفات' }],
    },
};

const clickableCategoriesConfig = {
    key: 'categories',
    title: 'التصنيفات',
    static: true,
    rowClickable: true,
    rowHref: (row: { show_url?: string | null }) => row.show_url ?? null,
    columns: [
        { key: 'name', label: 'الاسم', field: 'name', required: true },
        { key: 'actions', label: 'الإجراءات', cell: 'actions', required: true },
    ],
    cards: { titleField: 'name' },
};

const CATEGORY_ROW = {
    id: 'cat-1',
    name: 'التصنيف',
    show_url: '/categories/cat-1',
    edit_url: '/categories/cat-1/edit',
};

const wrappers: Array<{ unmount: () => void }> = [];

beforeEach(() => {
    localStorage.clear();
    mock.routerGet.mockClear();
    mock.routerPost.mockClear();
    mock.routerReload.mockClear();
    mock.routerVisit.mockClear();
    mock.confirmAction.mockReset();
    mock.confirmAction.mockResolvedValue(true);
    mock.page.props.auth.user.can = { curate_metadata: true, soft_delete: true };
});

afterEach(() => {
    while (wrappers.length > 0) wrappers.pop()?.unmount();
    localStorage.clear();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT';
});

function mountTable(overrides: { config?: unknown; asset?: unknown; filters?: unknown; statusMeta?: unknown } = {}) {
    const wrapper = mount(AssetTable, {
        props: {
            config: overrides.config ?? config,
            asset: overrides.asset ?? { data: [ROW], meta: META },
            filters: overrides.filters ?? FILTERS,
            stats: {},
            statusMeta: overrides.statusMeta ?? {},
            assetStatuses: { books: ['published'], manuscripts: [], audios: [], videos: [] },
        } as never,
    });
    wrappers.push(wrapper);

    return wrapper;
}

function mountStaticTable(rows: StaticRow[], options: { config?: unknown; asset?: StaticRow[] } = {}) {
    return mountTable({
        config: options.config ?? staticConfig,
        asset: options.asset ?? rows,
    });
}

const bodyRows = (wrapper: ReturnType<typeof mountTable>) => wrapper.findAll('tbody tr');

const firstCellTexts = (wrapper: ReturnType<typeof mountTable>) =>
    bodyRows(wrapper).map((row) => row.find('td').text());

const pager = (wrapper: ReturnType<typeof mountTable>) => wrapper.find('nav[aria-label="ترقيم الصفحات"]');

const normalizeText = (text: string) =>
    text
        .replace(/\s*–\s*/g, '–')
        .replace(/\s+/g, ' ')
        .trim();

const pagerSummary = (wrapper: ReturnType<typeof mountTable>) =>
    normalizeText(pager(wrapper).find('p[aria-live="polite"]').text());

const pagerPage = (wrapper: ReturnType<typeof mountTable>) =>
    normalizeText(pager(wrapper).find('p.tabular-nums').text());

const perPageSelect = (wrapper: ReturnType<typeof mountTable>) =>
    wrapper.find('select[aria-label="عدد الصفوف لكل صفحة"]');

function sortSelect(wrapper: ReturnType<typeof mountTable>) {
    const label = wrapper.findAll('label').find((candidate) => candidate.text().includes('الترتيب'));
    expect(label).toBeTruthy();

    return label!.find('select');
}

function filterSelect(wrapper: ReturnType<typeof mountTable>, labelText: string) {
    const label = wrapper
        .findAll('label')
        .find((candidate) => candidate.findAll('span').some((span) => span.text().trim() === labelText));
    expect(label, `filter ${labelText}`).toBeTruthy();

    return label!.find('select');
}

function filterOptions(select: ReturnType<typeof filterSelect>) {
    return select.findAll('option').map((option) => ({
        value: option.attributes('value') ?? '',
        label: option.text().trim(),
    }));
}

function headerCell(wrapper: ReturnType<typeof mountTable>, label: string) {
    const cell = wrapper.findAll('thead th').find((candidate) => candidate.text().includes(label));
    expect(cell, `header ${label}`).toBeTruthy();

    return cell!;
}

async function clickHeader(wrapper: ReturnType<typeof mountTable>, label: string): Promise<void> {
    const button = headerCell(wrapper, label).find('button');
    expect(button.exists(), `sort button ${label}`).toBe(true);

    await button.trigger('click');
    await nextTick();
}

async function clickPage(wrapper: ReturnType<typeof mountTable>, page: number): Promise<void> {
    const button = pager(wrapper)
        .findAll('button')
        .find((candidate) => candidate.text().trim() === String(page));
    expect(button).toBeTruthy();

    await button!.trigger('click');
    await nextTick();
}

async function searchFor(wrapper: ReturnType<typeof mountTable>, term: string): Promise<void> {
    const input = wrapper.find('input[role="searchbox"]');
    await input.setValue(term);
    await input.trigger('keydown.enter');
    await nextTick();
}

function viewModeButton(wrapper: ReturnType<typeof mountTable>, label: string) {
    return wrapper.findAll('button').find((button) => button.text().trim() === label);
}

async function switchToView(wrapper: ReturnType<typeof mountTable>, label: string): Promise<void> {
    const button = viewModeButton(wrapper, label);
    expect(button, `view-mode button ${label}`).toBeTruthy();
    await button!.trigger('click');
    await nextTick();
}

describe('AssetTable unified header card', () => {
    it('renders the title, header actions and toolbar controls inside one header card', () => {
        const wrapper = mountTable({
            config: { ...config, createUrl: '/books/create', createLabel: 'إضافة كتاب' },
        });
        const header = wrapper.find('section > header');

        expect(header.exists()).toBe(true);
        expect(header.text()).toContain('الكتب');
        expect(header.find('a[href="/books/create"]').text()).toContain('إضافة كتاب');
        expect(header.find('input[role="searchbox"]').exists()).toBe(true);
        expect(header.find('select[aria-label="عدد الصفوف لكل صفحة"]').exists()).toBe(true);
        expect(wrapper.findAll('input[role="searchbox"]')).toHaveLength(1);
    });
});

describe('AssetTable attach row action', () => {
    it('hides the attach button when the ability is denied', async () => {
        mock.page.props.auth.user.can = { curate_metadata: false };
        const wrapper = mountTable();
        await nextTick();

        expect(wrapper.find('[data-action="attach"]').exists()).toBe(false);
    });

    it('opens the attach modal for the clicked row with real destination options', async () => {
        const wrapper = mountTable();
        await nextTick();

        const button = wrapper.find('[data-action="attach"]');
        expect(button.exists()).toBe(true);
        await button.trigger('click');
        await nextTick();

        const dialog = wrapper.find('[role="dialog"]');
        expect(dialog.exists()).toBe(true);
        expect(dialog.text()).toContain('كتاب البداية');
        expect(dialog.find('#attach-target-id').text()).toContain('المجموعة الأولى');
    });

    it('reloads the table after a successful attach and closes the modal', async () => {
        document.cookie = 'XSRF-TOKEN=csrf%20token';
        const fetchMock = vi.fn().mockResolvedValueOnce({
            ok: true,
            status: 200,
            json: async () => ({
                success: true,
                collection_id: 'collection-1',
                entity_id: 'book-1',
                message: 'تمت إضافة العنصر إلى المجموعة بنجاح',
            }),
        } as unknown as Response);
        vi.stubGlobal('fetch', fetchMock);

        const wrapper = mountTable();
        await nextTick();
        await wrapper.find('[data-action="attach"]').trigger('click');
        await nextTick();

        await wrapper.find('#attach-target-id').setValue('collection-1');
        const submit = wrapper.findAll('button').find((button) => button.text().includes('تأكيد الضم'));
        expect(submit).toBeTruthy();
        await submit!.trigger('click');
        await flushPromises();

        expect(fetchMock).toHaveBeenCalledWith(
            '/collections/collection-1/entities',
            expect.objectContaining({
                method: 'POST',
                body: JSON.stringify({ entity_type: 'book', entity_id: 'book-1' }),
            }),
        );
        expect(mock.routerReload).toHaveBeenCalledTimes(1);
        expect(mock.routerReload).toHaveBeenCalledWith();
        expect(wrapper.find('[role="status"]').text()).toContain('تمت إضافة العنصر إلى المجموعة بنجاح');

        await wrapper.find('button[aria-label="إغلاق"]').trigger('click');
        await nextTick();
        expect(wrapper.find('[role="dialog"]').exists()).toBe(false);
    });
});

describe('AssetTable static local pagination and sorting', () => {
    it('paginates static rows locally with synthetic page metadata', async () => {
        const wrapper = mountStaticTable(staticRows(30));
        await nextTick();

        expect(bodyRows(wrapper)).toHaveLength(25);
        expect(perPageSelect(wrapper).exists()).toBe(true);
        expect(pagerSummary(wrapper)).toBe('عرض 1–25 من 30');
        expect(pagerPage(wrapper)).toBe('الصفحة 1 / 2');

        await clickPage(wrapper, 2);

        expect(bodyRows(wrapper)).toHaveLength(5);
        expect(firstCellTexts(wrapper)[0]).toBe('عنصر 26');
        expect(firstCellTexts(wrapper)[4]).toBe('عنصر 30');
        expect(pagerSummary(wrapper)).toBe('عرض 26–30 من 30');
        expect(pagerPage(wrapper)).toBe('الصفحة 2 / 2');
        expect(mock.routerGet).not.toHaveBeenCalled();
    });

    it('resets the local page to 1 when the page size changes', async () => {
        const wrapper = mountStaticTable(staticRows(30));
        await nextTick();

        await clickPage(wrapper, 2);
        await perPageSelect(wrapper).setValue('50');
        await nextTick();

        expect(bodyRows(wrapper)).toHaveLength(30);
        expect(pagerSummary(wrapper)).toBe('عرض 1–30 من 30');
        expect(pagerPage(wrapper)).toBe('الصفحة 1 / 1');
        expect((perPageSelect(wrapper).element as HTMLSelectElement).value).toBe('50');
        expect(mock.routerGet).not.toHaveBeenCalled();
    });

    it('filters static rows, resets the page to 1 and restores all rows when the search is cleared', async () => {
        const wrapper = mountStaticTable(staticRows(30));
        await nextTick();

        await clickPage(wrapper, 2);
        expect(bodyRows(wrapper)).toHaveLength(5);

        await searchFor(wrapper, 'عنصر 15');

        expect(bodyRows(wrapper)).toHaveLength(1);
        expect(firstCellTexts(wrapper)).toEqual(['عنصر 15']);
        expect(pagerSummary(wrapper)).toBe('عرض 1–1 من 1');
        expect(pagerPage(wrapper)).toBe('الصفحة 1 / 1');

        await wrapper.find('button[aria-label="مسح البحث"]').trigger('click');
        await nextTick();

        expect(bodyRows(wrapper)).toHaveLength(25);
        expect(pagerSummary(wrapper)).toBe('عرض 1–25 من 30');
        expect(pagerPage(wrapper)).toBe('الصفحة 1 / 2');
        expect(mock.routerGet).not.toHaveBeenCalled();
    });

    it('resets search, sort and page when clearing filters', async () => {
        const wrapper = mountStaticTable(staticRows(30));
        await nextTick();

        await sortSelect(wrapper).setValue('الاسم:desc');
        await nextTick();
        expect(firstCellTexts(wrapper)[0]).toBe('عنصر 30');

        await searchFor(wrapper, 'عنصر');
        await clickPage(wrapper, 2);
        expect(pagerPage(wrapper)).toBe('الصفحة 2 / 2');

        const clear = wrapper.findAll('button').find((button) => button.text().trim() === 'مسح الفلاتر');
        expect(clear).toBeTruthy();
        await clear!.trigger('click');
        await nextTick();

        expect((wrapper.find('input[role="searchbox"]').element as HTMLInputElement).value).toBe('');
        expect((sortSelect(wrapper).element as HTMLSelectElement).value).toBe('');
        expect(bodyRows(wrapper)).toHaveLength(25);
        expect(pagerSummary(wrapper)).toBe('عرض 1–25 من 30');
        expect(pagerPage(wrapper)).toBe('الصفحة 1 / 2');
        expect(firstCellTexts(wrapper)[0]).toBe('عنصر 01');
        expect(mock.routerGet).not.toHaveBeenCalled();
    });

    it('clamps the local page when the rows shrink', async () => {
        const wrapper = mountStaticTable(staticRows(30));
        await nextTick();

        await clickPage(wrapper, 2);
        expect(bodyRows(wrapper)).toHaveLength(5);

        await wrapper.setProps({ asset: staticRows(10) } as never);
        await nextTick();

        expect(bodyRows(wrapper)).toHaveLength(10);
        expect(pagerSummary(wrapper)).toBe('عرض 1–10 من 10');
        expect(pagerPage(wrapper)).toBe('الصفحة 1 / 1');

        await wrapper.setProps({ asset: staticRows(30) } as never);
        await nextTick();

        expect(bodyRows(wrapper)).toHaveLength(25);
        expect(pagerSummary(wrapper)).toBe('عرض 1–25 من 30');
        expect(pagerPage(wrapper)).toBe('الصفحة 1 / 2');
    });

    it('sorts locally by real fields with Arabic order, numeric order and empties last', async () => {
        const rows: StaticRow[] = [
            { id: 'row-b', name: 'بكر', count: 10 },
            { id: 'row-null-name', name: null, count: 2 },
            { id: 'row-a', name: 'أحمد', count: null },
        ];
        const wrapper = mountStaticTable(rows);
        await nextTick();

        await sortSelect(wrapper).setValue('الاسم:asc');
        await nextTick();
        expect(firstCellTexts(wrapper)).toEqual(['أحمد', 'بكر', '—']);
        expect((sortSelect(wrapper).element as HTMLSelectElement).value).toBe('الاسم:asc');

        await sortSelect(wrapper).setValue('الاسم:desc');
        await nextTick();
        expect(firstCellTexts(wrapper)).toEqual(['بكر', 'أحمد', '—']);

        await sortSelect(wrapper).setValue('العدد:asc');
        await nextTick();
        expect(firstCellTexts(wrapper)).toEqual(['—', 'بكر', 'أحمد']);
        expect(mock.routerGet).not.toHaveBeenCalled();
    });

    it('resets the local page to 1 when the sort changes', async () => {
        const wrapper = mountStaticTable(staticRows(30));
        await nextTick();

        await clickPage(wrapper, 2);
        expect(bodyRows(wrapper)).toHaveLength(5);

        await sortSelect(wrapper).setValue('الاسم:desc');
        await nextTick();

        expect(bodyRows(wrapper)).toHaveLength(25);
        expect(firstCellTexts(wrapper)[0]).toBe('عنصر 30');
        expect(pagerSummary(wrapper)).toBe('عرض 1–25 من 30');
        expect(pagerPage(wrapper)).toBe('الصفحة 1 / 2');
        expect(mock.routerGet).not.toHaveBeenCalled();
    });

    it('resets search, sort, page size and page when config.key changes', async () => {
        const wrapper = mountStaticTable(staticRows(60));
        await nextTick();

        await perPageSelect(wrapper).setValue('50');
        await nextTick();
        expect(bodyRows(wrapper)).toHaveLength(50);

        await clickPage(wrapper, 2);
        expect(bodyRows(wrapper)).toHaveLength(10);

        await searchFor(wrapper, 'عنصر');
        await sortSelect(wrapper).setValue('الاسم:desc');
        await nextTick();
        expect(firstCellTexts(wrapper)[0]).toBe('عنصر 60');

        await wrapper.setProps({ config: otherStaticConfig, asset: staticRows(30) } as never);
        await nextTick();

        expect((wrapper.find('input[role="searchbox"]').element as HTMLInputElement).value).toBe('');
        expect((sortSelect(wrapper).element as HTMLSelectElement).value).toBe('');
        expect((perPageSelect(wrapper).element as HTMLSelectElement).value).toBe('25');
        expect(bodyRows(wrapper)).toHaveLength(25);
        expect(pagerSummary(wrapper)).toBe('عرض 1–25 من 30');
        expect(pagerPage(wrapper)).toBe('الصفحة 1 / 2');
        expect(firstCellTexts(wrapper)[0]).toBe('عنصر 01');
        expect(mock.routerGet).not.toHaveBeenCalled();
    });

    it('never calls the router in static mode', async () => {
        const wrapper = mountStaticTable(staticRows(30));
        await nextTick();

        await clickPage(wrapper, 2);
        await perPageSelect(wrapper).setValue('50');
        await nextTick();
        await searchFor(wrapper, 'عنصر 15');
        await sortSelect(wrapper).setValue('الاسم:desc');
        await nextTick();
        await wrapper.find('button[aria-label="مسح البحث"]').trigger('click');
        await nextTick();

        expect(mock.routerGet).not.toHaveBeenCalled();
    });

    it('sorts from column headers asc then desc without navigating and syncs the sort select', async () => {
        const wrapper = mountStaticTable(staticRows(30));
        await nextTick();
        await clickPage(wrapper, 2);
        expect(pagerPage(wrapper)).toBe('الصفحة 2 / 2');

        expect(headerCell(wrapper, 'الاسم').attributes('aria-sort')).toBe('none');

        await clickHeader(wrapper, 'الاسم');

        expect(firstCellTexts(wrapper)[0]).toBe('عنصر 01');
        expect(pagerPage(wrapper)).toBe('الصفحة 1 / 2');
        expect(headerCell(wrapper, 'الاسم').attributes('aria-sort')).toBe('ascending');
        expect((sortSelect(wrapper).element as HTMLSelectElement).value).toBe('الاسم:asc');
        expect(mock.routerGet).not.toHaveBeenCalled();

        await clickHeader(wrapper, 'الاسم');

        expect(firstCellTexts(wrapper)[0]).toBe('عنصر 30');
        expect(headerCell(wrapper, 'الاسم').attributes('aria-sort')).toBe('descending');
        expect((sortSelect(wrapper).element as HTMLSelectElement).value).toBe('الاسم:desc');
        expect(mock.routerGet).not.toHaveBeenCalled();
    });
});

describe('AssetTable static local field filters', () => {
    it('derives filter options from real row values and reveals new unseen values', async () => {
        const rows: FilterRow[] = [
            { id: 'filter-1', title: 'أ', status: 'published', rank: 1 },
            { id: 'filter-2', title: 'ب', status: 'draft', rank: 2 },
            { id: 'filter-3', title: 'ج', status: null, rank: 3 },
        ];
        const wrapper = mountTable({ config: filterConfig, asset: rows });
        await nextTick();

        const options = filterOptions(filterSelect(wrapper, 'الحالة'));
        expect(options[0]).toEqual({ value: '', label: 'كل الحالات' });
        expect(options.slice(1)).toEqual(
            [
                { value: 'draft', label: 'مسودة' },
                { value: 'published', label: 'منشور' },
            ].sort((left, right) => left.label.localeCompare(right.label, 'ar')),
        );

        await wrapper.setProps({
            asset: [...rows, { id: 'filter-4', title: 'د', status: 'archived', rank: 4 }],
        } as never);
        await nextTick();

        expect(filterOptions(filterSelect(wrapper, 'الحالة'))).toContainEqual({
            value: 'archived',
            label: 'archived',
        });
    });

    it('filters rows locally, resets the page and marks the filter as active', async () => {
        const wrapper = mountTable({ config: filterConfig, asset: filterRows(60) });
        await nextTick();
        await clickPage(wrapper, 2);
        expect(pagerPage(wrapper)).toBe('الصفحة 2 / 3');

        await filterSelect(wrapper, 'الحالة').setValue('published');
        await nextTick();

        expect((filterSelect(wrapper, 'الحالة').element as HTMLSelectElement).value).toBe('published');
        expect(pagerPage(wrapper)).toBe('الصفحة 1 / 2');
        expect(pagerSummary(wrapper)).toBe('عرض 1–25 من 30');
        expect(bodyRows(wrapper)).toHaveLength(25);
        expect(firstCellTexts(wrapper)[0]).toBe('عنوان 2');
        expect(wrapper.findAll('button').some((button) => button.text().trim() === 'مسح الفلاتر')).toBe(true);
        expect(mock.routerGet).not.toHaveBeenCalled();
    });

    it('combines field filters with search, sort and local pagination', async () => {
        const wrapper = mountTable({ config: filterConfig, asset: filterRows(60) });
        await nextTick();

        await filterSelect(wrapper, 'الحالة').setValue('published');
        await nextTick();
        await searchFor(wrapper, 'عنوان 1');

        expect(bodyRows(wrapper)).toHaveLength(5);
        expect(firstCellTexts(wrapper)).toEqual(['عنوان 10', 'عنوان 12', 'عنوان 14', 'عنوان 16', 'عنوان 18']);
        expect(pagerSummary(wrapper)).toBe('عرض 1–5 من 5');

        await sortSelect(wrapper).setValue('الرقم:desc');
        await nextTick();

        expect(firstCellTexts(wrapper)).toEqual(['عنوان 18', 'عنوان 16', 'عنوان 14', 'عنوان 12', 'عنوان 10']);
        expect(pagerPage(wrapper)).toBe('الصفحة 1 / 1');
        expect(mock.routerGet).not.toHaveBeenCalled();
    });

    it('clears local search, field filters, sort and page in static mode', async () => {
        const wrapper = mountTable({ config: filterConfig, asset: filterRows(60) });
        await nextTick();

        await filterSelect(wrapper, 'الحالة').setValue('published');
        await nextTick();
        await searchFor(wrapper, 'عنوان 1');
        await sortSelect(wrapper).setValue('الرقم:desc');
        await nextTick();

        const clear = wrapper.findAll('button').find((button) => button.text().trim() === 'مسح الفلاتر');
        expect(clear).toBeTruthy();
        await clear!.trigger('click');
        await nextTick();

        expect((wrapper.find('input[role="searchbox"]').element as HTMLInputElement).value).toBe('');
        expect((filterSelect(wrapper, 'الحالة').element as HTMLSelectElement).value).toBe('');
        expect((sortSelect(wrapper).element as HTMLSelectElement).value).toBe('');
        expect(bodyRows(wrapper)).toHaveLength(25);
        expect(pagerSummary(wrapper)).toBe('عرض 1–25 من 60');
        expect(pagerPage(wrapper)).toBe('الصفحة 1 / 3');
        expect(firstCellTexts(wrapper)[0]).toBe('عنوان 1');
        expect(mock.routerGet).not.toHaveBeenCalled();
    });

    it('resets local field filters when config.key changes', async () => {
        const wrapper = mountTable({ config: filterConfig, asset: filterRows(60) });
        await nextTick();

        await filterSelect(wrapper, 'الحالة').setValue('published');
        await nextTick();
        expect(firstCellTexts(wrapper)[0]).toBe('عنوان 2');

        await wrapper.setProps({
            config: { ...filterConfig, key: 'static-filters-other' },
            asset: filterRows(30),
        } as never);
        await nextTick();

        expect((filterSelect(wrapper, 'الحالة').element as HTMLSelectElement).value).toBe('');
        expect(bodyRows(wrapper)).toHaveLength(25);
        expect(pagerSummary(wrapper)).toBe('عرض 1–25 من 30');
        expect(firstCellTexts(wrapper)[0]).toBe('عنوان 1');
        expect(mock.routerGet).not.toHaveBeenCalled();
    });

    it('keeps static columns without sortField non-sortable', async () => {
        const wrapper = mountTable({ config: filterConfig, asset: filterRows(4) });
        await nextTick();

        expect(headerCell(wrapper, 'الحالة').find('button').exists()).toBe(false);
        expect(headerCell(wrapper, 'الحالة').attributes('aria-sort')).toBeUndefined();
        expect(headerCell(wrapper, 'العنوان').find('button').exists()).toBe(true);
    });
});

describe('AssetTable server-paginated navigation', () => {
    it('keeps page and per-page changes on the query string', async () => {
        const meta = { total: 50, per_page: 25, current_page: 1, last_page: 2, from: 1, to: 25 };
        const wrapper = mountTable({ asset: { data: [ROW], meta } });
        await nextTick();

        await clickPage(wrapper, 2);
        expect(mock.routerGet).toHaveBeenLastCalledWith(
            '/admin/dashboard?page=2#books',
            {},
            { preserveState: true, preserveScroll: true, replace: true },
        );

        await perPageSelect(wrapper).setValue('50');
        await nextTick();
        expect(mock.routerGet).toHaveBeenLastCalledWith(
            '/admin/dashboard?page=1&per_page=50#books',
            {},
            { preserveState: true, preserveScroll: true, replace: true },
        );
        expect(mock.routerGet).toHaveBeenCalledTimes(2);
    });

    it('navigates from sortable headers with the backend label and sortInitial direction', async () => {
        const wrapper = mountTable({
            config: serverSortConfig,
            asset: { data: [{ ...ROW, serial: '1', status: 'published' }], meta: META },
        });
        await nextTick();

        expect(headerCell(wrapper, 'الحالة').find('button').exists()).toBe(false);
        expect(headerCell(wrapper, 'الإجراءات').find('button').exists()).toBe(false);

        await clickHeader(wrapper, 'العنوان');
        expect(mock.routerGet).toHaveBeenLastCalledWith(
            `/admin/dashboard?page=1&sort=${encodeURIComponent('أبجدياً')}&direction=asc#books`,
            {},
            { preserveState: true, preserveScroll: true, replace: true },
        );

        await wrapper.setProps({ filters: { ...FILTERS, sort: 'أبجدياً', direction: 'asc' } } as never);
        await nextTick();
        expect(headerCell(wrapper, 'العنوان').attributes('aria-sort')).toBe('ascending');

        await clickHeader(wrapper, 'العنوان');
        expect(mock.routerGet).toHaveBeenLastCalledWith(
            `/admin/dashboard?page=1&sort=${encodeURIComponent('أبجدياً')}&direction=desc#books`,
            {},
            { preserveState: true, preserveScroll: true, replace: true },
        );

        await clickHeader(wrapper, 'أضيف في');
        expect(mock.routerGet).toHaveBeenLastCalledWith(
            `/admin/dashboard?page=1&sort=${encodeURIComponent('الأحدث')}&direction=desc#books`,
            {},
            { preserveState: true, preserveScroll: true, replace: true },
        );

        await clickHeader(wrapper, 'التسلسل');
        expect(mock.routerGet).toHaveBeenLastCalledWith(
            `/admin/dashboard?page=1&sort=${encodeURIComponent('الصفحات')}&direction=desc#books`,
            {},
            { preserveState: true, preserveScroll: true, replace: true },
        );

        const callsBefore = mock.routerGet.mock.calls.length;
        await headerCell(wrapper, 'الحالة').trigger('click');
        await nextTick();
        expect(mock.routerGet).toHaveBeenCalledTimes(callsBefore);
    });
});

describe('AssetTable clickable rows', () => {
    it('navigates from clickable table rows and cards while ignoring nested controls', async () => {
        const wrapper = mountTable({ config: clickableCategoriesConfig, asset: { data: [CATEGORY_ROW], meta: META } });
        await nextTick();

        expect(wrapper.find('tbody a[href="/categories/cat-1"]').exists()).toBe(true);
        expect(wrapper.find('tbody a[href="/categories/cat-1/edit"]').exists()).toBe(true);

        await bodyRows(wrapper)[0].trigger('click');
        expect(mock.routerVisit).toHaveBeenCalledWith('/categories/cat-1');

        await wrapper.find('tbody a[href="/categories/cat-1"]').trigger('click');
        expect(mock.routerVisit).toHaveBeenCalledTimes(1);

        await switchToView(wrapper, 'بطاقات');

        await wrapper.find('[data-card-id="cat-1"]').trigger('click');
        expect(mock.routerVisit).toHaveBeenCalledTimes(2);
        expect(mock.routerVisit).toHaveBeenLastCalledWith('/categories/cat-1');

        await wrapper.find('[data-card-id="cat-1"] a[href="/categories/cat-1/edit"]').trigger('click');
        expect(mock.routerVisit).toHaveBeenCalledTimes(2);
    });

    it('requires a safe row href and rowClickable before navigating', async () => {
        const unsafe = mountTable({
            config: {
                ...clickableCategoriesConfig,
                rowHref: () => 'javascript:alert(1)',
            },
            asset: { data: [CATEGORY_ROW], meta: META },
        });
        await nextTick();
        await bodyRows(unsafe)[0].trigger('click');
        expect(mock.routerVisit).not.toHaveBeenCalled();

        const disabled = mountTable({
            config: { ...clickableCategoriesConfig, rowClickable: false },
            asset: { data: [CATEGORY_ROW], meta: META },
        });
        await nextTick();
        await bodyRows(disabled)[0].trigger('click');
        expect(mock.routerVisit).not.toHaveBeenCalled();
    });
});

describe('AssetTable row actions', () => {
    it('renders table row links as accessible reference icons', async () => {
        const wrapper = mountTable({ config: cardsConfig, asset: { data: [CARD_ROW], meta: META } });
        await nextTick();

        const reader = wrapper.find('tbody a[href="/books/book-1/reader"]');
        expect(reader.exists()).toBe(true);
        expect(reader.text()).toBe('📖');
        expect(reader.attributes('aria-label')).toBe('قراءة');
        expect(reader.attributes('title')).toBe('قراءة');

        const edit = wrapper.find('tbody a[href="/books/book-1/edit"]');
        expect(edit.text()).toBe('⚙️');
        expect(edit.attributes('aria-label')).toBe('تعديل');

        const studio = wrapper.find('tbody a[href="/studio/book/book-1"]');
        expect(studio.text()).toBe('✍️');
        expect(studio.attributes('aria-label')).toBe('الاستوديو');
    });
});

describe('AssetTable cards view mode', () => {
    it('shows the view toggle only when the config defines cards', async () => {
        const withoutCards = mountTable();
        await nextTick();
        expect(withoutCards.find('[role="group"][aria-label="طريقة العرض"]').exists()).toBe(false);

        const withCards = mountTable({ config: cardsConfig, asset: { data: [CARD_ROW], meta: META } });
        await nextTick();
        expect(withCards.find('[role="group"][aria-label="طريقة العرض"]').exists()).toBe(true);
    });

    it('switches from the table to cards and back', async () => {
        const wrapper = mountTable({
            config: cardsConfig,
            asset: { data: [CARD_ROW], meta: META },
            statusMeta: PUBLISHED_META,
        });
        await nextTick();

        expect(wrapper.find('table').exists()).toBe(true);
        expect(wrapper.findAll('[data-card-id]')).toHaveLength(0);

        await switchToView(wrapper, 'بطاقات');

        expect(wrapper.find('table').exists()).toBe(false);
        expect(wrapper.findAll('[data-card-id]')).toHaveLength(1);
        const card = wrapper.find('[data-card-id="book-1"]');
        expect(card.text()).toContain('كتاب البداية');
        expect(card.text()).toContain('منشور');
        expect(card.text()).toContain('وصف الكتاب');
        expect(card.find('a[href="/books/book-1/reader"]').exists()).toBe(true);

        await switchToView(wrapper, 'جدول');

        expect(wrapper.find('table').exists()).toBe(true);
        expect(wrapper.findAll('[data-card-id]')).toHaveLength(0);
    });

    it('keeps static local search, sorting and pagination working in cards mode', async () => {
        const wrapper = mountStaticTable(staticRows(30), { config: staticCardsConfig });
        await nextTick();
        await switchToView(wrapper, 'بطاقات');

        expect(wrapper.findAll('[data-card-id]')).toHaveLength(25);
        expect(wrapper.find('[data-card-id="row-1"]').text()).toContain('عنصر 01');

        await clickPage(wrapper, 2);

        expect(wrapper.findAll('[data-card-id]')).toHaveLength(5);
        expect(wrapper.find('[data-card-id="row-26"]').text()).toContain('عنصر 26');
        expect(pagerSummary(wrapper)).toBe('عرض 26–30 من 30');

        await searchFor(wrapper, 'عنصر 15');

        expect(wrapper.findAll('[data-card-id]')).toHaveLength(1);
        expect(wrapper.find('[data-card-id="row-15"]').exists()).toBe(true);
        expect(pagerSummary(wrapper)).toBe('عرض 1–1 من 1');

        await wrapper.find('button[aria-label="مسح البحث"]').trigger('click');
        await nextTick();
        await sortSelect(wrapper).setValue('الاسم:desc');
        await nextTick();

        expect(wrapper.find('[data-card-id="row-30"]').exists()).toBe(true);
        expect(mock.routerGet).not.toHaveBeenCalled();
    });

    it('keeps server filters and pagination navigation working in cards mode', async () => {
        const meta = { total: 50, per_page: 25, current_page: 1, last_page: 2, from: 1, to: 25 };
        const wrapper = mountTable({
            config: cardsConfig,
            asset: { data: [CARD_ROW], meta },
            statusMeta: PUBLISHED_META,
        });
        await nextTick();
        await switchToView(wrapper, 'بطاقات');

        const published = wrapper.findAll('button').find((button) => button.text().trim() === 'منشور');
        expect(published).toBeTruthy();
        await published!.trigger('click');
        await nextTick();
        expect(mock.routerGet).toHaveBeenLastCalledWith(
            '/admin/dashboard?page=1&status=published#books',
            {},
            { preserveState: true, preserveScroll: true, replace: true },
        );

        await clickPage(wrapper, 2);
        expect(mock.routerGet).toHaveBeenLastCalledWith(
            '/admin/dashboard?page=2#books',
            {},
            { preserveState: true, preserveScroll: true, replace: true },
        );

        await perPageSelect(wrapper).setValue('50');
        await nextTick();
        expect(mock.routerGet).toHaveBeenLastCalledWith(
            '/admin/dashboard?page=1&per_page=50#books',
            {},
            { preserveState: true, preserveScroll: true, replace: true },
        );
    });

    it('resets to table mode when the asset key changes', async () => {
        const wrapper = mountTable({ config: cardsConfig, asset: { data: [CARD_ROW], meta: META } });
        await nextTick();
        await switchToView(wrapper, 'بطاقات');
        expect(wrapper.findAll('[data-card-id]')).toHaveLength(1);

        await wrapper.setProps({
            config: { ...cardsConfig, key: 'manuscripts' },
            asset: { data: [{ ...CARD_ROW, id: 'manuscript-1', title: 'مخطوطة' }], meta: META },
        } as never);
        await nextTick();

        expect(wrapper.find('table').exists()).toBe(true);
        expect(wrapper.findAll('[data-card-id]')).toHaveLength(0);
        expect(viewModeButton(wrapper, 'جدول')!.attributes('aria-pressed')).toBe('true');
    });

    it('keeps bulk selection shared between cards and table modes', async () => {
        mock.page.props.auth.user.can = { curate_metadata: true, soft_delete: true };
        const wrapper = mountTable({ config: cardsConfig, asset: { data: [CARD_ROW], meta: META } });
        await nextTick();
        await switchToView(wrapper, 'بطاقات');

        const checkbox = wrapper.find('input[aria-label="تحديد الصف book-1"]');
        expect(checkbox.exists()).toBe(true);
        await checkbox.setValue(true);
        await nextTick();

        expect(wrapper.find('[role="toolbar"][aria-label="إجراءات جماعية على الصفوف المحددة"]').exists()).toBe(true);
        expect(wrapper.text()).toContain('1 محدد');

        await switchToView(wrapper, 'جدول');
        expect((wrapper.find('input[aria-label="تحديد الصف book-1"]').element as HTMLInputElement).checked).toBe(true);

        await switchToView(wrapper, 'بطاقات');
        expect((wrapper.find('input[aria-label="تحديد الصف book-1"]').element as HTMLInputElement).checked).toBe(true);

        const destroy = wrapper.findAll('button').find((button) => button.text().trim() === 'حذف المحدد');
        expect(destroy).toBeTruthy();
        await destroy!.trigger('click');
        await flushPromises();

        expect(mock.confirmAction).toHaveBeenCalledWith({
            title: 'تأكيد الحذف',
            message: 'هل تريد تنفيذ «حذف المحدد» على 1 عنصر محدد؟',
            confirmLabel: 'حذف',
            cancelLabel: 'إلغاء',
        });
        expect(mock.routerPost).toHaveBeenCalledWith(
            '/books/bulk-destroy',
            { ids: ['book-1'] },
            expect.objectContaining({ preserveScroll: true }),
        );
    });

    it('opens the attach modal from a card row action', async () => {
        const wrapper = mountTable({ config: cardsConfig, asset: { data: [CARD_ROW], meta: META } });
        await nextTick();
        await switchToView(wrapper, 'بطاقات');

        const attach = wrapper.find('[data-action="attach"]');
        expect(attach.exists()).toBe(true);
        await attach.trigger('click');
        await nextTick();

        const dialog = wrapper.find('[role="dialog"]');
        expect(dialog.exists()).toBe(true);
        expect(dialog.text()).toContain('كتاب البداية');
    });
});

describe('AssetTable column selection persistence', () => {
    async function setColumnVisibility(wrapper: ReturnType<typeof mountTable>, label: string, checked: boolean) {
        const pickerButton = wrapper.findAll('button').find((button) => button.text().includes('الأعمدة'));
        expect(pickerButton).toBeTruthy();
        await pickerButton!.trigger('click');
        await nextTick();

        const option = wrapper
            .findAll('label')
            .find((candidate) => candidate.text().includes(label) && candidate.find('input[type="checkbox"]').exists());
        expect(option, `column ${label}`).toBeTruthy();
        await option!.find('input[type="checkbox"]').setValue(checked);
        await nextTick();
    }

    const hasHeader = (wrapper: ReturnType<typeof mountTable>, label: string) =>
        wrapper.findAll('thead th').some((cell) => cell.text().includes(label));

    it('restores the chosen columns after the table is remounted', async () => {
        const first = mountTable({
            config: serverSortConfig,
            asset: { data: [{ ...ROW, serial: '1', status: 'published' }], meta: META },
        });
        await nextTick();
        expect(hasHeader(first, 'الحالة')).toBe(true);

        await setColumnVisibility(first, 'الحالة', false);
        expect(hasHeader(first, 'الحالة')).toBe(false);
        expect(hasHeader(first, 'العنوان')).toBe(true);

        const saved = JSON.parse(localStorage.getItem('adminCockpitColumns.books') ?? '[]');
        expect(saved).not.toContain('status');
        expect(saved).toContain('actions');
        first.unmount();

        const reloaded = mountTable({
            config: serverSortConfig,
            asset: { data: [{ ...ROW, serial: '1', status: 'published' }], meta: META },
        });
        await nextTick();
        expect(hasHeader(reloaded, 'الحالة')).toBe(false);
        expect(hasHeader(reloaded, 'العنوان')).toBe(true);
        expect(hasHeader(reloaded, 'التسلسل')).toBe(true);
    });

    it('keeps a separate selection per asset key and restores it when switching back', async () => {
        const booksConfig = serverSortConfig;
        const manuscriptsConfig = { ...serverSortConfig, key: 'manuscripts' };
        const wrapper = mountTable({
            config: booksConfig,
            asset: { data: [{ ...ROW, serial: '1', status: 'published' }], meta: META },
        });
        await nextTick();

        await setColumnVisibility(wrapper, 'الحالة', false);
        expect(hasHeader(wrapper, 'الحالة')).toBe(false);

        await wrapper.setProps({ config: manuscriptsConfig } as never);
        await nextTick();
        expect(hasHeader(wrapper, 'الحالة')).toBe(true);
        expect(localStorage.getItem('adminCockpitColumns.manuscripts')).toBeNull();

        await setColumnVisibility(wrapper, 'التسلسل', false);
        expect(hasHeader(wrapper, 'التسلسل')).toBe(false);

        await wrapper.setProps({ config: booksConfig } as never);
        await nextTick();
        expect(hasHeader(wrapper, 'الحالة')).toBe(false);
        expect(hasHeader(wrapper, 'التسلسل')).toBe(true);
    });

    it('always includes required columns and falls back to defaults for invalid or stale storage', async () => {
        localStorage.setItem('adminCockpitColumns.books', JSON.stringify(['title']));

        const required = mountTable({
            config: serverSortConfig,
            asset: { data: [{ ...ROW, serial: '1', status: 'published' }], meta: META },
        });
        await nextTick();
        expect(hasHeader(required, 'العنوان')).toBe(true);
        expect(hasHeader(required, 'الإجراءات')).toBe(true);
        expect(hasHeader(required, 'الحالة')).toBe(false);
        required.unmount();

        localStorage.setItem('adminCockpitColumns.books', '{invalid json');
        const corrupt = mountTable({
            config: serverSortConfig,
            asset: { data: [{ ...ROW, serial: '1', status: 'published' }], meta: META },
        });
        await nextTick();
        expect(hasHeader(corrupt, 'الحالة')).toBe(true);
        expect(hasHeader(corrupt, 'التسلسل')).toBe(true);
        corrupt.unmount();

        localStorage.setItem('adminCockpitColumns.books', JSON.stringify(['removed-column']));
        const stale = mountTable({
            config: serverSortConfig,
            asset: { data: [{ ...ROW, serial: '1', status: 'published' }], meta: META },
        });
        await nextTick();
        expect(hasHeader(stale, 'الحالة')).toBe(true);
        expect(hasHeader(stale, 'العنوان')).toBe(true);
    });
});
