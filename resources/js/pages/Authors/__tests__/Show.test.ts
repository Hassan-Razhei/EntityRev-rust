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

import AuthorsShow from '../Show.vue';

const makeAuthor = (overrides: Record<string, unknown> = {}) => ({
    id: 'author-1',
    serial_number: 9,
    full_name: 'أبو علي الحسين',
    famous_name: 'ابن سينا',
    kunya: 'أبو علي',
    laqab: 'الشيخ الرئيس',
    nisba: 'البخاري',
    slug: 'ibn-sina',
    birth_hijri_year: 370,
    death_hijri_year: 428,
    birth_gregorian_year: 980,
    death_gregorian_year: 1037,
    century_hijri: 5,
    madhab: 'حنفي',
    original_region: 'خراسان',
    bio: 'طبيب وفيلسوف مسلم.',
    viaf_id: 'VIAF-1',
    wikidata_id: 'Q1',
    is_verified: true,
    books_count: 2,
    manuscripts_count: 3,
    audios_count: 4,
    videos_count: 5,
    ...overrides,
});

const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };
const wrappers: Array<{ unmount: () => void }> = [];

const mountPage = (author = makeAuthor()) => {
    const wrapper = mount(AuthorsShow, {
        props: { author: author as never },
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

describe('Authors/Show', () => {
    it('renders the author details, relation counts and action links', () => {
        const wrapper = mountPage();

        expect(wrapper.text()).toContain('أبو علي الحسين');
        expect(wrapper.text()).toContain('ابن سينا');
        expect(wrapper.text()).toContain('أبو علي');
        expect(wrapper.text()).toContain('الشيخ الرئيس');
        expect(wrapper.text()).toContain('البخاري');
        expect(wrapper.text()).toContain('طبيب وفيلسوف مسلم.');
        expect(wrapper.text()).toContain('VIAF-1');
        expect(wrapper.text()).toContain('Q1');
        expect(wrapper.text()).toContain('موثّق');

        const production = wrapper.find('section:last-of-type');
        expect(production.exists()).toBe(true);
        const counts = wrapper.text();
        for (const value of ['2', '3', '4', '5']) {
            expect(counts).toContain(value);
        }

        const hrefs = wrapper.findAll('a').map((link) => link.attributes('href'));
        expect(hrefs).toContain('/authors/author-1/edit');
        expect(wrapper.findAll('button').some((button) => button.text() === 'حذف')).toBe(true);
    });

    it('deletes the author only when the shared confirmation resolves true', async () => {
        mocks.confirmAction.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
        const wrapper = mountPage();
        const deleteButton = wrapper.findAll('button').find((button) => button.text() === 'حذف')!;

        await deleteButton.trigger('click');
        await flushPromises();

        expect(mocks.confirmAction).toHaveBeenCalledWith({
            title: 'تأكيد الحذف',
            message: 'هل تريد حذف المؤلف «أبو علي الحسين»؟',
            confirmLabel: 'حذف',
            cancelLabel: 'إلغاء',
        });
        expect(mocks.routerDelete).not.toHaveBeenCalled();

        await deleteButton.trigger('click');
        await flushPromises();
        expect(mocks.routerDelete).toHaveBeenCalledWith('/authors/author-1');
    });
});
