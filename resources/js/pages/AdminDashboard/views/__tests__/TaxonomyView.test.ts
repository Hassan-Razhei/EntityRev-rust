// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { defineComponent, h } from 'vue';
import { afterEach, describe, expect, it } from 'vite-plus/test';

import TaxonomyView from '../TaxonomyView.vue';

const AssetTableStub = defineComponent({
    name: 'AssetTable',
    props: ['config', 'asset', 'filters', 'stats'],
    setup(props, { slots }) {
        return () =>
            h('div', { 'data-test': 'asset-table' }, [
                h('span', { 'data-test': 'config-key' }, String((props.config as { key: string }).key)),
                ...((props.asset as Array<{ id: string }>) ?? []).map((row) =>
                    h('span', { key: row.id, 'data-test': `public-${row.id}` }, slots['cell-is_public']?.({ row })),
                ),
            ]);
    },
});

const filters = { page: 1, per_page: 25, status: null, search: null, sort: null, direction: null, category: null };
const wrappers: Array<{ unmount: () => void }> = [];

afterEach(() => {
    while (wrappers.length > 0) wrappers.pop()?.unmount();
    document.body.innerHTML = '';
});

describe('AdminDashboard TaxonomyView', () => {
    it('selects the config for the active taxonomy and passes rows, filters and stats', () => {
        const wrapper = mount(TaxonomyView, {
            props: {
                taxonomyType: 'collections',
                items: [{ id: 'c1', is_public: true }] as never,
                filters,
                stats: { collections: 1 },
            },
            global: { stubs: { AssetTable: AssetTableStub } },
        });
        wrappers.push(wrapper);

        const table = wrapper.findComponent(AssetTableStub);
        expect(table.props('config').key).toBe('collections');
        expect(table.props('asset')).toEqual([{ id: 'c1', is_public: true }]);
        expect(table.props('filters')).toEqual(filters);
        expect(table.props('stats')).toEqual({ collections: 1 });
    });

    it('maps every taxonomy type and renders public/private badges through the cell slot', () => {
        for (const taxonomyType of ['collections', 'series', 'topics', 'tags', 'categories'] as const) {
            const wrapper = mount(TaxonomyView, {
                props: {
                    taxonomyType,
                    items: [
                        { id: 'public', is_public: true },
                        { id: 'private', is_public: false },
                    ] as never,
                    filters,
                    stats: {},
                },
                global: { stubs: { AssetTable: AssetTableStub } },
            });
            wrappers.push(wrapper);

            expect(wrapper.find('[data-test="config-key"]').text()).toBe(taxonomyType);
            expect(wrapper.find('[data-test="public-public"]').text()).toBe('عامة');
            expect(wrapper.find('[data-test="public-private"]').text()).toBe('خاصة');
            wrapper.unmount();
        }
    });

    it('wires clickable category rows to their show URLs and exposes view/edit actions', () => {
        const wrapper = mount(TaxonomyView, {
            props: {
                taxonomyType: 'categories',
                items: [{ id: 'cat-1', show_url: '/categories/cat-1', edit_url: '/categories/cat-1/edit' }] as never,
                filters,
                stats: {},
            },
            global: { stubs: { AssetTable: AssetTableStub } },
        });
        wrappers.push(wrapper);

        const config = wrapper.findComponent(AssetTableStub).props('config') as {
            rowClickable?: boolean;
            rowHref?: (row: { show_url: string }) => string | null;
            columns: { key: string; cell?: string }[];
        };
        expect(config.rowClickable).toBe(true);
        expect(config.rowHref?.({ show_url: '/categories/cat-1' })).toBe('/categories/cat-1');
        expect(config.columns.some((column) => column.key === 'actions' && column.cell === 'actions')).toBe(true);
    });
});
