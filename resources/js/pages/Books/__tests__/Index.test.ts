// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

const mocks = vi.hoisted(() => ({
    get: vi.fn(),
    delete: vi.fn(),
    confirmAction: vi.fn(),
    page: { props: { auth: { user: { can: { curate_metadata: true, soft_delete: true, access_studio: false } } } } },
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

import BooksIndex from '../Index.vue';

const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };
const wrappers: Array<{ unmount: () => void }> = [];

const makeBooks = (overrides: Record<string, unknown> = {}) => ({
    data: [
        {
            id: 'book-1',
            title: 'كتاب الشفاء',
            subtitle: null,
            slug: 'kitab-al-shifa',
            author: 'ابن سينا',
            status: 'published',
            volumes_count: 2,
            pages_count: 300,
        },
    ],
    links: [
        { url: null, label: '&laquo; السابق', active: false },
        { url: '/books?page=2', label: '2', active: false },
        { url: '/books?page=1', label: '1', active: true },
    ],
    total: 3,
    ...overrides,
});

const mountPage = (books = makeBooks()) => {
    const wrapper = mount(BooksIndex, {
        props: { books: books as never, filters: { q: '' } },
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
    mocks.page.props.auth = { user: { can: { curate_metadata: true, soft_delete: true, access_studio: false } } };
    document.body.innerHTML = '';
});

describe('Books/Index', () => {
    it('renders rows, status labels, row links and pagination links', () => {
        const wrapper = mountPage();

        expect(wrapper.text()).toContain('كتاب الشفاء');
        expect(wrapper.text()).toContain('ابن سينا');
        expect(wrapper.text()).toContain('منشور');
        expect(wrapper.text()).toContain('300');

        const hrefs = wrapper.findAll('a').map((link) => link.attributes('href'));
        expect(hrefs).toContain('/books/book-1');
        expect(hrefs).toContain('/books/book-1/edit');
        expect(hrefs).toContain('/books?page=2');
    });

    it('searches with the backend q query key', async () => {
        const wrapper = mountPage();

        await wrapper.find('input[type="search"]').setValue('الشفاء');
        await wrapper.find('form').trigger('submit');

        expect(mocks.get).toHaveBeenCalledWith('/books', { q: 'الشفاء' }, { preserveState: true, replace: true });
    });

    it('renders the empty state when no books match', () => {
        const wrapper = mountPage(makeBooks({ data: [], links: [], total: 0 }));

        expect(wrapper.text()).toContain('لا توجد كتب مطابقة.');
    });

    it('deletes a row only after the shared confirmation resolves true', async () => {
        mocks.confirmAction.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
        const wrapper = mountPage();
        const deleteButton = wrapper.findAll('button').find((button) => button.text() === 'حذف')!;

        await deleteButton.trigger('click');
        await flushPromises();

        expect(mocks.confirmAction).toHaveBeenCalledWith({
            title: 'تأكيد الحذف',
            message: 'هل تريد حذف هذا الكتاب؟',
            confirmLabel: 'حذف',
            cancelLabel: 'إلغاء',
        });
        expect(mocks.delete).not.toHaveBeenCalled();

        await deleteButton.trigger('click');
        await flushPromises();

        expect(mocks.delete).toHaveBeenCalledWith('/books/book-1');
    });

    it('hides create, edit and delete actions when the user lacks the abilities', () => {
        mocks.page.props.auth = { user: { can: { curate_metadata: false, soft_delete: false, access_studio: false } } };
        const wrapper = mountPage();
        const hrefs = wrapper.findAll('a').map((link) => link.attributes('href'));

        expect(hrefs).not.toContain('/books/create');
        expect(hrefs).not.toContain('/books/book-1/edit');
        expect(wrapper.findAll('button').some((button) => button.text() === 'حذف')).toBe(false);
        expect(hrefs).toContain('/books/book-1');
    });

    it('adds reader and permission-gated studio quick links', () => {
        const guest = mountPage();
        const guestHrefs = guest.findAll('a').map((link) => link.attributes('href'));
        expect(guestHrefs).toContain('/reader/book/kitab-al-shifa');
        expect(guestHrefs).not.toContain('/studio/book/kitab-al-shifa');

        mocks.page.props.auth = { user: { can: { curate_metadata: true, soft_delete: false, access_studio: true } } };
        const editor = mountPage();
        expect(editor.findAll('a').map((link) => link.attributes('href'))).toContain('/studio/book/kitab-al-shifa');
    });
});
