// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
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

const mountPage = (
    manuscripts = makeManuscripts(),
    props: { filters?: { q: string; status: string | null }; validation_error?: string | null } = {},
) => {
    const wrapper = mount(ManuscriptsIndex, {
        props: {
            manuscripts: manuscripts as never,
            filters: props.filters ?? { q: '', status: null },
            validation_error: props.validation_error ?? null,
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
    it('renders desktop rows, mobile cards and accessible search controls', () => {
        const wrapper = mountPage();

        expect(wrapper.text()).toContain('#00012');
        expect(wrapper.text()).toContain('رسالة في الحكمة');
        expect(wrapper.text()).toContain('ناسخ');
        expect(wrapper.text()).toContain('المكتبة الوطنية');
        expect(wrapper.text()).toContain('MS-1');
        expect(wrapper.text()).toContain('منشور');

        const desktop = wrapper.find('[data-test="manuscripts-desktop"]');
        const mobile = wrapper.find('[data-test="manuscripts-mobile"]');
        expect(desktop.text()).toContain('رسالة في الحكمة');
        expect(mobile.text()).toContain('رسالة في الحكمة');
        expect(mobile.text()).toContain('ناسخ');
        expect(mobile.text()).toContain('المكتبة الوطنية');
        expect(mobile.text()).toContain('MS-1');
        expect(mobile.text()).toContain('120');

        const hrefs = wrapper.findAll('a').map((link) => link.attributes('href'));
        expect(hrefs).toContain('/manuscripts/manuscript-1');
        expect(hrefs).toContain('/manuscripts/manuscript-1/edit');
        expect(hrefs).toContain('/manuscripts/manuscript-1/viewer');
        expect(hrefs).toContain('/manuscripts?page=2');

        const form = wrapper.find('form');
        expect(form.attributes('role')).toBe('search');
        expect(form.attributes('aria-label')).toBe('البحث في المخطوطات');
        expect(wrapper.find('label[for="manuscripts-search"]').text()).toBe('البحث في المخطوطات');
        expect(wrapper.find('label[for="manuscripts-status"]').text()).toBe('تصفية حسب الحالة');

        const input = wrapper.find('#manuscripts-search');
        expect(input.attributes('name')).toBe('q');
        expect(input.attributes('maxlength')).toBe('100');

        const select = wrapper.find('#manuscripts-status');
        expect(select.attributes('name')).toBe('status');
    });

    it('searches and filters with exact backend query keys and resets to an empty query', async () => {
        const wrapper = mountPage();
        const form = wrapper.find('form');

        await wrapper.find('#manuscripts-search').setValue('رسالة');
        await form.trigger('submit');

        expect(mocks.get).toHaveBeenLastCalledWith(
            '/manuscripts',
            { q: 'رسالة' },
            expect.objectContaining({ preserveState: true, replace: true, onFinish: expect.any(Function) }),
        );

        const firstOptions = mocks.get.mock.calls[0]![2] as { onFinish: () => void };
        firstOptions.onFinish();
        await flushPromises();

        await wrapper.find('#manuscripts-status').setValue('published');

        expect(mocks.get).toHaveBeenLastCalledWith(
            '/manuscripts',
            { q: 'رسالة', status: 'published' },
            expect.objectContaining({ preserveState: true, replace: true, onFinish: expect.any(Function) }),
        );

        const secondOptions = mocks.get.mock.calls[1]![2] as { onFinish: () => void };
        secondOptions.onFinish();
        await flushPromises();

        const reset = wrapper.findAll('button').find((button) => button.text() === 'إعادة تعيين')!;
        await reset.trigger('click');

        expect(mocks.get).toHaveBeenLastCalledWith(
            '/manuscripts',
            {},
            expect.objectContaining({ preserveState: true, replace: true, onFinish: expect.any(Function) }),
        );
        expect((wrapper.find('#manuscripts-search').element as HTMLInputElement).value).toBe('');
        expect((wrapper.find('#manuscripts-status').element as HTMLSelectElement).value).toBe('');
    });

    it('validates overlong terms locally and shows server validation errors', async () => {
        const wrapper = mountPage();
        const input = wrapper.find('#manuscripts-search');

        input.element.removeAttribute('maxlength');
        (input.element as HTMLInputElement).value = 'أ'.repeat(101);
        await input.trigger('input');
        await wrapper.find('form').trigger('submit');

        expect(mocks.get).not.toHaveBeenCalled();
        expect(wrapper.find('#manuscripts-search-error').text()).toContain('الحد الأقصى 100 حرف');
        expect(input.attributes('aria-invalid')).toBe('true');
        expect(input.attributes('aria-describedby')).toBe('manuscripts-search-error');

        const serverError = mountPage(makeManuscripts({ data: [], links: [], total: 0 }), {
            filters: { q: 'أ'.repeat(101), status: null },
            validation_error: 'كلمة البحث طويلة جدًا. الحد الأقصى 100 حرف.',
        });
        expect(serverError.find('#manuscripts-search-error').text()).toContain('الحد الأقصى 100 حرف');
        expect((serverError.find('#manuscripts-search').element as HTMLInputElement).value).toBe('أ'.repeat(101));
        expect(serverError.find('#manuscripts-search').attributes('aria-invalid')).toBe('true');
    });

    it('disables search and filter controls while processing and ignores duplicate submits', async () => {
        const wrapper = mountPage();
        const form = wrapper.find('form');
        const submit = form.find('button[type="submit"]');
        const select = wrapper.find('#manuscripts-status');
        const reset = wrapper.findAll('button').find((button) => button.text() === 'إعادة تعيين')!;

        await wrapper.find('#manuscripts-search').setValue('رسالة');
        await form.trigger('submit');

        expect(mocks.get).toHaveBeenCalledTimes(1);
        expect(submit.attributes('disabled')).toBeDefined();
        expect(submit.attributes('aria-busy')).toBe('true');
        expect(submit.text()).toContain('جارٍ البحث...');
        expect(form.attributes('aria-busy')).toBe('true');
        expect(select.attributes('disabled')).toBeDefined();
        expect(reset.attributes('disabled')).toBeDefined();

        await form.trigger('submit');
        expect(mocks.get).toHaveBeenCalledTimes(1);

        const options = mocks.get.mock.calls[0]![2] as { onFinish: () => void };
        options.onFinish();
        await flushPromises();

        expect(submit.attributes('disabled')).toBeUndefined();
        expect(submit.text()).toBe('بحث');
        expect(form.attributes('aria-busy')).toBeUndefined();
        expect(select.attributes('disabled')).toBeUndefined();
        expect(reset.attributes('disabled')).toBeUndefined();
    });

    it('renders the empty state on desktop and mobile when no manuscripts match', () => {
        const wrapper = mountPage(makeManuscripts({ data: [], links: [], total: 0 }));

        expect(wrapper.find('[data-test="manuscripts-desktop"]').text()).toContain('لا توجد مخطوطات مطابقة.');
        expect(wrapper.find('[data-test="manuscripts-mobile"]').text()).toContain('لا توجد مخطوطات مطابقة.');
    });

    it('adds reader and permission-gated studio quick links', () => {
        const reader = mountPage();
        const hrefs = reader.findAll('a').map((link) => link.attributes('href'));
        expect(hrefs).toContain('/reader/manuscript/risala');
        expect(hrefs).not.toContain('/studio/manuscript/risala');

        mocks.page.props.auth = { user: { can: { soft_delete: false, access_studio: true } } };
        expect(
            mountPage()
                .findAll('a')
                .map((link) => link.attributes('href')),
        ).toContain('/studio/manuscript/risala');
    });
});
