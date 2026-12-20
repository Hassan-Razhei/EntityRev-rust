// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

const mocks = vi.hoisted(() => ({
    post: vi.fn(),
    patch: vi.fn(),
    uploadResourceFile: vi.fn(),
    forms: [] as Array<{ errors: Record<string, string> }>,
}));

vi.mock('@inertiajs/vue3', async () => {
    const { reactive } = await import('vue');
    const Link = { name: 'Link', props: ['href'], template: '<a :href="href"><slot /></a>' };
    const useForm = (initial: Record<string, unknown>) => {
        let transformFn = (data: Record<string, unknown>) => data;
        const form = reactive({ ...initial, errors: {}, processing: false }) as Record<string, unknown>;
        const snapshot = () => {
            const { errors: _errors, processing: _processing, ...data } = form;
            return data;
        };
        form.transform = (callback: (data: Record<string, unknown>) => Record<string, unknown>) => {
            transformFn = callback;
            return form;
        };
        form.post = (url: string) => mocks.post(url, transformFn(snapshot()));
        form.patch = (url: string) => mocks.patch(url, transformFn(snapshot()));
        mocks.forms.push(form as { errors: Record<string, string> });
        return form;
    };
    return { Link, useForm };
});
import ShelvesCreate from '../Create.vue';

const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };
const wrappers: Array<{ unmount: () => void }> = [];
const mountPage = () => {
    const wrapper = mount(ShelvesCreate, { global: { stubs: { AppLayout: AppLayoutStub } } });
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

describe('Shelves/Create form', () => {
    it('submits shelf fields', async () => {
        const wrapper = mountPage();
        await wrapper.find('#name').setValue('رف التفسير');
        await wrapper.find('#library_name').setValue('المكتبة الوطنية');
        await wrapper.find('#hall_name').setValue('قاعة المخطوطات');
        await wrapper.find('#cabinet_number').setValue('C-12');
        await wrapper.find('#shelf_number').setValue('S-04');
        await wrapper.find('#description').setValue('وصف الرف');
        await wrapper.find('form').trigger('submit');

        expect(mocks.post).toHaveBeenCalledWith(
            '/shelves',
            expect.objectContaining({
                name: 'رف التفسير',
                library_name: 'المكتبة الوطنية',
                hall_name: 'قاعة المخطوطات',
                cabinet_number: 'C-12',
                shelf_number: 'S-04',
                description: 'وصف الرف',
            }),
        );
    });

    it('shows validation errors', async () => {
        const wrapper = mountPage();
        mocks.forms[0]!.errors.name = 'اسم الرف مطلوب.';
        await wrapper.vm.$nextTick();
        expect(wrapper.text()).toContain('اسم الرف مطلوب.');
    });
});
