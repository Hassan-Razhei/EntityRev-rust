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
import AuthRegister from '../Register.vue';

const wrappers: Array<{ unmount: () => void }> = [];
const mountPage = () => {
    const wrapper = mount(AuthRegister, { props: { register_url: '/register', login_url: '/login' } });
    wrappers.push(wrapper);
    return wrapper;
};
afterEach(() => {
    while (wrappers.length > 0) wrappers.pop()?.unmount();
    mocks.post.mockReset(); mocks.reset.mockReset(); mocks.forms.length = 0; document.body.innerHTML = '';
});

describe('Auth/Register form', () => {
    it('submits registration data and resets password fields', async () => {
        const wrapper = mountPage();
        await wrapper.find('#name').setValue('قارئ جديد');
        await wrapper.find('#email').setValue('reader@example.test');
        await wrapper.find('#password').setValue('secret-password');
        await wrapper.find('#password_confirmation').setValue('secret-password');
        await wrapper.find('form').trigger('submit');

        expect(mocks.post).toHaveBeenCalledWith('/register', expect.objectContaining({
            name: 'قارئ جديد', email: 'reader@example.test', password: 'secret-password', password_confirmation: 'secret-password',
        }));
        expect(mocks.reset).toHaveBeenCalledWith('password', 'password_confirmation');
        expect(wrapper.find('a[href="/login"]').exists()).toBe(true);
    });

    it('shows validation errors', async () => {
        const wrapper = mountPage();
        mocks.forms[0]!.errors.email = 'البريد مستخدم.';
        await wrapper.vm.$nextTick();
        expect(wrapper.text()).toContain('البريد مستخدم.');
    });
});
