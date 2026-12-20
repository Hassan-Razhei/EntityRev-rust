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
import BookersCreate from '../Create.vue';

const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };
const types = [
    { value: 'person', label: 'شخص' },
    { value: 'organization', label: 'مؤسسة' },
];
const wrappers: Array<{ unmount: () => void }> = [];
const mountPage = () => {
    const wrapper = mount(BookersCreate, { props: { types }, global: { stubs: { AppLayout: AppLayoutStub } } });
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

describe('Bookers/Create form', () => {
    it('submits contributor fields and keeps empty optional values', async () => {
        const wrapper = mountPage();
        await wrapper.find('#name').setValue('ابن خلدون');
        await wrapper.find('#booker_type').setValue('organization');
        await wrapper.find('#full_name').setValue('عبد الرحمن بن خلدون');
        await wrapper.find('#canonical_urn').setValue('urn:entityrev:booker:1');
        await wrapper.find('#death_hijri_year').setValue('808');
        await wrapper.find('#country').setValue('تونس');
        await wrapper.find('#bio').setValue('مؤرخ');
        await wrapper.find('form').trigger('submit');

        expect(mocks.post).toHaveBeenCalledWith(
            '/bookers',
            expect.objectContaining({
                name: 'ابن خلدون',
                booker_type: 'organization',
                full_name: 'عبد الرحمن بن خلدون',
                canonical_urn: 'urn:entityrev:booker:1',
                death_hijri_year: 808,
                country: 'تونس',
                bio: 'مؤرخ',
            }),
        );
    });

    it('shows field validation errors', async () => {
        const wrapper = mountPage();
        mocks.forms[0]!.errors.name = 'الاسم مطلوب.';
        await wrapper.vm.$nextTick();
        expect(wrapper.text()).toContain('الاسم مطلوب.');
    });
});
