// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

const mocks = vi.hoisted(() => ({
    post: vi.fn(),
    patch: vi.fn(),
    forms: [] as Array<{ errors: Record<string, string>; processing: boolean }>,
}));

vi.mock('@inertiajs/vue3', async () => {
    const { reactive } = await import('vue');

    interface MockForm {
        [key: string]: unknown;
        errors: Record<string, string>;
        processing: boolean;
        transform: (callback: (data: Record<string, unknown>) => Record<string, unknown>) => MockForm;
        post: (url: string) => void;
        patch: (url: string) => void;
    }

    const Link = {
        name: 'Link',
        props: ['href'],
        template: '<a :href="href"><slot /></a>',
    };

    const useForm = (initial: Record<string, unknown>) => {
        let transformFn = (data: Record<string, unknown>) => data;
        const form = reactive({ ...initial, errors: {}, processing: false }) as unknown as MockForm;
        const snapshot = () => {
            const { errors: _errors, processing: _processing, ...data } = form;

            return data;
        };

        form.transform = (callback) => {
            transformFn = callback;

            return form;
        };
        form.post = (url: string) => {
            mocks.post(url, transformFn(snapshot()));
        };
        form.patch = (url: string) => {
            mocks.patch(url, transformFn(snapshot()));
        };

        mocks.forms.push(form as unknown as { errors: Record<string, string>; processing: boolean });

        return form;
    };

    return { Link, useForm };
});

import AuthorsEdit from '../Edit.vue';

const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };
const wrappers: Array<{ unmount: () => void }> = [];

const makeAuthor = (overrides: Record<string, unknown> = {}) => ({
    id: 'author-1',
    full_name: 'أبو علي الحسين',
    famous_name: 'ابن سينا',
    kunya: 'أبو علي',
    laqab: 'الشيخ الرئيس',
    nisba: 'البخاري',
    century_hijri: 5,
    birth_hijri_year: 370,
    death_hijri_year: 428,
    birth_gregorian_year: 980,
    death_gregorian_year: 1037,
    madhab: 'حنفي',
    original_region: 'خراسان',
    bio: 'ترجمة',
    viaf_id: 'VIAF-1',
    wikidata_id: 'Q1',
    is_verified: false,
    ...overrides,
});

const mountPage = (author = makeAuthor()) => {
    const wrapper = mount(AuthorsEdit, {
        props: { author: author as never },
        global: { stubs: { AppLayout: AppLayoutStub } },
    });
    wrappers.push(wrapper);

    return wrapper;
};

afterEach(() => {
    while (wrappers.length > 0) wrappers.pop()?.unmount();
    mocks.post.mockReset();
    mocks.patch.mockReset();
    mocks.forms.length = 0;
    document.body.innerHTML = '';
});

describe('Authors/Edit form', () => {
    it('fills the form from props and patches coerced values', async () => {
        const wrapper = mountPage();

        expect((wrapper.find('#full_name').element as HTMLInputElement).value).toBe('أبو علي الحسين');
        expect((wrapper.find('#century_hijri').element as HTMLInputElement).value).toBe('5');

        await wrapper.find('#century_hijri').setValue('');
        await wrapper.find('#birth_hijri_year').setValue('371');
        await wrapper.find('#death_hijri_year').setValue('');
        await wrapper.find('#madhab').setValue('شافعي');
        await wrapper.find('input[type="checkbox"]').setValue(true);
        await wrapper.find('form').trigger('submit');

        expect(mocks.post).not.toHaveBeenCalled();
        expect(mocks.patch).toHaveBeenCalledTimes(1);
        expect(mocks.patch).toHaveBeenCalledWith(
            '/authors/author-1',
            expect.objectContaining({
                full_name: 'أبو علي الحسين',
                famous_name: 'ابن سينا',
                kunya: 'أبو علي',
                century_hijri: null,
                birth_hijri_year: 371,
                death_hijri_year: null,
                birth_gregorian_year: 980,
                death_gregorian_year: 1037,
                madhab: 'شافعي',
                is_verified: true,
            }),
        );
    });
});
