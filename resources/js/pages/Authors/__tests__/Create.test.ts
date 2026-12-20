// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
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

import AuthorsCreate from '../Create.vue';

const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };
const wrappers: Array<{ unmount: () => void }> = [];

const mountPage = () => {
    const wrapper = mount(AuthorsCreate, {
        props: {},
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

describe('Authors/Create form', () => {
    it('submits coerced numbers and nulls for empty optional years', async () => {
        const wrapper = mountPage();

        await wrapper.find('#full_name').setValue('أبو علي الحسين');
        await wrapper.find('#famous_name').setValue('ابن سينا');
        await wrapper.find('#kunya').setValue('أبو علي');
        await wrapper.find('#century_hijri').setValue('5');
        await wrapper.find('#birth_hijri_year').setValue('');
        await wrapper.find('#death_hijri_year').setValue('428');
        await wrapper.find('#birth_gregorian_year').setValue('980');
        await wrapper.find('#death_gregorian_year').setValue('');
        await wrapper.find('input[type="checkbox"]').setValue(true);
        await wrapper.find('form').trigger('submit');

        expect(mocks.post).toHaveBeenCalledTimes(1);
        expect(mocks.patch).not.toHaveBeenCalled();
        expect(mocks.post).toHaveBeenCalledWith(
            '/authors',
            expect.objectContaining({
                full_name: 'أبو علي الحسين',
                famous_name: 'ابن سينا',
                kunya: 'أبو علي',
                century_hijri: 5,
                birth_hijri_year: null,
                death_hijri_year: 428,
                birth_gregorian_year: 980,
                death_gregorian_year: null,
                is_verified: true,
                laqab: '',
                nisba: '',
                madhab: '',
                original_region: '',
                bio: '',
                viaf_id: '',
                wikidata_id: '',
            }),
        );
    });

    it('renders server validation errors', async () => {
        const wrapper = mountPage();

        mocks.forms[0]!.errors.full_name = 'الاسم الكامل مطلوب';
        mocks.forms[0]!.errors.century_hijri = 'القرن غير صالح';
        await nextTick();

        expect(wrapper.text()).toContain('الاسم الكامل مطلوب');
        expect(wrapper.text()).toContain('القرن غير صالح');
    });
});
