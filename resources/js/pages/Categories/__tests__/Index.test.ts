// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

const mocks = vi.hoisted(() => ({
    get: vi.fn(),
    delete: vi.fn(),
    post: vi.fn(),
    confirmAction: vi.fn(),
    page: { props: { auth: { user: { can: { soft_delete: true } } } } },
}));

vi.mock('@inertiajs/vue3', () => ({
    Link: { name: 'Link', props: ['href'], template: '<a :href="href"><slot /></a>' },
    usePage: () => mocks.page,
    router: { get: mocks.get, delete: mocks.delete, post: mocks.post },
}));
vi.mock('../../../composables/confirmDialog', () => ({ confirmAction: mocks.confirmAction }));
import CategoriesIndex from '../Index.vue';

const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };
const wrappers: Array<{ unmount: () => void }> = [];
const makeCategories = (overrides: Record<string, unknown> = {}) => ({
    data: [
        {
            id: 'category-1',
            name: 'التفسير',
            slug: 'tafsir',
            icon: '📚',
            color: null,
            depth: 1,
            order_index: 2,
            parent: { name: 'العلوم' },
        },
    ],
    links: [{ url: '/categories?page=2', label: '2', active: false }],
    total: 2,
    ...overrides,
});
const mountPage = (
    categories = makeCategories(),
    props: { filters?: { q: string }; validation_error?: string | null } = {},
) => {
    const wrapper = mount(CategoriesIndex, {
        props: {
            categories: categories as never,
            filters: props.filters ?? { q: '' },
            validation_error: props.validation_error ?? null,
        },
        global: { stubs: { AppLayout: AppLayoutStub } },
    });
    wrappers.push(wrapper);
    return wrapper;
};
afterEach(() => {
    while (wrappers.length > 0) wrappers.pop()?.unmount();
    mocks.get.mockReset();
    mocks.delete.mockReset();
    mocks.confirmAction.mockReset();
    document.body.innerHTML = '';
});

describe('Categories/Index', () => {
    it('renders parent, accessible search and empty state', async () => {
        const wrapper = mountPage();
        expect(wrapper.text()).toContain('التفسير');
        expect(wrapper.text()).toContain('العلوم');
        expect(wrapper.findAll('a').map((link) => link.attributes('href'))).toContain('/categories/category-1');

        const form = wrapper.find('form');
        const input = wrapper.find('#categories-search');
        expect(form.attributes('role')).toBe('search');
        expect(form.attributes('aria-label')).toBe('البحث في التصنيفات');
        expect(wrapper.find('label[for="categories-search"]').text()).toBe('البحث في التصنيفات');
        expect(input.attributes('name')).toBe('q');
        expect(input.attributes('maxlength')).toBe('100');

        await input.setValue('تفسير');
        await form.trigger('submit');
        expect(mocks.get).toHaveBeenCalledWith(
            '/categories',
            { q: 'تفسير' },
            expect.objectContaining({ preserveState: true, replace: true, onFinish: expect.any(Function) }),
        );

        const empty = mountPage(makeCategories({ data: [], links: [], total: 0 }));
        expect(empty.find('[data-test="categories-desktop"]').text()).toContain('لا توجد تصنيفات مطابقة.');
        expect(empty.find('[data-test="categories-mobile"]').text()).toContain('لا توجد تصنيفات مطابقة.');
    });

    it('labels every selection checkbox and keeps a large clickable target', () => {
        const wrapper = mountPage();
        const desktop = wrapper.find('[data-test="categories-desktop"]');
        const checkboxes = desktop.findAll('input[type="checkbox"]');

        expect(checkboxes).toHaveLength(2);
        expect(checkboxes[0]!.attributes('aria-label')).toBe('تحديد كل التصنيفات في الصفحة');
        expect(checkboxes[1]!.attributes('aria-label')).toBe('تحديد التفسير');
        expect(checkboxes.every((checkbox) => checkbox.element.closest('label') !== null)).toBe(true);
        for (const checkbox of wrapper.findAll('input[type="checkbox"]')) {
            expect(checkbox.attributes('aria-label')).toBeTruthy();
        }
    });

    it('validates overlong terms locally and shows server validation errors', async () => {
        const wrapper = mountPage();
        const input = wrapper.find('#categories-search');

        input.element.removeAttribute('maxlength');
        (input.element as HTMLInputElement).value = 'أ'.repeat(101);
        await input.trigger('input');
        await wrapper.find('form').trigger('submit');

        expect(mocks.get).not.toHaveBeenCalled();
        expect(wrapper.find('#categories-search-error').text()).toContain('الحد الأقصى 100 حرف');
        expect(input.attributes('aria-invalid')).toBe('true');

        const serverError = mountPage(makeCategories({ data: [], links: [], total: 0 }), {
            filters: { q: 'أ'.repeat(101) },
            validation_error: 'كلمة البحث طويلة جدًا. الحد الأقصى 100 حرف.',
        });
        expect(serverError.find('#categories-search-error').text()).toContain('الحد الأقصى 100 حرف');
        expect((serverError.find('#categories-search').element as HTMLInputElement).value).toBe('أ'.repeat(101));
        expect(serverError.find('#categories-search').attributes('aria-invalid')).toBe('true');
    });

    it('disables the search button while processing and ignores duplicate submits', async () => {
        const wrapper = mountPage();
        const form = wrapper.find('form');
        const button = form.find('button[type="submit"]');

        await wrapper.find('#categories-search').setValue('التفسير');
        await form.trigger('submit');

        expect(mocks.get).toHaveBeenCalledTimes(1);
        expect(button.attributes('disabled')).toBeDefined();
        expect(button.attributes('aria-busy')).toBe('true');
        expect(button.text()).toContain('جارٍ البحث...');
        expect(form.attributes('aria-busy')).toBe('true');

        await form.trigger('submit');
        expect(mocks.get).toHaveBeenCalledTimes(1);

        const options = mocks.get.mock.calls[0]![2] as { onFinish: () => void };
        options.onFinish();
        await flushPromises();

        expect(button.attributes('disabled')).toBeUndefined();
        expect(button.text()).toBe('بحث');
        expect(form.attributes('aria-busy')).toBeUndefined();
    });

    it('deletes after confirmation', async () => {
        mocks.confirmAction.mockResolvedValueOnce(true);
        const wrapper = mountPage();
        const desktop = wrapper.find('[data-test="categories-desktop"]');
        await desktop
            .findAll('button')
            .find((button) => button.text() === 'حذف')!
            .trigger('click');
        await flushPromises();
        expect(mocks.delete).toHaveBeenCalledWith('/categories/category-1');
    });
});
