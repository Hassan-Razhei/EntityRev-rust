// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { afterEach, describe, expect, it } from 'vite-plus/test';

import TableToolbar from '../TableToolbar.vue';

const wrappers: Array<{ unmount: () => void }> = [];

afterEach(() => {
    while (wrappers.length > 0) wrappers.pop()?.unmount();
});

function mountToolbar(props: Record<string, unknown> = {}, slots: Record<string, string> = {}) {
    const wrapper = mount(TableToolbar, {
        props: {
            search: '',
            perPage: 25,
            ...props,
        } as never,
        slots,
    });
    wrappers.push(wrapper);

    return wrapper;
}

describe('TableToolbar', () => {
    it('shows the search field and page-size select by default', () => {
        const wrapper = mountToolbar();

        expect(wrapper.find('input[role="searchbox"]').exists()).toBe(true);
        expect(wrapper.find('select[aria-label="عدد الصفوف لكل صفحة"]').exists()).toBe(true);
        expect(wrapper.find('button').exists()).toBe(false);
    });

    it('emits debounced search on Enter and page-size changes', async () => {
        const wrapper = mountToolbar();

        const input = wrapper.find('input[role="searchbox"]');
        await input.setValue('كتاب');
        await input.trigger('keydown.enter');

        expect(wrapper.emitted('search')).toEqual([['كتاب']]);

        await wrapper.find('select[aria-label="عدد الصفوف لكل صفحة"]').setValue('50');

        expect(wrapper.emitted('update:perPage')).toEqual([[50]]);
    });

    it('emits search clear and active-filter clear', async () => {
        const wrapper = mountToolbar({ search: 'كتاب', activeFilters: true });
        await nextTick();

        await wrapper.find('button[aria-label="مسح البحث"]').trigger('click');
        expect(wrapper.emitted('search')).toEqual([['']]);

        const clear = wrapper.findAll('button').find((button) => button.text().trim() === 'مسح الفلاتر');
        expect(clear).toBeTruthy();
        await clear!.trigger('click');
        expect(wrapper.emitted('clear')).toHaveLength(1);
    });

    it('can hide the search field while keeping the per-page selector for static lists', () => {
        const wrapper = mountToolbar({ showSearch: false });

        expect(wrapper.find('input[role="searchbox"]').exists()).toBe(false);
        expect(wrapper.find('select[aria-label="عدد الصفوف لكل صفحة"]').exists()).toBe(true);
    });

    it('can hide the per-page selector', () => {
        const wrapper = mountToolbar({ showPerPage: false });

        expect(wrapper.find('select[aria-label="عدد الصفوف لكل صفحة"]').exists()).toBe(false);
    });

    it('hides the view-mode toggle when cards are unavailable', () => {
        const wrapper = mountToolbar();

        expect(wrapper.find('[role="group"][aria-label="طريقة العرض"]').exists()).toBe(false);
    });

    it('drops its standalone card chrome when embedded while keeping the controls', () => {
        const standalone = mountToolbar();

        expect(standalone.classes()).toContain('rounded-2xl');
        expect(standalone.classes()).toContain('border');
        expect(standalone.classes()).toContain('p-3');

        const embedded = mountToolbar({ embedded: true });

        expect(embedded.classes()).not.toContain('rounded-2xl');
        expect(embedded.classes()).not.toContain('border');
        expect(embedded.classes()).not.toContain('p-3');
        expect(embedded.find('input[role="searchbox"]').exists()).toBe(true);
        expect(embedded.find('select[aria-label="عدد الصفوف لكل صفحة"]').exists()).toBe(true);
    });

    it('renders the toolbar-actions slot next to the primary controls', () => {
        const wrapper = mountToolbar(
            { embedded: true },
            { 'toolbar-actions': '<button data-test="toolbar-action">إضافة</button>' },
        );
        const primaryRow = wrapper.element.querySelector(':scope > div');

        expect(primaryRow?.querySelector('input[role="searchbox"]')).toBeTruthy();
        expect(primaryRow?.querySelector('[data-test="toolbar-action"]')).toBeTruthy();
    });

    it('offers an accessible table/cards toggle and emits the chosen mode', async () => {
        const wrapper = mountToolbar({ cardsAvailable: true, viewMode: 'table' });
        const group = wrapper.find('[role="group"][aria-label="طريقة العرض"]');

        expect(group.exists()).toBe(true);
        const tableButton = group.findAll('button').find((button) => button.text().trim() === 'جدول');
        const cardsButton = group.findAll('button').find((button) => button.text().trim() === 'بطاقات');
        expect(tableButton).toBeTruthy();
        expect(cardsButton).toBeTruthy();
        expect(tableButton!.attributes('type')).toBe('button');
        expect(cardsButton!.attributes('type')).toBe('button');
        expect(tableButton!.attributes('aria-pressed')).toBe('true');
        expect(cardsButton!.attributes('aria-pressed')).toBe('false');

        await cardsButton!.trigger('click');
        expect(wrapper.emitted('update:viewMode')).toEqual([['cards']]);

        await wrapper.setProps({ viewMode: 'cards' });
        expect(tableButton!.attributes('aria-pressed')).toBe('false');
        expect(cardsButton!.attributes('aria-pressed')).toBe('true');

        await tableButton!.trigger('click');
        expect(wrapper.emitted('update:viewMode')).toEqual([['cards'], ['table']]);
    });
});
