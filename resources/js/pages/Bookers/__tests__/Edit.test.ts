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
import BookersEdit from '../Edit.vue';

const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };
const booker = {
    id: 'booker-1',
    name: 'ابن خلدون',
    full_name: 'عبد الرحمن بن خلدون',
    canonical_urn: null,
    booker_type: 'person',
    death_hijri_year: 808,
    country: 'تونس',
    bio: 'مؤرخ',
};
const types = [{ value: 'person', label: 'شخص' }];
const wrappers: Array<{ unmount: () => void }> = [];
const mountPage = () => {
    const wrapper = mount(BookersEdit, { props: { booker, types }, global: { stubs: { AppLayout: AppLayoutStub } } });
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

describe('Bookers/Edit form', () => {
    it('fills the form and patches the booker', async () => {
        const wrapper = mountPage();
        expect((wrapper.find('#full_name').element as HTMLInputElement).value).toBe('عبد الرحمن بن خلدون');
        await wrapper.find('#name').setValue('ابن خلدون المحدّث');
        await wrapper.find('#death_hijri_year').setValue('');
        await wrapper.find('form').trigger('submit');

        expect(mocks.post).not.toHaveBeenCalled();
        expect(mocks.patch).toHaveBeenCalledWith(
            '/bookers/booker-1',
            expect.objectContaining({
                name: 'ابن خلدون المحدّث',
                booker_type: 'person',
                death_hijri_year: '',
                country: 'تونس',
            }),
        );
    });
});
