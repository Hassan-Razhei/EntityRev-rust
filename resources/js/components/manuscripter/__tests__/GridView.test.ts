// @vitest-environment happy-dom
import { mount, type VueWrapper } from '@vue/test-utils';
import { nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test';

import {
    useManuscriptStore,
    type ManuscriptStore,
    type ManuscriptVersionData,
} from '../../../composables/manuscriptStore';
import GridView from '../GridView.vue';

const makeManuscript = (id: string, catalogNumber: string, pageSlugs: string[]): ManuscriptVersionData => ({
    id,
    catalog_number: catalogNumber,
    work_code: catalogNumber,
    children: pageSlugs.map((slug, index) => ({
        id: `${id}-page-${index + 1}`,
        slug,
        image_url: `${slug}.jpg`,
    })),
});

const MANUSCRIPT = makeManuscript('manuscript-grid', 'G-1', ['p1', 'p2', 'p3']);

const wrappers: VueWrapper[] = [];

const mountView = () => {
    const wrapper = mount(GridView);

    wrappers.push(wrapper);

    return wrapper;
};

const cells = (wrapper: VueWrapper) => wrapper.findAll('.grid > div');

describe('GridView', () => {
    let store: ManuscriptStore;

    beforeEach(() => {
        store = useManuscriptStore();
        store.reset();
        store.setResource(MANUSCRIPT, []);
    });

    afterEach(() => {
        while (wrappers.length > 0) {
            wrappers.pop()?.unmount();
        }
    });

    it('renders the shots grid with lazy images and an active indicator', () => {
        const wrapper = mountView();
        const gridCells = cells(wrapper);
        const images = wrapper.findAll('img');

        expect(gridCells).toHaveLength(3);
        expect(images).toHaveLength(3);
        expect(images[0]?.attributes('src')).toBe('/stream/image/p1.jpg');
        expect(images[0]?.attributes('alt')).toBe('لقطة 1');
        expect(images[0]?.attributes('loading')).toBe('lazy');
        expect(gridCells[1]?.text()).toContain('#2');
        expect(wrapper.findAll('.bg-blue-500')).toHaveLength(1);
        expect(gridCells[0]?.find('.bg-blue-500').exists()).toBe(true);
        expect(gridCells[1]?.find('.bg-blue-500').exists()).toBe(false);
    });

    it('selects a shot on click and switches to list mode on double click', async () => {
        store.viewMode = 'grid';
        const wrapper = mountView();
        const gridCells = cells(wrapper);

        await gridCells[2]?.trigger('click');
        await nextTick();

        expect(store.shotNumber).toBe(3);
        expect(store.viewMode).toBe('grid');
        expect(cells(wrapper)[2]?.find('.bg-blue-500').exists()).toBe(true);
        expect(cells(wrapper)[0]?.find('.bg-blue-500').exists()).toBe(false);

        await gridCells[1]?.trigger('dblclick');

        expect(store.shotNumber).toBe(2);
        expect(store.viewMode).toBe('list');
    });

    it('shows the page number placeholder when a shot has no image', () => {
        const missing = makeManuscript('manuscript-missing', 'G-2', ['only', 'second']);
        missing.children![0]!.image_url = '';
        store.setResource(missing, []);

        const wrapper = mountView();
        const gridCells = cells(wrapper);

        expect(gridCells[0]?.find('img').exists()).toBe(false);
        expect(gridCells[0]?.findAll('span').some((span) => span.text() === '1')).toBe(true);
        expect(gridCells[1]?.find('img').exists()).toBe(true);
    });
});
