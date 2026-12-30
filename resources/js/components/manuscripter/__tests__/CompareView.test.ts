// @vitest-environment happy-dom
import { mount, type VueWrapper } from '@vue/test-utils';
import { nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import {
    useManuscriptStore,
    type ManuscriptStore,
    type ManuscriptVersionData,
} from '../../../composables/manuscriptStore';
import CompareView from '../CompareView.vue';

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

const MAIN = makeManuscript('compare-main', 'M-1', ['p1', 'p2', 'p3']);
const SIBLING = makeManuscript('compare-sibling', 'M-2', ['s1', 's2']);

const wrappers: VueWrapper[] = [];

const mountCompare = () => {
    const wrapper = mount(CompareView, { attachTo: document.body });

    wrappers.push(wrapper);

    return wrapper;
};

const unmountCompare = (wrapper: VueWrapper): void => {
    const index = wrappers.indexOf(wrapper);

    if (index >= 0) {
        wrappers.splice(index, 1);
    }

    wrapper.unmount();
};

const panels = (wrapper: VueWrapper) =>
    wrapper.findAll('#compare-container > div').filter((element) => element.attributes('style')?.includes('width'));

const mockContainerWidth = (wrapper: VueWrapper, width: number): void => {
    const container = wrapper.find('#compare-container').element as HTMLElement;

    vi.spyOn(container, 'getBoundingClientRect').mockReturnValue({ width } as DOMRect);
};

const dispatchMove = (movementX: number): void => {
    window.dispatchEvent(new MouseEvent('mousemove', { movementX }));
};

describe('CompareView', () => {
    let store: ManuscriptStore;

    beforeEach(() => {
        store = useManuscriptStore();
        store.reset();
        store.setResource(MAIN, [SIBLING]);
        store.setCompareMode(true);
    });

    afterEach(() => {
        while (wrappers.length > 0) {
            wrappers.pop()?.unmount();
        }

        vi.restoreAllMocks();
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
        document.body.innerHTML = '';
    });

    it('renders version panels with names, shot badges, images and filenames', () => {
        store.setVersionShot(MAIN.id, 2);
        store.setVersionShot(SIBLING.id, 1);

        const wrapper = mountCompare();
        const versionPanels = panels(wrapper);

        expect(versionPanels).toHaveLength(2);
        expect(wrapper.findAll('.cursor-col-resize')).toHaveLength(1);
        expect(versionPanels[0]?.attributes('style')).toContain('width: 50%');
        expect(versionPanels[1]?.attributes('style')).toContain('width: 50%');
        expect(versionPanels[0]?.text()).toContain('M-1');
        expect(versionPanels[0]?.text()).toContain('لوحة 2');
        expect(versionPanels[0]?.text()).toContain('p2');
        expect(versionPanels[0]?.find('img').attributes('src')).toBe('/stream/image/p2.jpg');
        expect(versionPanels[0]?.find('img').attributes('alt')).toBe('M-1');
        expect(versionPanels[1]?.text()).toContain('M-2');
        expect(versionPanels[1]?.text()).toContain('لوحة 1');
        expect(versionPanels[1]?.text()).toContain('s1');
        expect(versionPanels[1]?.find('img').attributes('src')).toBe('/stream/image/s1.jpg');
        expect(versionPanels[1]?.find('img').attributes('alt')).toBe('M-2');
    });

    it('renders an independent page filmstrip and shot number inside each panel', async () => {
        store.setVersionShot(MAIN.id, 2);
        store.setVersionShot(SIBLING.id, 1);

        const wrapper = mountCompare();
        let versionPanels = panels(wrapper);
        const mainPanel = versionPanels[0]!;
        const siblingPanel = versionPanels[1]!;
        const mainButtons = mainPanel.findAll('.panel-filmstrip-button');
        const siblingButtons = siblingPanel.findAll('.panel-filmstrip-button');

        expect(mainButtons.map((button) => button.text())).toEqual(['1', '2', '3']);
        expect(siblingButtons.map((button) => button.text())).toEqual(['1', '2']);
        expect(mainButtons.every((button) => button.attributes('type') === 'button')).toBe(true);
        expect(mainButtons[1]?.classes()).toContain('bg-blue-600');
        expect(siblingButtons[0]?.classes()).toContain('bg-blue-600');
        expect(mainPanel.find('.panel-pages').classes()).toContain('shrink-0');
        expect(mainPanel.find('.panel-pages').classes()).not.toContain('min-w-0');
        expect(mainPanel.find('.panel-shot-number').text()).toBe('#2');
        expect(siblingPanel.find('.panel-shot-number').text()).toBe('#1');

        await siblingButtons[1]?.trigger('click');
        await nextTick();

        versionPanels = panels(wrapper);
        expect(store.getVersionShot(SIBLING.id)).toBe(2);
        expect(store.getVersionShot(MAIN.id)).toBe(2);
        expect(versionPanels[0]?.find('.panel-shot-number').text()).toBe('#2');
        expect(versionPanels[1]?.find('.panel-shot-number').text()).toBe('#2');
        expect(versionPanels[0]?.find('img').attributes('src')).toBe('/stream/image/p2.jpg');
        expect(versionPanels[1]?.find('img').attributes('src')).toBe('/stream/image/s2.jpg');
    });

    it('moves each panel shot with previous and next buttons independently', async () => {
        store.setVersionShot(MAIN.id, 2);
        store.setVersionShot(SIBLING.id, 1);

        const wrapper = mountCompare();
        let versionPanels = panels(wrapper);

        expect(versionPanels[0]?.find('.panel-prev-button').exists()).toBe(true);
        expect(versionPanels[0]?.find('.panel-next-button').exists()).toBe(true);
        expect(versionPanels[0]?.find('.panel-prev-button').attributes('type')).toBe('button');
        expect(versionPanels[0]?.find('.panel-next-button').attributes('type')).toBe('button');
        expect(versionPanels[0]?.find('.panel-prev-button').attributes('aria-label')).toBe('اللقطة السابقة - M-1');
        expect(versionPanels[0]?.find('.panel-next-button').attributes('aria-label')).toBe('اللقطة التالية - M-1');
        expect(versionPanels[0]?.find('.panel-prev-button').attributes('disabled')).toBeUndefined();
        expect(versionPanels[0]?.find('.panel-next-button').attributes('disabled')).toBeUndefined();
        expect(versionPanels[1]?.find('.panel-prev-button').attributes('disabled')).toBeDefined();
        expect(versionPanels[1]?.find('.panel-next-button').attributes('disabled')).toBeUndefined();

        await versionPanels[1]?.find('.panel-next-button').trigger('click');
        await nextTick();

        expect(store.getVersionShot(SIBLING.id)).toBe(2);
        expect(store.getVersionShot(MAIN.id)).toBe(2);

        versionPanels = panels(wrapper);
        expect(versionPanels[1]?.find('.panel-next-button').attributes('disabled')).toBeDefined();
        expect(versionPanels[1]?.find('.panel-prev-button').attributes('disabled')).toBeUndefined();

        await versionPanels[0]?.find('.panel-prev-button').trigger('click');
        await nextTick();

        expect(store.getVersionShot(MAIN.id)).toBe(1);
        expect(store.getVersionShot(SIBLING.id)).toBe(2);
        expect(panels(wrapper)[0]?.find('.panel-prev-button').attributes('disabled')).toBeDefined();
    });

    it('pins previous and next buttons outside the scrollable page strip', () => {
        store.setVersionShot(MAIN.id, 2);
        store.setVersionShot(SIBLING.id, 1);

        const wrapper = mountCompare();
        const panel = panels(wrapper)[0]!;
        const filmstrip = panel.find('.panel-filmstrip');
        const viewport = panel.find('.panel-pages-viewport');

        expect(filmstrip.classes()).not.toContain('overflow-x-auto');
        expect(viewport.exists()).toBe(true);
        expect(viewport.classes()).toContain('overflow-x-auto');
        expect(viewport.find('.panel-prev-button').exists()).toBe(false);
        expect(viewport.find('.panel-next-button').exists()).toBe(false);
        expect(viewport.find('.panel-pages').exists()).toBe(true);
        expect(panel.find('.panel-prev-button').element.parentElement).toBe(filmstrip.element);
        expect(panel.find('.panel-next-button').element.parentElement).toBe(filmstrip.element);
    });

    it('falls back to equal panel widths when none are distributed', () => {
        store.selectedVersionIds = [MAIN.id, SIBLING.id];
        store.panelWidths = [];
        expect(store.panelWidths).toEqual([]);

        const wrapper = mountCompare();
        const versionPanels = panels(wrapper);

        expect(versionPanels).toHaveLength(2);
        expect(versionPanels[0]?.attributes('style')).toContain('width: 50%');
        expect(versionPanels[1]?.attributes('style')).toContain('width: 50%');
    });

    it('starts resizing on handle mousedown and updates widths on mousemove', async () => {
        const addListener = vi.spyOn(window, 'addEventListener');
        const wrapper = mountCompare();
        const handle = wrapper.find('.cursor-col-resize');

        mockContainerWidth(wrapper, 1000);

        await handle.trigger('mousedown');

        expect(addListener).toHaveBeenCalledWith('mousemove', expect.any(Function));
        expect(addListener).toHaveBeenCalledWith('mouseup', expect.any(Function));
        expect(document.body.style.cursor).toBe('col-resize');
        expect(document.body.style.userSelect).toBe('none');

        dispatchMove(-10);
        await nextTick();

        expect(store.panelWidths).toEqual([51, 49]);

        const versionPanels = panels(wrapper);

        expect(versionPanels[0]?.attributes('style')).toContain('width: 51%');
        expect(versionPanels[1]?.attributes('style')).toContain('width: 49%');
    });

    it('blocks resizing below the 10% minimum width', async () => {
        store.panelWidths = [10, 90];
        const wrapper = mountCompare();

        mockContainerWidth(wrapper, 1000);
        await wrapper.find('.cursor-col-resize').trigger('mousedown');

        dispatchMove(10);
        await nextTick();

        expect(store.panelWidths).toEqual([10, 90]);

        store.panelWidths = [90, 10];
        dispatchMove(-10);
        await nextTick();

        expect(store.panelWidths).toEqual([90, 10]);

        dispatchMove(5);
        await nextTick();

        expect(store.panelWidths).toEqual([89.5, 10.5]);
    });

    it('stops resizing on mouseup and removes listeners and body styles', async () => {
        const wrapper = mountCompare();
        const removeListener = vi.spyOn(window, 'removeEventListener');

        mockContainerWidth(wrapper, 1000);
        await wrapper.find('.cursor-col-resize').trigger('mousedown');

        expect(document.body.style.cursor).toBe('col-resize');
        expect(document.body.style.userSelect).toBe('none');

        window.dispatchEvent(new MouseEvent('mouseup'));

        expect(removeListener).toHaveBeenCalledWith('mousemove', expect.any(Function));
        expect(removeListener).toHaveBeenCalledWith('mouseup', expect.any(Function));
        expect(document.body.style.cursor).toBe('');
        expect(document.body.style.userSelect).toBe('');

        dispatchMove(-10);

        expect(store.panelWidths).toEqual([50, 50]);
    });

    it('cleans up window listeners and body styles on unmount', async () => {
        const wrapper = mountCompare();
        const removeListener = vi.spyOn(window, 'removeEventListener');

        mockContainerWidth(wrapper, 1000);
        await wrapper.find('.cursor-col-resize').trigger('mousedown');

        expect(document.body.style.cursor).toBe('col-resize');

        unmountCompare(wrapper);

        expect(removeListener).toHaveBeenCalledWith('mousemove', expect.any(Function));
        expect(removeListener).toHaveBeenCalledWith('mouseup', expect.any(Function));
        expect(document.body.style.cursor).toBe('');
        expect(document.body.style.userSelect).toBe('');

        dispatchMove(-10);

        expect(store.panelWidths).toEqual([50, 50]);
    });

    it('renders missing-image text and an N/A filename', () => {
        const missing = makeManuscript('compare-missing', 'M-9', ['p1']);
        missing.children![0]!.image_url = '';
        store.setResource(missing, [SIBLING]);
        store.setCompareMode(true);

        const wrapper = mountCompare();
        const versionPanels = panels(wrapper);

        expect(versionPanels[0]?.text()).toContain('لا توجد صورة');
        expect(versionPanels[0]?.text()).toContain('N/A');
        expect(versionPanels[0]?.find('img').exists()).toBe(false);
        expect(versionPanels[1]?.find('img').exists()).toBe(true);
    });
});
