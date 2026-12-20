// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

const mocks = vi.hoisted(() => ({
    post: vi.fn(),
    patch: vi.fn(),
    forms: [] as Array<{ errors: Record<string, string> }>,
}));

vi.mock('@inertiajs/vue3', async () => {
    const { reactive } = await import('vue');
    const Link = { name: 'Link', props: ['href'], template: '<a :href="href"><slot /></a>' };
    const useForm = (initial: Record<string, unknown>) => {
        let transformFn = (data: Record<string, unknown>) => data;
        const form = reactive({ ...initial, errors: {}, processing: false }) as Record<string, unknown>;
        form.transform = (callback: (data: Record<string, unknown>) => Record<string, unknown>) => {
            transformFn = callback;
            return form;
        };
        form.post = (url: string) => mocks.post(url, transformFn({ ...form }));
        form.patch = (url: string) => mocks.patch(url, transformFn({ ...form }));
        mocks.forms.push(form as { errors: Record<string, string> });
        return form;
    };
    return { Link, useForm };
});

import PublishersEdit from '../Edit.vue';

const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };
const publisher = {
    id: 'publisher-1',
    name: 'دار المعرفة',
    country_code: 'SA',
    city: 'الرياض',
    website_url: 'https://example.com',
    establishment_year: 1950,
    logo_path: 'logos/current.png',
    is_academic: true,
};
const wrappers: Array<{ unmount: () => void }> = [];

const mountPage = () => {
    const wrapper = mount(PublishersEdit, {
        props: { publisher },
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

describe('Publishers/Edit form', () => {
    it('fills fields and patches transformed data including the existing logo path', async () => {
        const wrapper = mountPage();
        expect((wrapper.find('#name').element as HTMLInputElement).value).toBe('دار المعرفة');
        expect((wrapper.find('#logo_path').element as HTMLInputElement).value).toBe('logos/current.png');

        await wrapper.find('#city').setValue('جدة');
        await wrapper.find('#establishment_year').setValue('');
        await wrapper.find('form').trigger('submit');

        expect(mocks.post).not.toHaveBeenCalled();
        expect(mocks.patch).toHaveBeenCalledWith(
            '/publishers/publisher-1',
            expect.objectContaining({
                name: 'دار المعرفة',
                city: 'جدة',
                establishment_year: null,
                logo_path: 'logos/current.png',
                is_academic: true,
            }),
        );
    });

    it('shows server validation errors for logo_path', async () => {
        const wrapper = mountPage();
        mocks.forms[0]!.errors.logo_path = 'صيغة الشعار غير مدعومة.';
        await wrapper.vm.$nextTick();
        expect(wrapper.text()).toContain('صيغة الشعار غير مدعومة.');
    });
});
