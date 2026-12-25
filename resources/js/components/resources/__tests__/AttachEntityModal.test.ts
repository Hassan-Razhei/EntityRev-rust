// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import AttachEntityModal from '../AttachEntityModal.vue';

const ENTITIES = [
    { entity_type: 'book', entity_type_label: 'كتاب', id: 'book-1', label: 'كتاب البداية' },
    { entity_type: 'book', entity_type_label: 'كتاب', id: 'book-2', label: 'كتاب الشفاء' },
    { entity_type: 'manuscript', entity_type_label: 'مخطوطة', id: 'manuscript-1', label: 'مخطوطة نادرة' },
    { entity_type: 'audio', entity_type_label: 'صوتي', id: 'audio-1', label: 'تسجيل صوتي' },
    { entity_type: 'video', entity_type_label: 'مرئي', id: 'video-1', label: 'مرئية تعليمية' },
];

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
    document.body.innerHTML = '';
});

function mountModal(overrides: Record<string, unknown> = {}) {
    const wrapper = mount(AttachEntityModal, {
        props: {
            open: true,
            targetType: 'series',
            targetId: 'series-1',
            targetLabel: 'السلسلة الأولى',
            entities: ENTITIES,
            ...overrides,
        } as never,
    });
    wrappers.push(wrapper);

    return wrapper;
}

const submitButton = (wrapper: ReturnType<typeof mountModal>) =>
    wrapper
        .findAll('button')
        .find((button) => button.text().includes('تأكيد الإضافة') || button.text().includes('جارٍ الإضافة'));

describe('AttachEntityModal', () => {
    it('renders the fixed target, entity types and real visible entity options', async () => {
        const wrapper = mountModal();

        const dialog = wrapper.find('[role="dialog"]');
        expect(dialog.exists()).toBe(true);
        expect(dialog.attributes('aria-modal')).toBe('true');
        expect(wrapper.find(`#${dialog.attributes('aria-labelledby')}`).text()).toBe('إضافة عنصر إلى السلسلة');
        expect(dialog.text()).toContain('السلسلة الأولى');

        const typeValues = wrapper
            .findAll('input[name="attach-entity-type"]')
            .map((radio) => radio.attributes('value'));
        expect(typeValues).toEqual(['book', 'manuscript', 'audio', 'video']);

        const options = wrapper
            .find('#attach-entity-id')
            .findAll('option')
            .map((option) => ({ value: option.attributes('value'), text: option.text() }));
        expect(options).toEqual([
            { value: '', text: 'اختر العنصر…' },
            { value: 'book-1', text: 'كتاب البداية' },
            { value: 'book-2', text: 'كتاب الشفاء' },
        ]);
        const positionInput = wrapper.find('#attach-entity-position');
        expect(positionInput.exists()).toBe(true);
        expect(positionInput.attributes('placeholder')).toBe('غير محسوم — اتركه فارغاً');

        await wrapper.find('input[name="attach-entity-type"][value="manuscript"]').setValue(true);
        const manuscriptOptions = wrapper
            .find('#attach-entity-id')
            .findAll('option')
            .map((option) => ({ value: option.attributes('value'), text: option.text() }));
        expect(manuscriptOptions).toEqual([
            { value: '', text: 'اختر العنصر…' },
            { value: 'manuscript-1', text: 'مخطوطة نادرة' },
        ]);
    });

    it('posts a series attach with the chosen entity and optional position, then emits attached', async () => {
        let resolveFetch: (response: Response) => void = () => {};
        fetchMock.mockReturnValueOnce(
            new Promise<Response>((resolve) => {
                resolveFetch = resolve;
            }),
        );

        const wrapper = mountModal();
        await wrapper.find('input[name="attach-entity-type"][value="audio"]').setValue(true);
        await wrapper.find('#attach-entity-id').setValue('audio-1');
        await wrapper.find('#attach-entity-position').setValue('3');
        await submitButton(wrapper)!.trigger('click');
        await wrapper.vm.$nextTick();

        expect(submitButton(wrapper)?.text()).toContain('جارٍ الإضافة');
        expect(submitButton(wrapper)?.attributes('disabled')).toBeDefined();
        expect(fetchMock).toHaveBeenCalledWith('/series/series-1/entities', {
            method: 'POST',
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'X-XSRF-TOKEN': 'csrf token',
            },
            body: JSON.stringify({ entity_type: 'audio', entity_id: 'audio-1', position: 3 }),
        });

        resolveFetch(
            jsonResponse({
                success: true,
                series_id: 'series-1',
                entity_id: 'audio-1',
                message: 'تمت إضافة العنصر إلى السلسلة بنجاح',
            }),
        );
        await flushPromises();

        expect(wrapper.find('[role="status"]').text()).toContain('تمت إضافة العنصر إلى السلسلة بنجاح');
        expect(wrapper.emitted('attached')).toEqual([
            [
                {
                    targetType: 'series',
                    targetId: 'series-1',
                    message: 'تمت إضافة العنصر إلى السلسلة بنجاح',
                },
            ],
        ]);
        expect(submitButton(wrapper)?.attributes('disabled')).toBeUndefined();
    });

    it('posts a collection attach without a position and shows no position field', async () => {
        fetchMock.mockResolvedValueOnce(
            jsonResponse({
                success: true,
                collection_id: 'collection-1',
                entity_id: 'manuscript-1',
                message: 'تمت إضافة العنصر إلى المجموعة بنجاح',
            }),
        );

        const wrapper = mountModal({
            targetType: 'collection',
            targetId: 'collection-1',
            targetLabel: 'المجموعة الأولى',
        });
        expect(wrapper.find('#attach-entity-position').exists()).toBe(false);

        await wrapper.find('input[name="attach-entity-type"][value="manuscript"]').setValue(true);
        await wrapper.find('#attach-entity-id').setValue('manuscript-1');
        await submitButton(wrapper)!.trigger('click');
        await flushPromises();

        expect(fetchMock).toHaveBeenCalledWith(
            '/collections/collection-1/entities',
            expect.objectContaining({
                method: 'POST',
                body: JSON.stringify({ entity_type: 'manuscript', entity_id: 'manuscript-1' }),
            }),
        );
        expect(wrapper.emitted('attached')).toEqual([
            [
                {
                    targetType: 'collection',
                    targetId: 'collection-1',
                    message: 'تمت إضافة العنصر إلى المجموعة بنجاح',
                },
            ],
        ]);
    });

    it('validates selection and position, and shows server errors without emitting attached', async () => {
        const wrapper = mountModal();

        await submitButton(wrapper)!.trigger('click');
        expect(wrapper.find('[role="alert"]').text()).toContain('يرجى اختيار العنصر.');
        expect(fetchMock).not.toHaveBeenCalled();

        await wrapper.find('#attach-entity-id').setValue('book-1');
        await wrapper.find('#attach-entity-position').setValue('0');
        await submitButton(wrapper)!.trigger('click');
        expect(wrapper.find('[role="alert"]').text()).toContain('ترتيب الموضع غير صالح.');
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
        await wrapper.find('#attach-entity-position').setValue('');
        await submitButton(wrapper)!.trigger('click');
        await flushPromises();

        expect(wrapper.find('[role="alert"]').text()).toContain('الكيان المحدد غير موجود.');
        expect(wrapper.emitted('attached')).toBeUndefined();
        expect(submitButton(wrapper)?.text()).toContain('تأكيد الإضافة');
        expect(submitButton(wrapper)?.attributes('disabled')).toBeUndefined();
    });

    it('disables submission when no real entities are offered', async () => {
        const wrapper = mountModal({ entities: [] });

        expect(wrapper.text()).toContain('لا توجد عناصر متاحة للضم.');
        expect(submitButton(wrapper)?.attributes('disabled')).toBeDefined();
        await submitButton(wrapper)!.trigger('click');
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('closes on Escape, outside click, and the cancel button', async () => {
        const wrapper = mountModal();

        await wrapper.find('[role="dialog"] > div').trigger('click');
        expect(wrapper.emitted('close')).toBeUndefined();

        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        await wrapper.vm.$nextTick();
        expect(wrapper.emitted('close')).toHaveLength(1);

        await wrapper.find('[role="dialog"]').trigger('click');
        expect(wrapper.emitted('close')).toHaveLength(2);

        const cancel = wrapper.findAll('button').find((button) => button.text().trim() === 'إلغاء');
        await cancel!.trigger('click');
        expect(wrapper.emitted('close')).toHaveLength(3);
    });
});
