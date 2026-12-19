// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

const mock = vi.hoisted(() => ({
    routerGet: vi.fn(),
    routerPost: vi.fn(),
    routerReload: vi.fn(),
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
        },
    };
});

import AssetTable from '../AssetTable.vue';

const META = { total: 1, per_page: 25, current_page: 1, last_page: 1, from: 1, to: 1 };
const FILTERS = { page: 1, per_page: 25, status: null, search: null, sort: null, direction: null, category: null };
const ROW = { id: 'book-1', title: 'كتاب البداية' };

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
        { key: 'name', label: 'الاسم', field: 'name', required: true },
        { key: 'count', label: 'المصنفات', field: 'count', align: 'end' },
    ],
    sortOptions: staticSortOptions,
};

const otherStaticConfig = {
    ...staticConfig,
    key: 'static-other',
    title: 'قائمة أخرى',
};

const wrappers: Array<{ unmount: () => void }> = [];

beforeEach(() => {
    mock.routerGet.mockClear();
    mock.routerPost.mockClear();
    mock.routerReload.mockClear();
    mock.page.props.auth.user.can = { curate_metadata: true };
});

afterEach(() => {
    while (wrappers.length > 0) wrappers.pop()?.unmount();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT';
});

function mountTable(overrides: { config?: unknown; asset?: unknown; filters?: unknown } = {}) {
    const wrapper = mount(AssetTable, {
        props: {
            config: overrides.config ?? config,
            asset: overrides.asset ?? { data: [ROW], meta: META },
            filters: overrides.filters ?? FILTERS,
            stats: {},
            statusMeta: {},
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
        expect(firstCellTexts(wrapper)).toEqual(['أحمد', 'بكر', '']);
        expect((sortSelect(wrapper).element as HTMLSelectElement).value).toBe('الاسم:asc');

        await sortSelect(wrapper).setValue('الاسم:desc');
        await nextTick();
        expect(firstCellTexts(wrapper)).toEqual(['بكر', 'أحمد', '']);

        await sortSelect(wrapper).setValue('العدد:asc');
        await nextTick();
        expect(firstCellTexts(wrapper)).toEqual(['', 'بكر', 'أحمد']);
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
});
