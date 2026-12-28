// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

const routerDelete = vi.hoisted(() => vi.fn());
const page = vi.hoisted(() => ({
    props: {
        auth: {
            user: { can: { access_studio: false, curate_metadata: true, soft_delete: true } },
        } as { user: { can: Record<string, boolean> } | null } | null,
    },
}));

vi.mock('@inertiajs/vue3', () => ({
    Link: {
        name: 'Link',
        props: ['href'],
        template: '<a :href="href"><slot /></a>',
    },
    usePage: () => page,
    router: { delete: routerDelete },
}));

import BooksShow from '../Show.vue';

const makeBook = (overrides: Record<string, unknown> = {}) => ({
    id: 'book-1',
    serial_number: 3,
    title: 'كتاب الشفاء',
    subtitle: 'في الطب',
    original_title: 'الشقاء',
    slug: 'kitab-al-shifa',
    isbn: null,
    author: 'ابن سينا',
    author_death_hijri_year: 428,
    volumes_count: 2,
    pages_count: 300,
    status: 'published',
    is_restricted: false,
    ddc_number: null,
    lc_classification: null,
    abstract_text: 'ملخص',
    description: 'وصف الكتاب',
    cover_path: null,
    file_path: null,
    is_featured: false,
    views_count: 10,
    citations_count: 2,
    authors: [],
    categories: [],
    ...overrides,
});

const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };

const wrappers: Array<{ unmount: () => void }> = [];

const mountPage = (book = makeBook()) => {
    const wrapper = mount(BooksShow, {
        props: { book: book as never },
        global: { stubs: { AppLayout: AppLayoutStub } },
    });
    wrappers.push(wrapper);

    return wrapper;
};

afterEach(() => {
    while (wrappers.length > 0) {
        wrappers.pop()?.unmount();
    }
    vi.restoreAllMocks();
    routerDelete.mockReset();
    page.props.auth = { user: { can: { access_studio: false, curate_metadata: true, soft_delete: true } } };
    document.body.innerHTML = '';
});

describe('Books/Show actions', () => {
    it('renders the book details and reader/edit actions', () => {
        const wrapper = mountPage();

        expect(wrapper.text()).toContain('كتاب الشفاء');
        expect(wrapper.findAll('a').some((link) => link.text() === 'قراءة')).toBe(true);
        expect(wrapper.findAll('a').some((link) => link.text() === 'تعديل')).toBe(true);
        expect(wrapper.findAll('button').some((button) => button.text() === 'حذف')).toBe(true);
    });

    it('shows the Studio link only when the user can access the Studio', () => {
        const wrapper = mountPage();
        const studioLabel = 'تحرير في الأستوديو';

        expect(wrapper.findAll('a').some((link) => link.text() === studioLabel)).toBe(false);

        page.props.auth = { user: { can: { access_studio: true, curate_metadata: true, soft_delete: true } } };
        const permitted = mountPage();

        expect(permitted.text()).toContain(studioLabel);
        const studioLink = permitted.findAll('a').find((link) => link.text() === studioLabel);
        expect(studioLink?.attributes('href')).toBe('/studio/book/kitab-al-shifa');
        expect(permitted.findAll('a').some((link) => link.text() === 'قراءة')).toBe(true);
        expect(permitted.findAll('a').some((link) => link.text() === 'تعديل')).toBe(true);
    });

    it('hides the Studio link for guests and users without Studio access', () => {
        page.props.auth = { user: null };
        expect(mountPage().text()).not.toContain('تحرير في الأستوديو');

        page.props.auth = { user: { can: { access_studio: false, curate_metadata: true, soft_delete: true } } };
        expect(mountPage().text()).not.toContain('تحرير في الأستوديو');
    });
});
