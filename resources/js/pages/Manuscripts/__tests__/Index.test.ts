// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

const mocks = vi.hoisted(() => ({
    get: vi.fn(),
    delete: vi.fn(),
    confirmAction: vi.fn(),
    page: { props: { auth: { user: { can: { soft_delete: false, access_studio: false } } } } },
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

import ManuscriptsIndex from '../Index.vue';

const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };
const statuses = [
    { value: 'draft', label: 'مسودة' },
    { value: 'published', label: 'منشور' },
];
const wrappers: Array<{ unmount: () => void }> = [];

const makeManuscripts = (overrides: Record<string, unknown> = {}) => ({
    data: [
        {
            id: 'manuscript-1',
            serial_number: 12,
            title: 'رسالة في الحكمة',
            original_title: null,
            slug: 'risala',
            scribe: 'ناسخ',
            repository: 'المكتبة الوطنية',
            shelf_mark: 'MS-1',
            pages_count: 120,
            status: 'published',
        },
    ],
    links: [{ url: '/manuscripts?page=2', label: '2', active: false }],
    total: 2,
    ...overrides,
});

const mountPage = (manuscripts = makeManuscripts()) => {
    const wrapper = mount(ManuscriptsIndex, {
        props: {
            manuscripts: manuscripts as never,
            filters: { q: '', status: null },
            statuses,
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
    mocks.page.props.auth = { user: { can: { soft_delete: false, access_studio: false } } };
    document.body.innerHTML = '';
});

describe('Manuscripts/Index', () => {
    it('renders rows, formatted serials, status labels and row links', () => {
        const wrapper = mountPage();

        expect(wrapper.text()).toContain('#00012');
        expect(wrapper.text()).toContain('رسالة في الحكمة');
        expect(wrapper.text()).toContain('ناسخ');
        expect(wrapper.text()).toContain('المكتبة الوطنية');
        expect(wrapper.text()).toContain('MS-1');
        expect(wrapper.text()).toContain('منشور');

        const hrefs = wrapper.findAll('a').map((link) => link.attributes('href'));
        expect(hrefs).toContain('/manuscripts/manuscript-1');
        expect(hrefs).toContain('/manuscripts/manuscript-1/edit');
        expect(hrefs).toContain('/manuscripts/manuscript-1/viewer');
        expect(hrefs).toContain('/manuscripts?page=2');
    });

    it('searches and filters with exact backend query keys and resets to an empty query', async () => {
        const wrapper = mountPage();

        await wrapper.find('input[type="search"]').setValue('رسالة');
        await wrapper.find('select').setValue('published');
        await wrapper.find('form').trigger('submit');

        expect(mocks.get).toHaveBeenLastCalledWith(
            '/manuscripts',
            { q: 'رسالة', status: 'published' },
            { preserveState: true, replace: true },
        );

        const reset = wrapper.findAll('button').find((button) => button.text() === 'إعادة تعيين')!;
        await reset.trigger('click');

        expect(mocks.get).toHaveBeenLastCalledWith('/manuscripts', {}, { preserveState: true, replace: true });
        expect((wrapper.find('input[type="search"]').element as HTMLInputElement).value).toBe('');
        expect((wrapper.find('select').element as HTMLSelectElement).value).toBe('');
    });

    it('renders the empty state when no manuscripts match', () => {
        const wrapper = mountPage(makeManuscripts({ data: [], links: [], total: 0 }));

        expect(wrapper.text()).toContain('لا توجد مخطوطات مطابقة.');
    });

    it('adds reader and permission-gated studio quick links', () => {
        const reader = mountPage();
        const hrefs = reader.findAll('a').map((link) => link.attributes('href'));
        expect(hrefs).toContain('/reader/manuscript/risala');
        expect(hrefs).not.toContain('/studio/manuscript/risala');

        mocks.page.props.auth = { user: { can: { soft_delete: false, access_studio: true } } };
        expect(mountPage().findAll('a').map((link) => link.attributes('href'))).toContain('/studio/manuscript/risala');
    });
});
