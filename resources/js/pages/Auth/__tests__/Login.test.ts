// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

const mocks = vi.hoisted(() => ({ post: vi.fn(), reset: vi.fn(), forms: [] as Array<{ errors: Record<string, string> }> }));
vi.mock('@inertiajs/vue3', async () => {
    const { reactive } = await import('vue');
    const Head = { name: 'Head', props: ['title'], template: '<div />' };
    const useForm = (initial: Record<string, unknown>) => {
        const form = reactive({ ...initial, errors: {}, processing: false }) as Record<string, unknown>;
        form.reset = mocks.reset;
        form.post = (url: string, options?: { onFinish?: () => void }) => {
            mocks.post(url, { ...form });
            options?.onFinish?.();
        };
        mocks.forms.push(form as { errors: Record<string, string> });
        return form;
    };
    return { Head, useForm };
});
import AuthLogin from '../Login.vue';

const wrappers: Array<{ unmount: () => void }> = [];
const mountPage = () => {
    const wrapper = mount(AuthLogin, { props: { login_url: '/login', status: null } });
    wrappers.push(wrapper);
    return wrapper;
};
afterEach(() => {
    while (wrappers.length > 0) wrappers.pop()?.unmount();
    mocks.post.mockReset(); mocks.reset.mockReset(); mocks.forms.length = 0; document.body.innerHTML = '';
});

describe('Auth/Login form', () => {
    it('submits credentials to login_url and resets the password on finish', async () => {
        const wrapper = mountPage();
        await wrapper.find('#email').setValue('admin@example.test');
        await wrapper.find('#password').setValue('secret');
        await wrapper.find('#remember').setValue(true);
        await wrapper.find('form').trigger('submit');

        expect(mocks.post).toHaveBeenCalledWith('/login', expect.objectContaining({ email: 'admin@example.test', password: 'secret', remember: true }));
        expect(mocks.reset).toHaveBeenCalledWith('password');
    });

    it('shows validation errors', async () => {
        const wrapper = mountPage();
        mocks.forms[0]!.errors.email = 'بيانات الدخول غير صحيحة.';
        await wrapper.vm.$nextTick();
        expect(wrapper.text()).toContain('بيانات الدخول غير صحيحة.');
    });
});
