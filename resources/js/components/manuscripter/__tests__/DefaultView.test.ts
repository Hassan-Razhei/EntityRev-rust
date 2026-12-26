// @vitest-environment happy-dom
import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test';

import {
    useManuscriptStore,
    type ManuscriptStore,
    type ManuscriptVersionData,
} from '../../../composables/manuscriptStore';
import DefaultView from '../DefaultView.vue';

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

const MANUSCRIPT = makeManuscript('manuscript-default', 'D-1', ['p1', 'p2', 'p3']);
MANUSCRIPT.children![1]!.title = 'الصفحة الثانية';

const wrappers: VueWrapper[] = [];

const mountView = () => {
    const wrapper = mount(DefaultView);

    wrappers.push(wrapper);

    return wrapper;
};

describe('DefaultView', () => {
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

    it('renders every shot with its streamed page URL, title and filename', () => {
        const wrapper = mountView();
        const rows = wrapper.findAll('.group');
        const images = wrapper.findAll('img');

        expect(rows).toHaveLength(3);
        expect(images).toHaveLength(3);
        expect(images[0]?.attributes('src')).toBe('/stream/image/p1.jpg');
        expect(images[0]?.attributes('alt')).toBe('لقطة 1');
        expect(images[0]?.attributes('loading')).toBe('lazy');
        expect(images[1]?.attributes('src')).toBe('/stream/image/p2.jpg');
        expect(images[1]?.attributes('alt')).toBe('الصفحة الثانية');
        expect(rows[1]?.text()).toContain('#2');
        expect(rows[1]?.text()).toContain('الصفحة الثانية');
        expect(rows[1]?.text()).toContain('p2');
    });

    it('selects a shot on click and switches to list mode on double click', async () => {
        store.viewMode = 'default';
        const wrapper = mountView();
        const rows = wrapper.findAll('.group');

        await rows[2]?.trigger('click');

        expect(store.shotNumber).toBe(3);
        expect(store.viewMode).toBe('default');

        await rows[1]?.trigger('dblclick');

        expect(store.shotNumber).toBe(2);
        expect(store.viewMode).toBe('list');

        store.viewMode = 'default';
        store.shotNumber = 3;

        await rows[0]?.find('button[title="عرض"]').trigger('click');

        expect(store.shotNumber).toBe(1);
        expect(store.viewMode).toBe('list');
    });

    it('shows the placeholder when a page has no image', () => {
        const missing = makeManuscript('manuscript-missing', 'D-2', ['only']);
        missing.children![0]!.image_url = '';
        store.setResource(missing, []);

        const wrapper = mountView();
        const row = wrapper.find('.group');
        const placeholder = row.findAll('span').find((span) => span.text() === '1');

        expect(row.find('img').exists()).toBe(false);
        expect(placeholder).toBeDefined();
        expect(row.text()).toContain('لقطة 1');
    });
});
