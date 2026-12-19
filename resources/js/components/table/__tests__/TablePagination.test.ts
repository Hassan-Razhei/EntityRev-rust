// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { afterEach, describe, expect, it } from 'vite-plus/test';

import type { PageMeta } from '../../../composables/useAdminCockpit';
import TablePagination from '../TablePagination.vue';

const wrappers: Array<{ unmount: () => void }> = [];

afterEach(() => {
    while (wrappers.length > 0) wrappers.pop()?.unmount();
});

function meta(overrides: Partial<PageMeta> = {}): PageMeta {
    return {
        total: 250,
        per_page: 25,
        current_page: 1,
        last_page: 10,
        from: 1,
        to: 25,
        ...overrides,
    };
}

function mountPagination(overrides: Partial<PageMeta> = {}) {
    const wrapper = mount(TablePagination, {
        props: { meta: meta(overrides) },
    });
    wrappers.push(wrapper);

    return wrapper;
}

function summaryText(wrapper: ReturnType<typeof mountPagination>): string {
    return wrapper.find('p[aria-live="polite"]').text().replace(/\s+/g, ' ').trim();
}

function numberedButtons(wrapper: ReturnType<typeof mountPagination>) {
    return wrapper.findAll('button').filter((button) => /^\d+$/.test(button.text().trim()));
}

function findButton(wrapper: ReturnType<typeof mountPagination>, label: string) {
    return wrapper.findAll('button').find((button) => button.text().trim() === label);
}

function jumpInput(wrapper: ReturnType<typeof mountPagination>) {
    return wrapper.find('input[aria-label="الانتقال إلى صفحة"]');
}

function jumpButton(wrapper: ReturnType<typeof mountPagination>) {
    return findButton(wrapper, 'انتقال');
}

describe('TablePagination', () => {
    it('renders the from–to summary of the current page', () => {
        const wrapper = mountPagination({
            total: 500,
            per_page: 25,
            current_page: 10,
            last_page: 20,
            from: 226,
            to: 250,
        });

        expect(summaryText(wrapper)).toMatch(/عرض\s*226\s*–\s*250\s*من\s*500/);
    });

    it('renders the zero-total summary without an empty range', () => {
        const wrapper = mountPagination({
            total: 0,
            per_page: 25,
            current_page: 1,
            last_page: 1,
            from: null,
            to: null,
        });

        expect(summaryText(wrapper)).toBe('لا توجد نتائج لعرضها');
        expect(wrapper.text()).toContain('الصفحة 1 / 1');
    });

    it('renders numbered pages with gaps and marks the current page', () => {
        const wrapper = mountPagination({
            total: 500,
            per_page: 25,
            current_page: 10,
            last_page: 20,
            from: 226,
            to: 250,
        });

        expect(numberedButtons(wrapper).map((button) => button.text().trim())).toEqual(['1', '9', '10', '11', '20']);
        expect(wrapper.findAll('span[aria-hidden="true"]').filter((span) => span.text() === '…')).toHaveLength(2);

        const current = findButton(wrapper, '10');
        expect(current?.attributes('aria-current')).toBe('page');
        expect(findButton(wrapper, '9')?.attributes('aria-current')).toBeUndefined();
    });

    it('keeps the numbered list gap-free when there are seven pages or fewer', () => {
        const wrapper = mountPagination({ total: 125, current_page: 3, last_page: 5, from: 51, to: 75 });

        expect(numberedButtons(wrapper).map((button) => button.text().trim())).toEqual(['1', '2', '3', '4', '5']);
        expect(wrapper.findAll('span[aria-hidden="true"]').filter((span) => span.text() === '…')).toHaveLength(0);
    });

    it('disables previous on the first page and next on the last page', async () => {
        const first = mountPagination({ current_page: 1, last_page: 5, total: 125, to: 25 });

        expect((findButton(first, 'السابق')!.element as HTMLButtonElement).disabled).toBe(true);
        expect((findButton(first, 'التالي')!.element as HTMLButtonElement).disabled).toBe(false);

        await findButton(first, 'التالي')!.trigger('click');
        expect(first.emitted('update:page')).toEqual([[2]]);

        const last = mountPagination({ current_page: 5, last_page: 5, total: 125, from: 101, to: 125 });

        expect((findButton(last, 'السابق')!.element as HTMLButtonElement).disabled).toBe(false);
        expect((findButton(last, 'التالي')!.element as HTMLButtonElement).disabled).toBe(true);

        await findButton(last, 'السابق')!.trigger('click');
        expect(last.emitted('update:page')).toEqual([[4]]);
    });

    it('emits only when a numbered page differs from the current page', async () => {
        const wrapper = mountPagination({ current_page: 3, last_page: 5, total: 125, from: 51, to: 75 });

        await findButton(wrapper, '3')!.trigger('click');
        expect(wrapper.emitted('update:page')).toBeUndefined();

        await findButton(wrapper, '1')!.trigger('click');
        expect(wrapper.emitted('update:page')).toEqual([[1]]);
    });

    it('renders an accessible, bounded quick jump control', () => {
        const wrapper = mountPagination({ current_page: 2, last_page: 8, total: 200, from: 26, to: 50 });
        const input = jumpInput(wrapper);
        const button = jumpButton(wrapper);

        expect(wrapper.text()).toContain('الانتقال إلى صفحة');
        expect(input.exists()).toBe(true);
        expect(input.attributes('type')).toBe('number');
        expect(input.attributes('inputmode')).toBe('numeric');
        expect(input.attributes('min')).toBe('1');
        expect(input.attributes('max')).toBe('8');
        expect(input.attributes('aria-label')).toBe('الانتقال إلى صفحة');
        expect((input.element as HTMLInputElement).value).toBe('2');
        expect(button).toBeTruthy();
        expect(button!.attributes('type')).toBe('button');
    });

    it('emits the chosen page once when the jump button is clicked', async () => {
        const wrapper = mountPagination({ current_page: 2, last_page: 10, total: 250, from: 26, to: 50 });

        await jumpInput(wrapper).setValue('5');
        await jumpButton(wrapper)!.trigger('click');

        expect(wrapper.emitted('update:page')).toEqual([[5]]);
    });

    it('emits the chosen page when Enter is pressed in the jump input', async () => {
        const wrapper = mountPagination({ current_page: 2, last_page: 10, total: 250, from: 26, to: 50 });

        const input = jumpInput(wrapper);
        await input.setValue('7');
        await input.trigger('keydown.enter');

        expect(wrapper.emitted('update:page')).toEqual([[7]]);
    });

    it('emits nothing for empty, whitespace or non-numeric jump values', async () => {
        const wrapper = mountPagination({ current_page: 2, last_page: 10, total: 250, from: 26, to: 50 });
        const input = jumpInput(wrapper);
        const button = jumpButton(wrapper)!;

        for (const value of ['', '   ', 'abc']) {
            await input.setValue(value);
            await button.trigger('click');
        }

        expect(wrapper.emitted('update:page')).toBeUndefined();
    });

    it('clamps jump values below 1 to the first page', async () => {
        const wrapper = mountPagination({ current_page: 5, last_page: 10, total: 250, from: 101, to: 125 });

        await jumpInput(wrapper).setValue('0');
        await jumpButton(wrapper)!.trigger('click');

        expect(wrapper.emitted('update:page')).toEqual([[1]]);
    });

    it('clamps jump values above the last page to the last page', async () => {
        const wrapper = mountPagination({ current_page: 1, last_page: 10, total: 250, from: 1, to: 25 });

        await jumpInput(wrapper).setValue('99');
        await jumpButton(wrapper)!.trigger('click');

        expect(wrapper.emitted('update:page')).toEqual([[10]]);
        expect((jumpInput(wrapper).element as HTMLInputElement).value).toBe('10');
    });

    it('emits nothing when the requested page resolves to the current page', async () => {
        const wrapper = mountPagination({ current_page: 3, last_page: 10, total: 250, from: 51, to: 75 });
        const input = jumpInput(wrapper);

        await input.setValue('3');
        await jumpButton(wrapper)!.trigger('click');

        const last = mountPagination({ current_page: 10, last_page: 10, total: 250, from: 226, to: 250 });
        await jumpInput(last).setValue('50');
        await jumpButton(last)!.trigger('click');

        expect(wrapper.emitted('update:page')).toBeUndefined();
        expect(last.emitted('update:page')).toBeUndefined();
    });

    it('hides the jump control on a single page or with no rows', () => {
        const singlePage = mountPagination({ total: 25, current_page: 1, last_page: 1, from: 1, to: 25 });
        expect(jumpInput(singlePage).exists()).toBe(false);
        expect(jumpButton(singlePage)).toBeUndefined();

        const empty = mountPagination({ total: 0, current_page: 1, last_page: 1, from: null, to: null });
        expect(jumpInput(empty).exists()).toBe(false);

        const emptyWithStaleLastPage = mountPagination({
            total: 0,
            current_page: 1,
            last_page: 5,
            from: null,
            to: null,
        });
        expect(jumpInput(emptyWithStaleLastPage).exists()).toBe(false);
    });

    it('hides the jump control when props shrink to a single page', async () => {
        const wrapper = mountPagination({ current_page: 2, last_page: 10, total: 250, from: 26, to: 50 });
        expect(jumpInput(wrapper).exists()).toBe(true);

        await wrapper.setProps({
            meta: meta({ total: 20, current_page: 1, last_page: 1, from: 1, to: 20 }),
        });
        await nextTick();

        expect(jumpInput(wrapper).exists()).toBe(false);
    });

    it('resets the jump input when the current page changes', async () => {
        const wrapper = mountPagination({ current_page: 1, last_page: 10, total: 250, from: 1, to: 25 });
        const input = jumpInput(wrapper);

        await input.setValue('8');
        expect((input.element as HTMLInputElement).value).toBe('8');

        await wrapper.setProps({
            meta: meta({ current_page: 4, last_page: 10, total: 250, from: 76, to: 100 }),
        });
        await nextTick();
        expect((jumpInput(wrapper).element as HTMLInputElement).value).toBe('4');

        await jumpInput(wrapper).setValue('9');
        await wrapper.setProps({
            meta: meta({ current_page: 6, last_page: 10, total: 250, from: 126, to: 150 }),
        });
        await nextTick();
        expect((jumpInput(wrapper).element as HTMLInputElement).value).toBe('6');
    });

    it('handles last_page changes by clamping the input to the open page', async () => {
        const wrapper = mountPagination({ current_page: 6, last_page: 10, total: 250, from: 126, to: 150 });

        await jumpInput(wrapper).setValue('9');
        await wrapper.setProps({
            meta: meta({ current_page: 6, last_page: 4, total: 100, from: 76, to: 100 }),
        });
        await nextTick();

        expect((jumpInput(wrapper).element as HTMLInputElement).value).toBe('4');
    });
});
