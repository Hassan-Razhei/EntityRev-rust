// @vitest-environment happy-dom
import { DOMWrapper, mount, type VueWrapper } from '@vue/test-utils';
import { nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test';

import {
    useManuscriptStore,
    type ManuscriptStore,
    type ManuscriptVersionData,
} from '../../../composables/manuscriptStore';
import ManuscriptHeader from '../ManuscriptHeader.vue';

const makeManuscript = (
    id: string,
    catalogNumber: string,
    pageSlugs: string[],
    overrides: Partial<ManuscriptVersionData> = {},
): ManuscriptVersionData => ({
    id,
    catalog_number: catalogNumber,
    work_code: catalogNumber,
    children: pageSlugs.map((slug, index) => ({
        id: `${id}-page-${index + 1}`,
        slug,
        image_url: `${slug}.jpg`,
    })),
    ...overrides,
});

const MANUSCRIPT = makeManuscript('manuscript-header', 'MS-001', ['p1', 'p2', 'p3', 'p4'], {
    title: 'ديوان المخطوط',
    work_code: 'MS-001-x',
});

const SIBLING = makeManuscript('sibling-header', 'MS-002', ['s1', 's2']);

const wrappers: VueWrapper[] = [];

const mountHeader = (props: Record<string, unknown> = {}) => {
    const wrapper = mount(ManuscriptHeader, { props });

    wrappers.push(wrapper);

    return wrapper;
};

const versionChip = (wrapper: VueWrapper, name: string): DOMWrapper<Element> => {
    const chip = wrapper
        .findAll('div.transition-all.rounded-full')
        .find((entry) => entry.findAll('span').some((span) => span.text() === name));

    if (!chip) {
        throw new Error(`Version chip not found: ${name}`);
    }

    return chip;
};

const buttonByText = (wrapper: VueWrapper, text: string) => {
    const button = wrapper.findAll('button').find((entry) => entry.text() === text);

    if (!button) {
        throw new Error(`Button not found: ${text}`);
    }

    return button;
};

describe('ManuscriptHeader', () => {
    let store: ManuscriptStore;

    beforeEach(() => {
        store = useManuscriptStore();
        store.reset();
        store.setResource(MANUSCRIPT, [SIBLING]);
    });

    afterEach(() => {
        while (wrappers.length > 0) {
            wrappers.pop()?.unmount();
        }
    });

    it('renders a back link when a return target is provided', () => {
        const wrapper = mountHeader({
            backHref: '/manuscripts/ms-1?return_to=%2Fsuperadmin%2Fdashboard%23manuscripts',
        });
        const back = wrapper.find('[data-test="manuscript-back"]');

        expect(back.exists()).toBe(true);
        expect(back.attributes('href')).toBe('/manuscripts/ms-1?return_to=%2Fsuperadmin%2Fdashboard%23manuscripts');
        expect(back.attributes('aria-label')).toBe('رجوع');

        const plain = mountHeader();
        expect(plain.find('[data-test="manuscript-back"]').exists()).toBe(false);
    });

    it('prefers original_title in the title slot and falls back to title when absent', () => {
        store.setResource({ ...MANUSCRIPT, original_title: 'العنوان الأصلي للمخطوط' }, [SIBLING]);
        const wrapper = mountHeader();
        expect(wrapper.text()).toContain('العنوان الأصلي للمخطوط');
        expect(wrapper.text()).not.toContain('ديوان المخطوط');

        store.setResource({ ...MANUSCRIPT, original_title: '   ' }, [SIBLING]);
        const fallback = mountHeader();
        expect(fallback.text()).toContain('ديوان المخطوط');
    });

    it('renders the title and version chips without the work code or slug', () => {
        const wrapper = mountHeader();
        const spans = wrapper.findAll('span').map((span) => span.text());

        expect(spans).toContain('ديوان المخطوط');
        expect(spans).not.toContain('MS-001-x');
        expect(spans).not.toContain('manuscript-header');

        const mainChip = versionChip(wrapper, 'MS-001');
        const siblingChip = versionChip(wrapper, 'MS-002');

        expect(mainChip.text()).toContain('MS-001');
        expect(mainChip.text()).toContain('✕');
        expect(mainChip.find('input[type="number"]').exists()).toBe(true);

        expect(siblingChip.text()).toContain('MS-002');
        expect(siblingChip.text()).not.toContain('✕');
        expect(siblingChip.find('input').exists()).toBe(false);
    });

    it('selects an unselected version chip in single mode', async () => {
        const wrapper = mountHeader();

        await versionChip(wrapper, 'MS-002').trigger('click');
        await nextTick();

        expect(store.selectedVersionIds).toEqual([SIBLING.id]);
        expect(versionChip(wrapper, 'MS-002').classes()).toContain('bg-blue-600');
        expect(versionChip(wrapper, 'MS-001').classes()).not.toContain('bg-blue-600');
        expect(versionChip(wrapper, 'MS-002').find('input[type="number"]').exists()).toBe(true);
        expect(versionChip(wrapper, 'MS-001').find('input').exists()).toBe(false);
    });

    it('deselects versions via the close control in compare mode', async () => {
        store.setCompareMode(true);
        const wrapper = mountHeader();
        const close = versionChip(wrapper, 'MS-001')
            .findAll('span')
            .find((span) => span.text() === '✕');

        expect(close).toBeDefined();

        await close?.trigger('click');
        await nextTick();

        expect(store.selectedVersionIds).toEqual([SIBLING.id]);
        expect(store.panelWidths).toEqual([100]);
        expect(versionChip(wrapper, 'MS-001').text()).not.toContain('✕');

        const lastClose = versionChip(wrapper, 'MS-002')
            .findAll('span')
            .find((span) => span.text() === '✕');

        await lastClose?.trigger('click');
        await nextTick();

        expect(store.selectedVersionIds).toEqual([SIBLING.id]);
    });

    it('updates per-version shots from the version inputs', async () => {
        store.setCompareMode(true);
        const wrapper = mountHeader();
        const mainInput = versionChip(wrapper, 'MS-001').find('input[type="number"]');
        const siblingInput = versionChip(wrapper, 'MS-002').find('input[type="number"]');

        expect(mainInput.attributes('min')).toBe('1');
        expect(mainInput.attributes('placeholder')).toBe('#');
        expect(siblingInput.attributes('min')).toBe('1');
        expect(siblingInput.attributes('placeholder')).toBe('#');

        await mainInput.setValue('3');
        await siblingInput.setValue('2');

        expect(store.versionShots[MANUSCRIPT.id]).toBe(3);
        expect(store.versionShots[SIBLING.id]).toBe(2);

        await siblingInput.setValue('3');

        expect(store.versionShots[SIBLING.id]).toBe(2);
    });

    it('updates the global shot number within bounds', async () => {
        const wrapper = mountHeader();
        const shotInput = wrapper.find('input[max]');
        const element = shotInput.element as HTMLInputElement;

        expect(shotInput.attributes('type')).toBe('number');
        expect(shotInput.attributes('min')).toBe('1');
        expect(shotInput.attributes('max')).toBe('4');
        expect(shotInput.attributes('placeholder')).toBe('#');
        expect(shotInput.attributes('aria-label')).toBe('رقم اللقطة');
        expect(shotInput.attributes('title')).toBe('رقم اللقطة');
        expect(element.value).toBe('1');
        expect(wrapper.text()).toContain('/ 4');

        element.value = '3';
        await shotInput.trigger('change');

        expect(store.shotNumber).toBe(3);

        element.value = '99';
        await shotInput.trigger('change');

        expect(store.shotNumber).toBe(3);
        expect(element.value).toBe('3');

        element.value = '0';
        await shotInput.trigger('change');

        expect(store.shotNumber).toBe(3);
        expect(element.value).toBe('3');
    });

    it('hides the shared shot control in compare mode and keeps independent per-version shot inputs', async () => {
        const wrapper = mountHeader();
        expect(wrapper.find('input[max]').exists()).toBe(true);

        await buttonByText(wrapper, 'مقارنة').trigger('click');
        await nextTick();

        expect(store.isCompareMode).toBe(true);
        expect(wrapper.find('input[max]').exists()).toBe(false);

        const mainInput = versionChip(wrapper, 'MS-001').find('input[type="number"]');
        const siblingInput = versionChip(wrapper, 'MS-002').find('input[type="number"]');
        expect(mainInput.exists()).toBe(true);
        expect(siblingInput.exists()).toBe(true);
        expect(mainInput.attributes('aria-label')).toContain('MS-001');
        expect(siblingInput.attributes('aria-label')).toContain('MS-002');

        await mainInput.setValue('2');
        await siblingInput.setValue('2');
        expect(store.getVersionShot(MANUSCRIPT.id)).toBe(2);
        expect(store.getVersionShot(SIBLING.id)).toBe(2);
    });

    it('switches view modes and toggles compare mode from the action buttons', async () => {
        const wrapper = mountHeader();
        const listButton = wrapper.find('button[title="القراءة العمودية"]');
        const gridButton = wrapper.find('button[title="عرض الشبكة"]');
        const defaultButton = wrapper.find('button[title="الفهرس"]');

        expect(listButton.attributes('type')).toBe('button');
        expect(gridButton.attributes('type')).toBe('button');
        expect(defaultButton.attributes('type')).toBe('button');
        expect(listButton.classes()).toContain('bg-indigo-500');

        await gridButton.trigger('click');
        await nextTick();

        expect(store.viewMode).toBe('grid');
        expect(gridButton.classes()).toContain('bg-indigo-500');
        expect(listButton.classes()).not.toContain('bg-indigo-500');

        await defaultButton.trigger('click');
        expect(store.viewMode).toBe('default');

        await listButton.trigger('click');
        expect(store.viewMode).toBe('list');

        const compareButton = buttonByText(wrapper, 'مقارنة');
        const singleButton = buttonByText(wrapper, 'مفرد');

        expect(compareButton.attributes('type')).toBe('button');
        expect(singleButton.attributes('type')).toBe('button');
        expect(listButton.attributes('aria-pressed')).toBe('true');
        expect(gridButton.attributes('aria-pressed')).toBe('false');
        expect(defaultButton.attributes('aria-pressed')).toBe('false');
        expect(compareButton.attributes('aria-pressed')).toBe('false');
        expect(singleButton.attributes('aria-pressed')).toBe('true');
        expect(compareButton.classes()).toContain('focus-visible:ring-indigo-400/60');

        await compareButton.trigger('click');
        await nextTick();

        expect(store.isCompareMode).toBe(true);
        expect(store.selectedVersionIds).toEqual([MANUSCRIPT.id, SIBLING.id]);
        expect(store.panelWidths).toEqual([50, 50]);
        expect(store.viewMode).toBe('list');
        expect(compareButton.attributes('aria-pressed')).toBe('true');
        expect(singleButton.attributes('aria-pressed')).toBe('false');

        await singleButton.trigger('click');

        expect(store.isCompareMode).toBe(false);
        expect(store.selectedVersionIds).toEqual([MANUSCRIPT.id]);
        expect(compareButton.attributes('aria-pressed')).toBe('false');
        expect(singleButton.attributes('aria-pressed')).toBe('true');
    });
});
