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

import ManuscriptsShow from '../Show.vue';

const makeManuscript = (overrides: Record<string, unknown> = {}) => ({
    id: 'manuscript-1',
    serial_number: 12,
    title: 'كتاب الشفاء',
    original_title: 'الشقاء',
    copy_symbol: 'A',
    slug: 'kitab-al-shifa',
    status: 'published',
    completeness_status: 'complete',
    scribe: 'ابن سينا',
    copy_date: '1050هـ',
    copy_hijri_year: 1050,
    century: 5,
    script_type: 'نسخ',
    material_type: 'ورق',
    folios_count: 120,
    pages_count: 240,
    parts: 'جزآن',
    quires_count: 14,
    lines_per_page: 21,
    repository: 'المكتبة الوطنية',
    shelf_mark: 'MS-1',
    collection_name: 'مجموعة',
    country: 'سوريا',
    city: 'دمشق',
    incipit: 'البداية',
    explicit: 'النهاية',
    colophon: 'الكولوفون',
    inscriptions: 'وقف على المدرسة',
    cover_path: null,
    file_path: null,
    description: 'وصف المخطوطة',
    notes: 'ملاحظة',
    is_verified: true,
    is_autograph: false,
    is_restricted: false,
    views_count: 10,
    authors: [],
    categories: [],
    book: { id: 'book-1', title: 'الشفاء' },
    versions: [],
    ...overrides,
});

const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };

const wrappers: Array<{ unmount: () => void }> = [];

const mountPage = (manuscript = makeManuscript()) => {
    const wrapper = mount(ManuscriptsShow, {
        props: { manuscript: manuscript as never },
        global: { stubs: { AppLayout: AppLayoutStub } },
    });
    wrappers.push(wrapper);

    return wrapper;
};

const detailValue = (wrapper: ReturnType<typeof mountPage>, label: string): string | undefined => {
    const term = wrapper.findAll('dt').find((element) => element.text() === label);

    return term?.element.nextElementSibling?.textContent?.trim();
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

describe('Manuscripts/Show details', () => {
    it('renders the physical fields, inscriptions and linked book', () => {
        const wrapper = mountPage();

        expect(detailValue(wrapper, 'عدد الأجزاء')).toBe('جزآن');
        expect(detailValue(wrapper, 'عدد الكراسات')).toBe('14');
        expect(detailValue(wrapper, 'الأسطر في الصفحة')).toBe('21');
        expect(wrapper.text()).toContain('وقف على المدرسة');
        expect(wrapper.text()).toContain('القيود والبلاغات');

        const bookLink = wrapper.findAll('a').find((link) => link.attributes('href') === '/books/book-1');
        expect(bookLink?.text()).toBe('الشفاء');
        expect(detailValue(wrapper, 'رمز النسخة')).toBe('A');
    });

    it('renders fallback dashes when the optional fields and linked book are missing', () => {
        const wrapper = mountPage(
            makeManuscript({
                copy_symbol: null,
                parts: null,
                quires_count: null,
                lines_per_page: null,
                inscriptions: null,
                book: null,
            }),
        );

        expect(detailValue(wrapper, 'رمز النسخة')).toBe('—');
        expect(detailValue(wrapper, 'عدد الأجزاء')).toBe('—');
        expect(detailValue(wrapper, 'عدد الكراسات')).toBe('—');
        expect(detailValue(wrapper, 'الأسطر في الصفحة')).toBe('—');
        expect(detailValue(wrapper, 'الكتاب المرتبط')).toBe('—');
        expect(wrapper.findAll('a').some((link) => link.attributes('href')?.startsWith('/books/'))).toBe(false);
        expect(wrapper.text()).toContain('القيود والبلاغات');
    });
});

describe('Manuscripts/Show actions', () => {
    it('shows the Studio link only when the user can access the Studio', () => {
        const wrapper = mountPage();
        const studioLabel = 'تحرير في الأستوديو';

        expect(wrapper.findAll('a').some((link) => link.text() === studioLabel)).toBe(false);

        page.props.auth = { user: { can: { access_studio: true, curate_metadata: true, soft_delete: true } } };
        const permitted = mountPage();

        expect(permitted.text()).toContain(studioLabel);
        const studioLink = permitted.findAll('a').find((link) => link.text() === studioLabel);
        expect(studioLink?.attributes('href')).toBe('/studio/manuscript/kitab-al-shifa');
        expect(permitted.findAll('a').some((link) => link.text() === 'قراءة')).toBe(true);
        const viewerLink = permitted.findAll('a').find((link) => link.text() === 'العارض');
        expect(viewerLink?.attributes('href')).toBe('/manuscripts/manuscript-1/viewer');
        expect(viewerLink?.attributes('title')).toBe('فتح العارض ومقارنة النسخ');
        expect(permitted.findAll('a').some((link) => link.text() === 'تعديل')).toBe(true);
    });

    it('hides the Studio link for guests and users without Studio access', () => {
        page.props.auth = { user: null };
        expect(mountPage().text()).not.toContain('تحرير في الأستوديو');

        page.props.auth = { user: { can: { access_studio: false, curate_metadata: true, soft_delete: true } } };
        expect(mountPage().text()).not.toContain('تحرير في الأستوديو');
    });
});
