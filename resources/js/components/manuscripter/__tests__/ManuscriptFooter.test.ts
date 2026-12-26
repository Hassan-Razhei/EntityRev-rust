// @vitest-environment happy-dom
import { mount, type VueWrapper } from '@vue/test-utils';
import { nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import {
    useManuscriptStore,
    type ManuscriptStore,
    type ManuscriptVersionData,
} from '../../../composables/manuscriptStore';
import ManuscriptFooter from '../ManuscriptFooter.vue';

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

const MANUSCRIPT = makeManuscript('manuscript-footer', 'F-1', ['p1', 'p2', 'p3', 'p4']);

const wrappers: VueWrapper[] = [];

const mountFooter = () => {
    const wrapper = mount(ManuscriptFooter);

    wrappers.push(wrapper);

    return wrapper;
};

const filmstripButtons = (wrapper: VueWrapper) =>
    wrapper.findAll('footer button').filter((button) => /^\d+$/.test(button.text()));

describe('ManuscriptFooter', () => {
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

    it('renders the filmstrip, highlights the active shot and selects pages', async () => {
        const wrapper = mountFooter();
        const buttons = filmstripButtons(wrapper);

        expect(buttons).toHaveLength(4);
        expect(buttons.map((button) => button.text())).toEqual(['1', '2', '3', '4']);
        expect(buttons.every((button) => button.attributes('type') === 'button')).toBe(true);
        expect(wrapper.text()).toContain('#1');
        expect(buttons[0]?.classes()).toContain('bg-blue-600');
        expect(buttons[1]?.classes()).not.toContain('bg-blue-600');

        const setShot = vi.spyOn(store, 'setShot');

        await buttons[2]?.trigger('click');
        await nextTick();

        expect(setShot).toHaveBeenCalledWith(3);
        expect(store.shotNumber).toBe(3);
        expect(wrapper.text()).toContain('#3');

        const updated = filmstripButtons(wrapper);

        expect(updated[2]?.classes()).toContain('bg-blue-600');
        expect(updated[0]?.classes()).not.toContain('bg-blue-600');
    });

    it('renders inert zoom placeholder buttons', async () => {
        const wrapper = mountFooter();
        const zoomOut = wrapper.find('button[title="تصغير"]');
        const zoomIn = wrapper.find('button[title="تكبير"]');
        const setShot = vi.spyOn(store, 'setShot');

        expect(zoomOut.exists()).toBe(true);
        expect(zoomIn.exists()).toBe(true);
        expect(zoomOut.attributes('type')).toBe('button');
        expect(zoomIn.attributes('type')).toBe('button');
        expect(wrapper.text()).toContain('100%');

        await zoomOut.trigger('click');
        await zoomIn.trigger('click');

        expect(setShot).not.toHaveBeenCalled();
        expect(store.shotNumber).toBe(1);
        expect(store.zoomLevel).toBe(1.0);
        expect(store.viewMode).toBe('list');
        expect(store.isCompareMode).toBe(false);
        expect(Object.keys(wrapper.emitted()).filter((event) => event !== 'click')).toEqual([]);
    });
});
