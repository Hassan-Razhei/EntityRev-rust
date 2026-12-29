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

    it('hides the shared filmstrip and page badge in compare mode but keeps zoom controls', () => {
        store.setCompareMode(true);
        const wrapper = mountFooter();

        expect(filmstripButtons(wrapper)).toHaveLength(0);
        expect(wrapper.text()).not.toContain('#1');
        expect(wrapper.find('button[title="تكبير"]').exists()).toBe(true);
        expect(wrapper.find('button[title="تصغير"]').exists()).toBe(true);
    });

    it('zooms, resets and clamps the viewer zoom from the footer controls', async () => {
        const wrapper = mountFooter();
        const zoomOut = wrapper.find('button[title="تصغير"]');
        const zoomIn = wrapper.find('button[title="تكبير"]');
        const reset = wrapper.find('button[title="إعادة تعيين التكبير"]');

        expect(zoomOut.exists()).toBe(true);
        expect(zoomIn.exists()).toBe(true);
        expect(reset.exists()).toBe(true);
        expect(wrapper.text()).toContain('100%');

        await zoomIn.trigger('click');
        expect(store.zoomLevel).toBeCloseTo(1.1);
        expect(wrapper.text()).toContain('110%');

        await zoomOut.trigger('click');
        await zoomOut.trigger('click');
        expect(store.zoomLevel).toBeCloseTo(0.9);
        expect(wrapper.text()).toContain('90%');

        await reset.trigger('click');
        expect(store.zoomLevel).toBe(1);
        expect(store.shotNumber).toBe(1);
        expect(store.viewMode).toBe('list');
        expect(store.isCompareMode).toBe(false);
    });
});
