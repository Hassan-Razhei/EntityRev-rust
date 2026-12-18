// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import StudioAddButton from '../StudioAddButton.vue';
import type { NodeTypeOption } from '../../../composables/studioContracts';

const { insertNodeMock } = vi.hoisted(() => ({
    insertNodeMock: vi.fn(),
}));

vi.mock('../../../composables/useStudioContentProcess', () => ({
    useStudioContentProcess: () => ({ insertNode: insertNodeMock }),
}));

const NODE_TYPES: NodeTypeOption[] = [{ value: 'segment', label: 'مقطع' }];

let wrapper: ReturnType<typeof mountButton> | null = null;

const mountButton = (props: Record<string, unknown> = {}) =>
    mount(StudioAddButton, {
        props: {
            nodeTypes: NODE_TYPES,
            ...props,
        },
    });

const openForm = async () => {
    await wrapper!.find('button[title="إضافة عنصر هيكلي"]').trigger('click');
    await wrapper!.findAll('button').find((button) => button.text().includes('مقطع'))!.trigger('click');
    await wrapper!.find('input[placeholder="العنوان..."]').setValue('مقطع جديد');
};

const submit = async () => {
    await wrapper!
        .findAll('button')
        .find((button) => button.text().includes('تأكيد الإضافة'))!
        .trigger('click');
    await flushPromises();
};

beforeEach(() => {
    insertNodeMock.mockReset();
});

afterEach(() => {
    wrapper?.unmount();
    wrapper = null;
});

describe('StudioAddButton insert flow', () => {
    it('keeps the dropdown open and shows an inline error when insertion fails', async () => {
        insertNodeMock.mockResolvedValueOnce({ ok: false, message: 'فشل تجريبي' });

        wrapper = mountButton();
        await openForm();
        await submit();

        expect(insertNodeMock).toHaveBeenCalledWith('segment', 'مقطع جديد', null);
        expect(wrapper.find('[role="alert"]').text()).toContain('فشل تجريبي');
        expect(wrapper.text()).toContain('إضافة مقطع');
        expect(wrapper.emitted('insert-node')).toBeUndefined();
    });

    it('closes the dropdown and emits the payload after a successful insert', async () => {
        insertNodeMock.mockResolvedValueOnce({ ok: true, node: { id: 'node-1' } });

        wrapper = mountButton();
        await openForm();
        await submit();

        expect(wrapper.text()).not.toContain('إضافة مقطع');
        expect(wrapper.emitted('insert-node')).toEqual([[{ type: 'segment', title: 'مقطع جديد', time: null }]]);
    });

    it('clears a previous error when the dropdown is reopened', async () => {
        insertNodeMock.mockResolvedValueOnce({ ok: false, message: 'فشل تجريبي' });

        wrapper = mountButton();
        await openForm();
        await submit();

        expect(wrapper.find('[role="alert"]').exists()).toBe(true);

        await wrapper.find('button[title="إضافة عنصر هيكلي"]').trigger('click');
        await wrapper.find('button[title="إضافة عنصر هيكلي"]').trigger('click');

        expect(wrapper.find('[role="alert"]').exists()).toBe(false);
    });

    it('disables the submit button while the insert request is pending', async () => {
        let resolveInsert: (value: { ok: boolean }) => void = () => {};
        insertNodeMock.mockReturnValueOnce(
            new Promise((resolve) => {
                resolveInsert = resolve;
            }),
        );

        wrapper = mountButton();
        await openForm();

        const submitButton = wrapper.findAll('button').find((button) => button.text().includes('تأكيد الإضافة'))!;

        await submitButton.trigger('click');

        expect(submitButton.attributes('disabled')).toBeDefined();
        expect(submitButton.text()).toContain('جارٍ الإضافة');

        resolveInsert({ ok: true });
        await flushPromises();

        expect(wrapper.text()).not.toContain('إضافة مقطع');
    });

    it('formats a media time and sends it as seconds', async () => {
        insertNodeMock.mockResolvedValueOnce({ ok: true });

        wrapper = mountButton({ isMedia: true, currentTime: 65 });
        await wrapper.find('button[title="إضافة عنصر هيكلي"]').trigger('click');
        await wrapper.findAll('button').find((button) => button.text().includes('مقطع'))!.trigger('click');

        expect((wrapper.find('input[placeholder="العنوان..."]').element as HTMLInputElement).value).toBe(
            'مقطع عند 1:05',
        );

        await submit();

        expect(insertNodeMock).toHaveBeenCalledWith('segment', 'مقطع عند 1:05', 65);
    });
});
