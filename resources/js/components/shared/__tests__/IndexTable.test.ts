// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vite-plus/test';

import IndexTable from '../IndexTable.vue';

const wrappers: Array<{ unmount: () => void }> = [];

afterEach(() => {
    while (wrappers.length > 0) wrappers.pop()?.unmount();
});

describe('IndexTable', () => {
    it('renders headers, slots and empty state', () => {
        const columns = [
            { key: 'name', label: 'الاسم', headerClass: 'w-1/2' },
            { key: 'actions', label: 'الإجراءات', headerClass: 'text-left' },
        ];
        const rows = [{ id: 'row-1', name: 'كتاب' }];
        const wrapper = mount(IndexTable, {
            props: { columns, rows, empty: 'لا توجد نتائج.' },
            slots: {
                'cell-name': `<template #cell-name="{ row }"><strong>{{ row.name }}</strong></template>`,
                'cell-actions': '<template #cell-actions>إجراء</template>',
            },
        });
        wrappers.push(wrapper);

        expect(wrapper.findAll('th').map((th) => th.text())).toEqual(['الاسم', 'الإجراءات']);
        expect(wrapper.find('th').classes()).toContain('w-1/2');
        expect(wrapper.find('tbody strong').text()).toBe('كتاب');
        expect(wrapper.find('tbody').text()).toContain('إجراء');
    });

    it('renders the empty row with the full column span and default cell values', () => {
        const columns = [
            { key: 'title', label: 'العنوان' },
            { key: 'total', label: 'العدد' },
        ];
        const wrapper = mount(IndexTable, {
            props: { columns, rows: [], empty: 'لا توجد بيانات.' },
        });
        wrappers.push(wrapper);

        const cell = wrapper.find('tbody td');
        expect(cell.attributes('colspan')).toBe('2');
        expect(cell.text()).toBe('لا توجد بيانات.');
    });
});
