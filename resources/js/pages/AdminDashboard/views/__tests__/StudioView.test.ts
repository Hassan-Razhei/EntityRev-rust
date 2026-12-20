// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vite-plus/test';

import StudioView from '../StudioView.vue';

const AssetTableStub = {
    name: 'AssetTable',
    props: ['config', 'asset', 'filters', 'stats', 'statusMeta'],
    template: '<div data-test="asset-table" />',
};

const filters = { page: 1, per_page: 25, status: null, search: null, sort: null, direction: null, category: null };
const wrappers: Array<{ unmount: () => void }> = [];

const mountView = (props: Record<string, unknown>) => {
    const wrapper = mount(StudioView, {
        props: {
            items: [],
            studioAsset: null,
            versions: [],
            filters,
            stats: {},
            statusMeta: {},
            ...props,
        } as never,
        global: { stubs: { AssetTable: AssetTableStub } },
    });
    wrappers.push(wrapper);

    return wrapper;
};

afterEach(() => {
    while (wrappers.length > 0) wrappers.pop()?.unmount();
    document.body.innerHTML = '';
});

describe('AdminDashboard StudioView', () => {
    it('uses the static items array for studio books and the version ledger', () => {
        const items = [{ id: 'book-1', title: 'كتاب' }];
        const wrapper = mountView({ studioType: 'studio-books', items });
        const table = wrapper.findComponent(AssetTableStub);

        expect(table.props('config').key).toBe('studio-books');
        expect(table.props('asset')).toEqual(items);
        expect(table.props('filters')).toEqual(filters);

        const versions = [{ id: 'version-1', edition_number: 1 }];
        const versionsWrapper = mountView({ studioType: 'versions', versions });
        const versionsTable = versionsWrapper.findComponent(AssetTableStub);
        expect(versionsTable.props('config').key).toBe('versions');
        expect(versionsTable.props('asset')).toEqual(versions);
    });

    it('uses the paginated studio asset for media queues and passes status metadata', () => {
        const studioAsset = {
            data: [{ id: 'ms-1', title: 'مخطوطة' }],
            meta: { total: 1, per_page: 25, current_page: 1, last_page: 1, from: 1, to: 1 },
        };
        const statusMeta = { published: { label: 'منشور', color: '#10b981', group: 'books', weight: 1 } };
        const wrapper = mountView({
            studioType: 'studio-manuscripts',
            studioAsset,
            statusMeta,
        });
        const table = wrapper.findComponent(AssetTableStub);

        expect(table.props('config').key).toBe('studio-manuscripts');
        expect(table.props('asset')).toEqual(studioAsset);
        expect(table.props('statusMeta')).toEqual(statusMeta);
    });
});
