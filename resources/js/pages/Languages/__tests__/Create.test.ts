// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

const mocks = vi.hoisted(() => ({ post: vi.fn(), patch: vi.fn(), forms: [] as Array<{ errors: Record<string, string> }> }));
vi.mock('@inertiajs/vue3', async () => {
    const { reactive } = await import('vue');
    const Link = { name: 'Link', props: ['href'], template: '<a :href="href"><slot /></a>' };
    const useForm = (initial: Record<string, unknown>) => {
        const form = reactive({ ...initial, errors: {}, processing: false }) as Record<string, unknown>;
        form.transform = () => form;
        form.post = (url: string) => mocks.post(url, { ...form });
        form.patch = (url: string) => mocks.patch(url, { ...form });
        mocks.forms.push(form as { errors: Record<string, string> });
        return form;
    };
    return { Link, useForm };
});
import LanguagesCreate from '../Create.vue';

const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };
const directions: Array<{ value: 'rtl' | 'ltr'; label: string }> = [{ value: 'rtl', label: 'يمين إلى يسار' }, { value: 'ltr', label: 'يسار إلى يمين' }];
const wrappers: Array<{ unmount: () => void }> = [];
const mountPage = () => {
    const wrapper = mount(LanguagesCreate, { props: { directions }, global: { stubs: { AppLayout: AppLayoutStub } } });
    wrappers.push(wrapper);
    return wrapper;
};
afterEach(() => {
    while (wrappers.length > 0) wrappers.pop()?.unmount();
    mocks.post.mockReset();
    mocks.forms.length = 0;
    document.body.innerHTML = '';
});

describe('Languages/Create form', () => {
    it('submits language fields and active state', async () => {
        const wrapper = mountPage();
        await wrapper.find('#code').setValue('ar');
        await wrapper.find('#direction').setValue('ltr');
        await wrapper.find('#name_arabic').setValue('العربية');
        await wrapper.find('#name_native').setValue('العربية');
        await wrapper.find('input[type="checkbox"]').setValue(false);
        await wrapper.find('form').trigger('submit');

        expect(mocks.post).toHaveBeenCalledWith(
            '/languages',
            expect.objectContaining({
                code: 'ar',
                direction: 'ltr',
                name_arabic: 'العربية',
                name_native: 'العربية',
                is_active: false,
            }),
        );
    });

    it('shows validation errors', async () => {
        const wrapper = mountPage();
        mocks.forms[0]!.errors.code = 'رمز اللغة مطلوب.';
        await wrapper.vm.$nextTick();
        expect(wrapper.text()).toContain('رمز اللغة مطلوب.');
    });
});
