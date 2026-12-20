// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import AttachTaxonomyModal from '../AttachTaxonomyModal.vue';

const COLLECTIONS = [
    { id: 'collection-1', name: 'المجموعة الأولى' },
    { id: 'collection-2', name: 'المجموعة الثانية' },
];
const SERIES = [{ id: 'series-1', name: 'السلسلة الأولى' }];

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
});

afterEach(() => {
    while (wrappers.length > 0) wrappers.pop()?.unmount();
    vi.unstubAllGlobals();
    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT';
});

function mountModal(overrides: Record<string, unknown> = {}) {
    const wrapper = mount(AttachTaxonomyModal, {
        props: {
            open: true,
            row: { id: 'book-1', title: 'كتاب البداية' },
            entityType: 'book',
            collections: COLLECTIONS,
            series: SERIES,
            ...overrides,
        } as never,
    });
    wrappers.push(wrapper);

    return wrapper;
}

const submitButton = (wrapper: ReturnType<typeof mountModal>) =>
    wrapper
        .findAll('button')
        .find((button) => button.text().includes('تأكيد الضم') || button.text().includes('جارٍ الضم'));

describe('AttachTaxonomyModal', () => {
    it('renders an accessible dialog with the row label and real destination options', () => {
        const wrapper = mountModal();

        const dialog = wrapper.find('[role="dialog"]');
        expect(dialog.exists()).toBe(true);
        expect(dialog.attributes('aria-modal')).toBe('true');

        const titleId = dialog.attributes('aria-labelledby');
        expect(titleId).toBeTruthy();
        expect(wrapper.find(`#${titleId}`).text()).toBe('ضم إلى مجموعة أو سلسلة');
        expect(dialog.text()).toContain('كتاب البداية');

        const select = wrapper.find('#attach-target-id');
        const options = select
            .findAll('option')
            .map((option) => ({ value: option.attributes('value'), text: option.text() }));
        expect(options).toEqual([
            { value: '', text: 'اختر المجموعة…' },
            { value: 'collection-1', text: 'المجموعة الأولى' },
            { value: 'collection-2', text: 'المجموعة الثانية' },
        ]);
        expect(wrapper.find('input[type="text"]').exists()).toBe(false);
        expect(wrapper.find('#attach-position').exists()).toBe(false);

        expect(wrapper.find('label[for="attach-target-id"]').exists()).toBe(true);
    });

    it('switches to series destinations and exposes the optional position field', async () => {
        const wrapper = mountModal();

        await wrapper.find('input[name="attach-target-type"][value="series"]').setValue(true);
        await wrapper.vm.$nextTick();

        const options = wrapper
            .find('#attach-target-id')
            .findAll('option')
            .map((option) => ({ value: option.attributes('value'), text: option.text() }));
        expect(options).toEqual([
            { value: '', text: 'اختر السلسلة…' },
            { value: 'series-1', text: 'السلسلة الأولى' },
        ]);

        const position = wrapper.find('#attach-position');
        expect(position.exists()).toBe(true);
        expect(wrapper.find('label[for="attach-position"]').text()).toContain('ترتيب الموضع');
    });

    it('posts a collection attach request with CSRF and emits attached on success', async () => {
        let resolveFetch: (response: Response) => void = () => {};
        fetchMock.mockReturnValueOnce(
            new Promise<Response>((resolve) => {
                resolveFetch = resolve;
            }),
        );

        const wrapper = mountModal();
        await wrapper.find('#attach-target-id').setValue('collection-1');

        const button = submitButton(wrapper);
        expect(button).toBeTruthy();
        await button!.trigger('click');
        await wrapper.vm.$nextTick();

        const pending = submitButton(wrapper);
        expect(pending?.text()).toContain('جارٍ الضم');
        expect(pending?.attributes('disabled')).toBeDefined();
        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(fetchMock).toHaveBeenCalledWith('/collections/collection-1/entities', {
            method: 'POST',
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'X-XSRF-TOKEN': 'csrf token',
            },
            body: JSON.stringify({ entity_type: 'book', entity_id: 'book-1' }),
        });

        resolveFetch(
            jsonResponse({
                success: true,
                collection_id: 'collection-1',
                entity_id: 'book-1',
                message: 'تمت إضافة العنصر إلى المجموعة بنجاح',
            }),
        );
        await flushPromises();

        expect(wrapper.find('[role="status"]').text()).toContain('تمت إضافة العنصر إلى المجموعة بنجاح');
        expect(wrapper.emitted('attached')).toEqual([
            [
                {
                    targetType: 'collection',
                    targetId: 'collection-1',
                    message: 'تمت إضافة العنصر إلى المجموعة بنجاح',
                },
            ],
        ]);
        expect(submitButton(wrapper)?.attributes('disabled')).toBeUndefined();
    });

    it('posts a series attach request with the chosen position', async () => {
        fetchMock.mockResolvedValueOnce(
            jsonResponse({
                success: true,
                series_id: 'series-1',
                entity_id: 'book-1',
                message: 'تمت إضافة العنصر إلى السلسلة بنجاح',
            }),
        );

        const wrapper = mountModal();
        await wrapper.find('input[name="attach-target-type"][value="series"]').setValue(true);
        await wrapper.vm.$nextTick();
        await wrapper.find('#attach-target-id').setValue('series-1');
        await wrapper.find('#attach-position').setValue('3');
        await submitButton(wrapper)!.trigger('click');
        await flushPromises();

        expect(fetchMock).toHaveBeenCalledWith('/series/series-1/entities', {
            method: 'POST',
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'X-XSRF-TOKEN': 'csrf token',
            },
            body: JSON.stringify({ entity_type: 'book', entity_id: 'book-1', position: 3 }),
        });
        expect(wrapper.emitted('attached')).toEqual([
            [
                {
                    targetType: 'series',
                    targetId: 'series-1',
                    message: 'تمت إضافة العنصر إلى السلسلة بنجاح',
                },
            ],
        ]);
    });

    it('omits the position when the series position is left blank', async () => {
        fetchMock.mockResolvedValueOnce(
            jsonResponse({
                success: true,
                series_id: 'series-1',
                entity_id: 'audio-1',
                message: 'تمت إضافة العنصر إلى السلسلة بنجاح',
            }),
        );

        const wrapper = mountModal({
            row: { id: 'audio-1', title: 'تسجيل صوتي' },
            entityType: 'audio',
        });
        await wrapper.find('input[name="attach-target-type"][value="series"]').setValue(true);
        await wrapper.vm.$nextTick();
        await wrapper.find('#attach-target-id').setValue('series-1');
        await submitButton(wrapper)!.trigger('click');
        await flushPromises();

        expect(fetchMock).toHaveBeenCalledWith(
            '/series/series-1/entities',
            expect.objectContaining({
                body: JSON.stringify({ entity_type: 'audio', entity_id: 'audio-1' }),
            }),
        );
    });

    it('shows validation and server error messages without emitting attached', async () => {
        const wrapper = mountModal();

        await submitButton(wrapper)!.trigger('click');
        expect(wrapper.find('[role="alert"]').text()).toContain('يرجى اختيار الوجهة.');
        expect(fetchMock).not.toHaveBeenCalled();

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
        await wrapper.find('#attach-target-id').setValue('collection-1');
        await submitButton(wrapper)!.trigger('click');
        await flushPromises();

        expect(wrapper.find('[role="alert"]').text()).toContain('الكيان المحدد غير موجود.');
        expect(wrapper.emitted('attached')).toBeUndefined();
        expect(submitButton(wrapper)?.text()).toContain('تأكيد الضم');
        expect(submitButton(wrapper)?.attributes('disabled')).toBeUndefined();
    });

    it('disables submission when no real destinations are provided', async () => {
        const wrapper = mountModal({ collections: [], series: [] });

        expect(wrapper.find('[role="alert"]').exists()).toBe(false);
        expect(submitButton(wrapper)?.attributes('disabled')).toBeDefined();
        expect(wrapper.text()).toContain('لا توجد وجهات متاحة لضم العنصر.');
        await submitButton(wrapper)!.trigger('click');
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('closes on Escape, outside click, and the close button but not on inside clicks', async () => {
        const wrapper = mountModal();

        await wrapper.find('[role="dialog"]').trigger('click');
        expect(wrapper.emitted('close')).toHaveLength(1);

        await wrapper.find('#attach-taxonomy-title').trigger('click');
        expect(wrapper.emitted('close')).toHaveLength(1);

        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        await wrapper.vm.$nextTick();
        expect(wrapper.emitted('close')).toHaveLength(2);

        await wrapper.find('button[aria-label="إغلاق"]').trigger('click');
        expect(wrapper.emitted('close')).toHaveLength(3);
    });

    it('renders nothing when closed', () => {
        const wrapper = mountModal({ open: false });

        expect(wrapper.find('[role="dialog"]').exists()).toBe(false);
    });
});
