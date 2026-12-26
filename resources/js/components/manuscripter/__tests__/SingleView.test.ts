// @vitest-environment happy-dom
import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import {
    useManuscriptStore,
    type ManuscriptStore,
    type ManuscriptVersionData,
} from '../../../composables/manuscriptStore';
import SingleView from '../SingleView.vue';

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

const MANUSCRIPT = makeManuscript('manuscript-single', 'S-1', ['p1', 'p2', 'p3', 'p4']);
MANUSCRIPT.children![0]!.image_url = 'https://example.test/p1.jpg';
MANUSCRIPT.children![1]!.image_url = 'scans/p2.jpg';
MANUSCRIPT.children![2]!.image_url = 'data:image/png;base64,AAAA';
MANUSCRIPT.children![3]!.image_url = '';

const wrappers: VueWrapper[] = [];

const mountView = () => {
    const wrapper = mount(SingleView);

    wrappers.push(wrapper);

    return wrapper;
};

describe('SingleView', () => {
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

        vi.restoreAllMocks();
    });

    it('renders every page with an id and resolves images through the store', () => {
        const getPageUrl = vi.spyOn(store, 'getPageUrl');
        const wrapper = mountView();

        for (let page = 1; page <= 4; page += 1) {
            expect(wrapper.find(`#shot-${page}`).exists()).toBe(true);
        }

        const images = wrapper.findAll('img');

        expect(images).toHaveLength(3);
        expect(images[0]?.attributes('src')).toBe('https://example.test/p1.jpg');
        expect(images[0]?.attributes('alt')).toBe('لقطة 1');
        expect(images[0]?.attributes('loading')).toBe('lazy');
        expect(images[1]?.attributes('src')).toBe('/stream/image/scans/p2.jpg');
        expect(images[1]?.attributes('alt')).toBe('لقطة 2');
        expect(images[1]?.attributes('loading')).toBe('lazy');
        expect(images[2]?.attributes('src')).toBe('data:image/png;base64,AAAA');
        expect(images[2]?.attributes('alt')).toBe('لقطة 3');
        expect(getPageUrl).toHaveBeenCalledWith(1, expect.objectContaining({ id: MANUSCRIPT.id }));
        expect(getPageUrl).toHaveBeenCalledWith(2, expect.objectContaining({ id: MANUSCRIPT.id }));
        expect(getPageUrl).toHaveBeenCalledWith(3, expect.objectContaining({ id: MANUSCRIPT.id }));
        expect(getPageUrl).toHaveBeenCalledWith(4, expect.objectContaining({ id: MANUSCRIPT.id }));
    });

    it('renders the placeholder for an empty page', () => {
        const wrapper = mountView();
        const page = wrapper.find('#shot-4');

        expect(page.find('img').exists()).toBe(false);
        expect(page.text()).toContain('لقطة 4');
        expect(page.text()).toContain('#4');
    });
});
