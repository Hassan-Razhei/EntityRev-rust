// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

const mocks = vi.hoisted(() => ({
    get: vi.fn(),
    delete: vi.fn(),
    post: vi.fn(),
    confirmAction: vi.fn(),
    page: { props: { auth: { user: { can: { soft_delete: true, access_studio: false } } } } },
}));
vi.mock('@inertiajs/vue3', () => ({
    Link: { name: 'Link', props: ['href'], template: '<a :href="href"><slot /></a>' },
    usePage: () => mocks.page,
    router: { get: mocks.get, delete: mocks.delete, post: mocks.post },
}));
vi.mock('../../../composables/confirmDialog', () => ({ confirmAction: mocks.confirmAction }));
import AudiosIndex from '../Index.vue';
const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };
const statuses = [{ value: 'draft', label: 'مسودة' }, { value: 'published', label: 'منشور' }];
const wrappers: Array<{ unmount: () => void }> = [];
const makeAudios = (overrides: Record<string, unknown> = {}) => ({
    data: [{ id: 'audio-1', serial_number: 12, title: 'الدرس الأول', subtitle: 'مقدمة', slug: 'lesson-one', speaker: 'ابن سينا', duration_ms: 65000, status: 'published' }],
    links: [{ url: '/audios?page=2', label: '2', active: false }], total: 2, ...overrides,
});
const mountPage = (audios = makeAudios()) => { const w = mount(AudiosIndex, { props: { audios: audios as never, filters: { q: '', status: null }, statuses }, global: { stubs: { AppLayout: AppLayoutStub } } }); wrappers.push(w); return w; };
afterEach(() => { while (wrappers.length > 0) wrappers.pop()?.unmount(); mocks.get.mockReset(); mocks.delete.mockReset(); mocks.confirmAction.mockReset(); mocks.page.props.auth = { user: { can: { soft_delete: true, access_studio: false } } }; document.body.innerHTML = ''; });
describe('Audios/Index', () => {
    it('renders rows, quick reader link and search/filter/reset', async () => {
        const wrapper = mountPage();
        expect(wrapper.text()).toContain('الدرس الأول');
        expect(wrapper.text()).toContain('#00012');
        expect(wrapper.text()).toContain('1:05');
        const hrefs = wrapper.findAll('a').map((link) => link.attributes('href'));
        expect(hrefs).toContain('/audios/audio-1');
        expect(hrefs).toContain('/reader/audio/lesson-one');
        expect(hrefs).not.toContain('/studio/audio/lesson-one');
        await wrapper.find('input[type="search"]').setValue('درس');
        await wrapper.find('select').setValue('published');
        await wrapper.find('form').trigger('submit');
        expect(mocks.get).toHaveBeenLastCalledWith('/audios', { q: 'درس', status: 'published' }, { preserveState: true, replace: true });
        await wrapper.findAll('button').find((b) => b.text() === 'إعادة تعيين')!.trigger('click');
        expect(mocks.get).toHaveBeenLastCalledWith('/audios', {}, { preserveState: true, replace: true });
        expect(mountPage(makeAudios({ data: [], links: [], total: 0 })).text()).toContain('لا توجد تسجيلات مطابقة.');
    });
    it('gates the studio link by permission and confirms deletes', async () => {
        mocks.page.props.auth = { user: { can: { soft_delete: true, access_studio: true } } };
        const wrapper = mountPage();
        expect(wrapper.findAll('a').map((link) => link.attributes('href'))).toContain('/studio/audio/lesson-one');
        mocks.confirmAction.mockResolvedValueOnce(true);
        await wrapper.findAll('button').find((b) => b.text() === 'حذف')!.trigger('click');
        await flushPromises();
        expect(mocks.delete).toHaveBeenCalledWith('/audios/audio-1');
    });
});
