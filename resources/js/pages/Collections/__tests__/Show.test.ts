// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

const mocks = vi.hoisted(() => ({
    page: {
        props: {
            auth: { user: { id: 'user-1', role: 'super_admin', can: { curate_metadata: true, soft_delete: true } } },
        },
    },
    routerDelete: vi.fn(),
    reload: vi.fn(),
    confirmAction: vi.fn(),
}));

vi.mock('@inertiajs/vue3', () => ({
    usePage: () => mocks.page,
    Link: {
        name: 'Link',
        props: ['href'],
        template: '<a :href="href"><slot /></a>',
    },
    router: { delete: mocks.routerDelete, reload: mocks.reload },
}));

vi.mock('../../../composables/confirmDialog', () => ({
    confirmAction: mocks.confirmAction,
}));

import CollectionsShow from '../Show.vue';

const ENTITIES = [
    { entity_type: 'book', entity_type_label: 'كتاب', id: 'book-1', label: 'كتاب الشفاء' },
    { entity_type: 'manuscript', entity_type_label: 'مخطوطة', id: 'manuscript-1', label: 'مخطوطة نادرة' },
    { entity_type: 'audio', entity_type_label: 'صوتي', id: 'audio-1', label: 'درس صوتي' },
    { entity_type: 'video', entity_type_label: 'مرئي', id: 'video-1', label: 'محاضرة مرئية' },
];

const makeCollection = (overrides: Record<string, unknown> = {}) => ({
    id: 'collection-1',
    serial_number: 8,
    name: 'مختارات التراث',
    slug: 'mukhtarat',
    description: 'وصف المجموعة',
    is_public: true,
    items_count: 3,
    user: { id: 'user-1', name: 'أحمد' },
    books: [],
    manuscripts: [{ id: 'manuscript-1', title: 'مخطوطة نادرة' }],
    audios: [{ id: 'audio-1', title: 'درس صوتي' }],
    videos: [{ id: 'video-1', title: 'محاضرة مرئية' }],
    ...overrides,
});

const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };
const jsonResponse = (payload: unknown, ok = true, status = 200) =>
    ({
        ok,
        status,
        json: async () => payload,
    }) as unknown as Response;

let fetchMock: ReturnType<typeof vi.fn>;
const wrappers: Array<{ unmount: () => void }> = [];

beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    document.cookie = 'XSRF-TOKEN=csrf%20token';
    mocks.confirmAction.mockReset();
});

afterEach(() => {
    while (wrappers.length > 0) wrappers.pop()?.unmount();
    vi.unstubAllGlobals();
    mocks.routerDelete.mockReset();
    mocks.reload.mockReset();
    mocks.confirmAction.mockReset();
    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT';
    document.body.innerHTML = '';
});

const mountPage = (collection = makeCollection(), entities = ENTITIES) => {
    const wrapper = mount(CollectionsShow, {
        props: { collection: collection as never, entities: entities as never },
        global: { stubs: { AppLayout: AppLayoutStub } },
    });
    wrappers.push(wrapper);

    return wrapper;
};

const buttonByText = (wrapper: ReturnType<typeof mountPage>, text: string) =>
    wrapper.findAll('button').find((button) => button.text().trim() === text);

describe('Collections/Show contents and attach UI', () => {
    it('renders grouped linked contents, count badges and empty states', () => {
        const wrapper = mountPage();

        expect(wrapper.text()).toContain('مختارات التراث');
        expect(wrapper.text()).toContain('أحمد');
        expect(wrapper.text()).toContain('3');

        const books = wrapper.find('[data-test="content-group-books"]');
        expect(books.text()).toContain('0');
        expect(books.text()).toContain('لا توجد كتب مضافة إلى هذه المجموعة.');
        expect(books.find('a').exists()).toBe(false);

        const manuscriptLink = wrapper.find('[data-test="content-group-manuscripts"] a');
        expect(manuscriptLink.attributes('href')).toBe('/manuscripts/manuscript-1');
        expect(manuscriptLink.text()).toContain('مخطوطة نادرة');

        const audioLink = wrapper.find('[data-test="content-group-audios"] a');
        expect(audioLink.attributes('href')).toBe('/audios/audio-1');
        expect(audioLink.text()).toContain('درس صوتي');

        const videoLink = wrapper.find('[data-test="content-group-videos"] a');
        expect(videoLink.attributes('href')).toBe('/videos/video-1');
        expect(videoLink.text()).toContain('محاضرة مرئية');
    });

    it('opens the attach form and closes it without sending a request on cancel', async () => {
        const wrapper = mountPage();

        expect(wrapper.find('[role="dialog"]').exists()).toBe(false);
        await buttonByText(wrapper, 'إضافة عنصر')!.trigger('click');

        const dialog = wrapper.find('[role="dialog"]');
        expect(dialog.exists()).toBe(true);
        expect(dialog.text()).toContain('إضافة عنصر إلى المجموعة');
        expect(dialog.text()).toContain('مختارات التراث');

        await buttonByText(wrapper, 'إلغاء')!.trigger('click');
        expect(wrapper.find('[role="dialog"]').exists()).toBe(false);
        expect(fetchMock).not.toHaveBeenCalled();
        expect(mocks.reload).not.toHaveBeenCalled();
    });

    it('posts the chosen entity to the collection endpoint and reloads the collection prop', async () => {
        fetchMock.mockResolvedValueOnce(
            jsonResponse({
                success: true,
                collection_id: 'collection-1',
                entity_id: 'book-1',
                message: 'تمت إضافة العنصر إلى المجموعة بنجاح',
            }),
        );
        const wrapper = mountPage();

        await buttonByText(wrapper, 'إضافة عنصر')!.trigger('click');
        await wrapper.find('#attach-entity-id').setValue('book-1');
        await buttonByText(wrapper, 'تأكيد الإضافة')!.trigger('click');
        await flushPromises();

        expect(fetchMock).toHaveBeenCalledWith('/collections/collection-1/entities', {
            method: 'POST',
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'X-XSRF-TOKEN': 'csrf token',
            },
            body: JSON.stringify({ entity_type: 'book', entity_id: 'book-1' }),
        });
        expect(wrapper.find('[role="status"]').text()).toContain('تمت إضافة العنصر إلى المجموعة بنجاح');
        expect(mocks.reload).toHaveBeenCalledWith({ only: ['collection'] });
    });

    it('shows attach errors and does not reload props when the request fails', async () => {
        fetchMock.mockResolvedValueOnce(
            jsonResponse(
                {
                    message: 'الكيان المحدد غير موجود.',
                    errors: { entity_id: ['الكيان المحدد غير موجود.'] },
                },
                false,
                422,
            ),
        );
        const wrapper = mountPage();

        await buttonByText(wrapper, 'إضافة عنصر')!.trigger('click');
        await wrapper.find('#attach-entity-id').setValue('book-1');
        await buttonByText(wrapper, 'تأكيد الإضافة')!.trigger('click');
        await flushPromises();

        expect(wrapper.find('[role="alert"]').text()).toContain('الكيان المحدد غير موجود.');
        expect(mocks.reload).not.toHaveBeenCalled();
    });

    it('deletes the collection only when the shared confirmation resolves true', async () => {
        mocks.confirmAction.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
        const wrapper = mountPage();
        const deleteButton = buttonByText(wrapper, 'حذف')!;

        await deleteButton.trigger('click');
        await flushPromises();
        expect(mocks.confirmAction).toHaveBeenCalledWith({
            title: 'تأكيد الحذف',
            message: 'هل تريد حذف المجموعة «مختارات التراث»؟',
            confirmLabel: 'حذف',
            cancelLabel: 'إلغاء',
        });
        expect(mocks.routerDelete).not.toHaveBeenCalled();

        await deleteButton.trigger('click');
        await flushPromises();
        expect(mocks.routerDelete).toHaveBeenCalledWith('/collections/collection-1');
    });
});
