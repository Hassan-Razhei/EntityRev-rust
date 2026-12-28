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

import TopicsShow from '../Show.vue';

const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };
const wrappers: Array<{ unmount: () => void }> = [];

const makeTopic = (overrides: Record<string, unknown> = {}) => ({
    id: 'topic-1',
    serial_number: 3,
    name: 'الفلسفة',
    slug: 'philosophy',
    description: 'وصف الموضوع',
    books_count: 1,
    books: [{ id: 'book-1', title: 'كتاب الشفاء' }],
    ...overrides,
});

const mountPage = (topic = makeTopic()) => {
    const wrapper = mount(TopicsShow, {
        props: {
            topic: topic as never,
            parent: null,
            children: [],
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

describe('Topics/Show linked books', () => {
    it('renders linked visible books with links and the count badge', () => {
        const wrapper = mountPage();
        const section = wrapper.find('[data-test="topic-books"]');

        expect(section.text()).toContain('1');
        expect(section.find('a').attributes('href')).toBe('/books/book-1');
        expect(section.find('a').text()).toContain('كتاب الشفاء');
    });

    it('renders the empty state when no books are linked', () => {
        const wrapper = mountPage(makeTopic({ books_count: 0, books: [] }));
        const section = wrapper.find('[data-test="topic-books"]');

        expect(section.text()).toContain('لا توجد كتب مرتبطة بهذا الموضوع.');
        expect(section.find('a').exists()).toBe(false);
    });

    it('deletes the topic after confirmation', async () => {
        mocks.confirmAction.mockResolvedValueOnce(true);
        const wrapper = mountPage();
        const destroy = wrapper.findAll('button').find((button) => button.text().trim() === 'حذف')!;

        await destroy.trigger('click');
        await flushPromises();

        expect(mocks.routerDelete).toHaveBeenCalledWith('/topics/topic-1');
    });
});
