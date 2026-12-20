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
import LanguagesEdit from '../Edit.vue';

const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };
const language = { id: 'language-1', code: 'ar', name_arabic: 'العربية', name_native: 'العربية', direction: 'rtl' as const, is_active: true };
const directions: Array<{ value: 'rtl' | 'ltr'; label: string }> = [{ value: 'rtl', label: 'يمين إلى يسار' }, { value: 'ltr', label: 'يسار إلى يمين' }];
const wrappers: Array<{ unmount: () => void }> = [];
const mountPage = () => {
    const wrapper = mount(LanguagesEdit, { props: { language, directions }, global: { stubs: { AppLayout: AppLayoutStub } } });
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

describe('Languages/Edit form', () => {
    it('fills the form and patches the language', async () => {
        const wrapper = mountPage();
        expect((wrapper.find('#name_arabic').element as HTMLInputElement).value).toBe('العربية');
        await wrapper.find('#name_arabic').setValue('العربية الفصحى');
        await wrapper.find('#direction').setValue('ltr');
        await wrapper.find('form').trigger('submit');

        expect(mocks.post).not.toHaveBeenCalled();
        expect(mocks.patch).toHaveBeenCalledWith(
            '/languages/language-1',
            expect.objectContaining({ code: 'ar', name_arabic: 'العربية الفصحى', direction: 'ltr', is_active: true }),
        );
    });
});
