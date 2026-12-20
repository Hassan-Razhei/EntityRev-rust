// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { afterEach, describe, expect, it } from 'vite-plus/test';

import DataTable from '../DataTable.vue';

interface TestRow {
    id: string;
    title: string;
}

const ROWS: TestRow[] = [
    { id: 'row-1', title: 'ألف' },
    { id: 'row-2', title: 'باء' },
];

const wrappers: Array<{ unmount: () => void }> = [];

afterEach(() => {
    while (wrappers.length > 0) wrappers.pop()?.unmount();
});

function mountTable(props: Record<string, unknown> = {}) {
    const columns = [
        { key: 'title', label: 'العنوان', field: 'title', sortKey: 'أبجدياً' },
        { key: 'status', label: 'الحالة', field: 'title' },
    ];

    const wrapper = mount(DataTable, {
        props: {
            rows: ROWS,
            columns,
            ...props,
        } as never,
    });
    wrappers.push(wrapper);

    return wrapper;
}

function headerCell(wrapper: ReturnType<typeof mountTable>, label: string) {
    const cell = wrapper.findAll('thead th').find((candidate) => candidate.text().includes(label));
    expect(cell, `header ${label}`).toBeTruthy();

    return cell!;
}

describe('DataTable header sorting', () => {
    it('makes only columns with sortKey sortable', () => {
        const wrapper = mountTable();

        const titleHeader = headerCell(wrapper, 'العنوان');
        expect(titleHeader.find('button').exists()).toBe(true);
        expect(titleHeader.attributes('aria-sort')).toBe('none');

        const statusHeader = headerCell(wrapper, 'الحالة');
        expect(statusHeader.find('button').exists()).toBe(false);
        expect(statusHeader.attributes('aria-sort')).toBeUndefined();
    });

    it('toggles asc/desc direction after the default ascending first click', async () => {
        const wrapper = mountTable();
        const button = () => headerCell(wrapper, 'العنوان').find('button');

        await button().trigger('click');
        expect(wrapper.emitted('sort')).toEqual([[{ key: 'أبجدياً', direction: 'asc' }]]);

        await wrapper.setProps({ sort: { key: 'أبجدياً', direction: 'asc' } } as never);
        await nextTick();
        expect(headerCell(wrapper, 'العنوان').attributes('aria-sort')).toBe('ascending');

        await button().trigger('click');
        expect(wrapper.emitted('sort')).toEqual([
            [{ key: 'أبجدياً', direction: 'asc' }],
            [{ key: 'أبجدياً', direction: 'desc' }],
        ]);

        await wrapper.setProps({ sort: { key: 'أبجدياً', direction: 'desc' } } as never);
        await nextTick();
        expect(headerCell(wrapper, 'العنوان').attributes('aria-sort')).toBe('descending');

        await button().trigger('click');
        expect(wrapper.emitted('sort')).toEqual([
            [{ key: 'أبجدياً', direction: 'asc' }],
            [{ key: 'أبجدياً', direction: 'desc' }],
            [{ key: 'أبجدياً', direction: 'asc' }],
        ]);
    });

    it('uses sortInitial on the first click for a new column and toggles afterwards', async () => {
        const wrapper = mountTable({
            columns: [
                { key: 'title', label: 'العنوان', field: 'title', sortKey: 'أبجدياً' },
                {
                    key: 'created',
                    label: 'أضيف في',
                    field: 'title',
                    sortKey: 'الأحدث',
                    sortInitial: 'desc',
                },
            ],
            sort: { key: 'أبجدياً', direction: 'asc' },
        });
        await nextTick();

        expect(headerCell(wrapper, 'العنوان').attributes('aria-sort')).toBe('ascending');
        expect(headerCell(wrapper, 'أضيف في').attributes('aria-sort')).toBe('none');

        await headerCell(wrapper, 'أضيف في').find('button').trigger('click');
        expect(wrapper.emitted('sort')).toEqual([[{ key: 'الأحدث', direction: 'desc' }]]);

        await wrapper.setProps({ sort: { key: 'الأحدث', direction: 'desc' } } as never);
        await nextTick();
        expect(headerCell(wrapper, 'أضيف في').attributes('aria-sort')).toBe('descending');

        await headerCell(wrapper, 'أضيف في').find('button').trigger('click');
        expect(wrapper.emitted('sort')).toEqual([
            [{ key: 'الأحدث', direction: 'desc' }],
            [{ key: 'الأحدث', direction: 'asc' }],
        ]);
    });

    it('emits nothing when a non-sortable header is clicked', async () => {
        const wrapper = mountTable();

        await headerCell(wrapper, 'الحالة').trigger('click');

        expect(wrapper.emitted('sort')).toBeUndefined();
    });
});

describe('DataTable default cell rendering', () => {
    it('renders an em dash for null, empty and missing fields and localizes booleans', () => {
        const rows = [
            { id: 'row-1', title: null, active: null },
            { id: 'row-2', title: '   ', active: true },
            { id: 'row-3', title: 'قيمة حقيقية', active: false },
        ];
        const columns = [
            { key: 'title', label: 'العنوان', field: 'title' },
            { key: 'active', label: 'النشط', field: 'active' },
            { key: 'missing', label: 'غير موجود' },
        ];

        const wrapper = mount(DataTable, {
            props: { rows, columns } as never,
        });
        wrappers.push(wrapper);

        const cells = wrapper.findAll('tbody tr').map((row) => row.findAll('td').map((cell) => cell.text()));

        expect(cells).toEqual([
            ['—', '—', '—'],
            ['—', 'نعم', '—'],
            ['قيمة حقيقية', 'لا', '—'],
        ]);
    });

    it('renders raw database columns from the nested db map and serializes json values', () => {
        const rows = [
            {
                id: 'row-db',
                db: { title: 'عنوان من القاعدة', metadata: { page: 12 }, deleted_at: null },
            },
        ];
        const columns = [
            { key: 'title', label: 'العنوان', field: 'db.title' },
            { key: 'metadata', label: 'البيانات الوصفية', field: 'db.metadata' },
            { key: 'deleted_at', label: 'تاريخ الحذف', field: 'db.deleted_at' },
        ];

        const wrapper = mount(DataTable, {
            props: { rows, columns } as never,
        });
        wrappers.push(wrapper);

        const cells = wrapper.findAll('tbody tr').map((row) => row.findAll('td').map((cell) => cell.text()));
        expect(cells).toEqual([['عنوان من القاعدة', '{"page":12}', '—']]);
    });
});
