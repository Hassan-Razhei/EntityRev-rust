// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

const mocks = vi.hoisted(() => ({
    page: {
        props: {
            auth: { user: { id: 'user-1', role: 'super_admin', can: { curate_metadata: true, soft_delete: true } } },
        },
    },
    routerDelete: vi.fn(),
    confirmAction: vi.fn(),
}));

vi.mock('@inertiajs/vue3', () => ({
    usePage: () => mocks.page,
    Link: {
        name: 'Link',
        props: ['href'],
        template: '<a :href="href"><slot /></a>',
    },
    router: { delete: mocks.routerDelete },
}));

vi.mock('../../../composables/confirmDialog', () => ({
    confirmAction: mocks.confirmAction,
}));

import CategoriesShow from '../Show.vue';

const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };
const wrappers: Array<{ unmount: () => void }> = [];

const makeCategory = (overrides: Record<string, unknown> = {}) => ({
    id: 'category-1',
    name: 'التاريخ',
    slug: 'history',
    description: 'وصف التصنيف',
    icon: null,
    color: null,
    depth: 1,
    order_index: 2,
    serial_number: 7,
    books_count: 1,
    manuscripts_count: 1,
    audios_count: 1,
    videos_count: 0,
    books: [{ id: 'book-1', title: 'كتاب الشفاء' }],
    manuscripts: [{ id: 'manuscript-1', title: 'مخطوطة نادرة' }],
    audios: [{ id: 'audio-1', title: 'درس صوتي' }],
    videos: [],
    ...overrides,
});

const mountPage = (category = makeCategory()) => {
    const wrapper = mount(CategoriesShow, {
        props: {
            category: category as never,
            parent: null,
            children: [{ id: 'child-1', name: 'فرعي' } as never],
        },
        global: { stubs: { AppLayout: AppLayoutStub } },
    });
    wrappers.push(wrapper);

    return wrapper;
};

afterEach(() => {
    while (wrappers.length > 0) wrappers.pop()?.unmount();
    mocks.routerDelete.mockReset();
    mocks.confirmAction.mockReset();
    document.body.innerHTML = '';
});

describe('Categories/Show linked content', () => {
    it('renders counts, linked content sections, links and empty states', () => {
        const wrapper = mountPage();

        expect(wrapper.text()).toContain('الإجمالي: 3');
        expect(wrapper.find('[data-test="content-group-books"] a').attributes('href')).toBe('/books/book-1');
        expect(wrapper.find('[data-test="content-group-manuscripts"] a').attributes('href')).toBe(
            '/manuscripts/manuscript-1',
        );
        expect(wrapper.find('[data-test="content-group-audios"] a').attributes('href')).toBe('/audios/audio-1');
        expect(wrapper.find('[data-test="content-group-videos"]').text()).toContain(
            'لا توجد تسجيلات مرئية مرتبطة بهذا التصنيف.',
        );
        expect(wrapper.find('[data-test="content-group-videos"] a').exists()).toBe(false);
        expect(wrapper.text()).toContain('فرعي');
    });

    it('deletes the category only after confirmation resolves true', async () => {
        mocks.confirmAction.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
        const wrapper = mountPage();
        const destroy = wrapper.findAll('button').find((button) => button.text().trim() === 'حذف')!;

        await destroy.trigger('click');
        await flushPromises();
        expect(mocks.confirmAction).toHaveBeenCalledWith({
            title: 'تأكيد الحذف',
            message: 'هل تريد حذف التصنيف «التاريخ»؟',
            confirmLabel: 'حذف',
            cancelLabel: 'إلغاء',
        });
        expect(mocks.routerDelete).not.toHaveBeenCalled();

        await destroy.trigger('click');
        await flushPromises();
        expect(mocks.routerDelete).toHaveBeenCalledWith('/categories/category-1');
    });
});
