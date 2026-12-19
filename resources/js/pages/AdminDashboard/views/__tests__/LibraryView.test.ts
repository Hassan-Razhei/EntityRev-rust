// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vite-plus/test';

import LibraryView from '../LibraryView.vue';

const AssetTableStub = {
    name: 'AssetTable',
    props: ['config', 'asset', 'filters', 'stats', 'statusMeta', 'assetStatuses'],
    template: '<div data-test="asset-table" />',
};

const collections = [
    {
        id: 'collection-1',
        name: 'المجموعة الأولى',
        description: '',
        is_public: true,
        user_name: 'مستخدم',
        entities_count: 2,
        show_url: '/collections/collection-1',
        edit_url: '/collections/collection-1/edit',
        created_at_human: 'اليوم',
    },
];
const series = [
    {
        id: 'series-1',
        title: 'السلسلة الأولى',
        description: '',
        order_column: 1,
        books_count: 0,
        show_url: '/series/series-1',
        edit_url: '/series/series-1/edit',
        created_at_human: 'اليوم',
    },
];

function mountLibrary(libraryType: string) {
    return mount(LibraryView, {
        props: {
            libraryType,
            items: {
                data: [],
                meta: { total: 0, per_page: 25, current_page: 1, last_page: 1, from: null, to: null },
            },
            stats: {},
            statusMeta: {},
            assetStatuses: { books: [], manuscripts: [], audios: [], videos: [] },
            categories: [],
            collections,
            series,
            createUrl: `/${libraryType}/create`,
            filters: { page: 1, per_page: 25, status: null, search: null, sort: null, direction: null, category: null },
        } as never,
        global: {
            stubs: {
                AssetTable: AssetTableStub,
            },
        },
    });
}

describe('LibraryView attach wiring', () => {
    it('passes real collection and series destinations to the library table config', () => {
        const wrapper = mountLibrary('books');
        const config = wrapper.findComponent(AssetTableStub).props('config') as Record<string, unknown>;

        expect(config.attachEntityType).toBe('book');
        expect(config.attachTargets).toEqual({
            collections: [{ id: 'collection-1', name: 'المجموعة الأولى' }],
            series: [{ id: 'series-1', name: 'السلسلة الأولى' }],
        });
        expect(config.rowActions).toEqual([
            {
                key: 'attach',
                label: 'ضم إلى مجموعة أو سلسلة',
                icon: '📦',
                ability: 'curate_metadata',
            },
        ]);
        expect(config.createUrl).toBe('/books/create');
    });

    it('enables the attach action for all four library asset kinds', () => {
        const expected: Array<[string, string]> = [
            ['books', 'book'],
            ['manuscripts', 'manuscript'],
            ['audios', 'audio'],
            ['videos', 'video'],
        ];

        for (const [libraryType, entityType] of expected) {
            const wrapper = mountLibrary(libraryType);
            const config = wrapper.findComponent(AssetTableStub).props('config') as Record<string, unknown>;

            expect(config.attachEntityType, libraryType).toBe(entityType);
            expect(config.rowActions, libraryType).toEqual([
                {
                    key: 'attach',
                    label: 'ضم إلى مجموعة أو سلسلة',
                    icon: '📦',
                    ability: 'curate_metadata',
                },
            ]);

            wrapper.unmount();
        }
    });
});
