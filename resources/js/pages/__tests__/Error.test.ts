// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

const mocks = vi.hoisted(() => ({
    page: { props: {} as Record<string, unknown> },
}));

vi.mock('@inertiajs/vue3', () => ({
    Head: { name: 'Head', props: ['title'], template: '<div />' },
    Link: {
        name: 'Link',
        props: ['href', 'method', 'as'],
        template: '<a :href="href" :data-method="method"><slot /></a>',
    },
    usePage: () => mocks.page,
}));

import ErrorPage from '../Error.vue';

const wrappers: Array<{ unmount: () => void }> = [];

const mountError = (status: number, message = 'رسالة الخطأ') => {
    const wrapper = mount(ErrorPage, {
        props: { error: { status, message } },
    });
    wrappers.push(wrapper);

    return wrapper;
};

afterEach(() => {
    while (wrappers.length > 0) wrappers.pop()?.unmount();
    mocks.page = { props: {} };
    document.body.innerHTML = '';
});

describe('Error page', () => {
    it('renders a guest 403 with the appropriate heading and login link', () => {
        const wrapper = mountError(403, 'ليس لديك الصلاحية.');
        const links = wrapper.findAll('a');

        expect(wrapper.text()).toContain('403');
        expect(wrapper.text()).toContain('تصريح الوصول غير كافٍ');
        expect(wrapper.text()).toContain('ليس لديك الصلاحية.');
        expect(wrapper.find('[data-test="error-identity"]').exists()).toBe(false);
        expect(links).toHaveLength(1);
        expect(links[0]!.attributes('href')).toBe('/login');
        expect(wrapper.text()).not.toContain('تسجيل الخروج');
    });

    it('renders an authenticated super admin with identity, dashboard and logout links', () => {
        mocks.page = {
            props: {
                auth: {
                    user: {
                        name: 'مدير النظام',
                        email: 'admin@example.test',
                        role: 'super_admin',
                        role_label: 'مدير النظام الشامل',
                    },
                },
            },
        };
        const wrapper = mountError(404, 'العنصر المطلوب غير موجود.');

        expect(wrapper.text()).toContain('الصفحة غير موجودة');
        expect(wrapper.find('[data-test="error-identity"]').text()).toContain('مدير النظام');
        expect(wrapper.find('[data-test="error-identity"]').text()).toContain('admin@example.test');
        expect(wrapper.find('[data-test="error-role"]').text()).toBe('مدير النظام الشامل');
        expect(wrapper.find('[data-test="error-role"]').classes()).toContain('text-red-300');

        const links = wrapper.findAll('a');
        expect(links.some((link) => link.attributes('href') === '/superadmin/dashboard')).toBe(true);
        const logout = links.find((link) => link.text().includes('تسجيل الخروج'));
        expect(logout?.attributes('href')).toBe('/logout');
        expect(logout?.attributes('data-method')).toBe('post');
    });

    it('sends non-admin authenticated users to the dashboard and tolerates missing auth props', () => {
        mocks.page = {
            props: {
                auth: { user: { name: 'محرر', role: 'editor', role_label: 'محرر' } },
            },
        };
        const editor = mountError(403);
        expect(editor.findAll('a').some((link) => link.attributes('href') === '/dashboard')).toBe(true);

        mocks.page = { props: {} };
        const missingAuth = mountError(500, 'خطأ داخلي');
        expect(missingAuth.text()).toContain('حدث خطأ في الخادم');
        expect(missingAuth.find('[data-test="error-identity"]').exists()).toBe(false);
    });
});
