// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

const mocks = vi.hoisted(() => ({
    get: vi.fn(),
    delete: vi.fn(),
    confirmAction: vi.fn(),
    page: { props: { auth: { user: { can: { soft_delete: false } } } } },
}));

vi.mock('@inertiajs/vue3', () => ({
    Link: {
        name: 'Link',
        props: ['href'],
        template: '<a :href="href"><slot /></a>',
    },
    usePage: () => mocks.page,
    router: { get: mocks.get, delete: mocks.delete },
}));

vi.mock('../../../composables/confirmDialog', () => ({
    confirmAction: mocks.confirmAction,
}));

import AuthorsIndex from '../Index.vue';

const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };
const wrappers: Array<{ unmount: () => void }> = [];

const makeAuthors = (overrides: Record<string, unknown> = {}) => ({
    data: [
        {
            id: 'author-1',
            full_name: 'ابن سينا',
            famous_name: 'الشيخ الرئيس',
            slug: 'ibn-sina',
            century_hijri: 5,
            madhab: 'حنفي',
            is_verified: true,
        },
    ],
    links: [{ url: '/authors?page=2', label: '2', active: false }],
    total: 2,
    ...overrides,
});

const mountPage = (authors = makeAuthors()) => {
    const wrapper = mount(AuthorsIndex, {
        props: { authors: authors as never, filters: { q: '' } },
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

describe('Authors/Index', () => {
    it('renders rows, verification badges and row links', () => {
        const wrapper = mountPage();

        expect(wrapper.text()).toContain('ابن سينا');
        expect(wrapper.text()).toContain('الشيخ الرئيس');
        expect(wrapper.text()).toContain('موثّق');

        const hrefs = wrapper.findAll('a').map((link) => link.attributes('href'));
        expect(hrefs).toContain('/authors/author-1');
        expect(hrefs).toContain('/authors/author-1/edit');
        expect(hrefs).toContain('/authors?page=2');
    });

    it('searches with the backend q query key and renders the empty state', async () => {
        const wrapper = mountPage();

        await wrapper.find('input[type="search"]').setValue('سينا');
        await wrapper.find('form').trigger('submit');

        expect(mocks.get).toHaveBeenCalledWith('/authors', { q: 'سينا' }, { preserveState: true, replace: true });

        const empty = mountPage(makeAuthors({ data: [], links: [], total: 0 }));
        expect(empty.text()).toContain('لا يوجد مؤلفون مطابقون.');
    });
});
