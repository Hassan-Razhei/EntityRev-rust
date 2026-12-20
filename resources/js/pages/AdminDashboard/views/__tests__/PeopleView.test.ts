// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vite-plus/test';

import PeopleView from '../PeopleView.vue';

const AssetTableStub = {
    name: 'AssetTable',
    props: ['config', 'asset', 'filters', 'stats'],
    template: '<div data-test="asset-table" />',
};

const filters = { page: 1, per_page: 25, status: null, search: null, sort: null, direction: null, category: null };
const wrappers: Array<{ unmount: () => void }> = [];

const mountView = (peopleType: 'authors' | 'publishers') => {
    const items = {
        data: [{ id: 'person-1', name: 'ابن سينا' }],
        meta: { total: 1, per_page: 25, current_page: 1, last_page: 1, from: 1, to: 1 },
    };
    const wrapper = mount(PeopleView, {
        props: {
            peopleType,
            items: items as never,
            stats: { [peopleType]: 1 },
            createUrl: `/${peopleType}/create`,
            filters,
        },
        global: { stubs: { AssetTable: AssetTableStub } },
    });
    wrappers.push(wrapper);

    return wrapper;
};

afterEach(() => {
    while (wrappers.length > 0) wrappers.pop()?.unmount();
    document.body.innerHTML = '';
});

describe('AdminDashboard PeopleView', () => {
    it('wires the active people config, create action and data props', () => {
        const authors = mountView('authors');
        const authorTable = authors.findComponent(AssetTableStub);
        expect(authorTable.props('config').key).toBe('authors');
        expect(authorTable.props('config').createUrl).toBe('/authors/create');
        expect(authorTable.props('config').createLabel).toBe('إضافة مؤلف');
        expect(authorTable.props('asset').data).toHaveLength(1);
        expect(authorTable.props('stats')).toEqual({ authors: 1 });
        expect(authorTable.props('filters')).toEqual(filters);

        const publishers = mountView('publishers');
        const publisherTable = publishers.findComponent(AssetTableStub);
        expect(publisherTable.props('config').key).toBe('publishers');
        expect(publisherTable.props('config').createUrl).toBe('/publishers/create');
        expect(publisherTable.props('config').createLabel).toBe('إضافة ناشر');
    });
});
