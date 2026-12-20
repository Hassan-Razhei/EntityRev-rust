// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

const mocks = vi.hoisted(() => ({
    confirmAction: vi.fn(),
    request: vi.fn(),
}));

vi.mock('../../../../composables/confirmDialog', () => ({
    confirmAction: mocks.confirmAction,
}));

vi.mock('../../../../composables/systemApi', () => ({
    failureMessage: (reason: unknown) =>
        reason && typeof reason === 'object' && 'message' in reason
            ? String((reason as { message: unknown }).message)
            : 'تعذر إكمال الطلب.',
    request: mocks.request,
}));

import CommandsView from '../CommandsView.vue';

const wrappers: Array<{ unmount: () => void }> = [];

const mountView = () => {
    const wrapper = mount(CommandsView);
    wrappers.push(wrapper);

    return wrapper;
};

const buttonContaining = (wrapper: ReturnType<typeof mountView>, text: string) =>
    wrapper.findAll('button').find((button) => button.text().includes(text));

afterEach(() => {
    while (wrappers.length > 0) wrappers.pop()?.unmount();
    mocks.confirmAction.mockReset();
    mocks.request.mockReset();
    document.body.innerHTML = '';
});

describe('AdminDashboard CommandsView confirmation', () => {
    it('runs non-destructive commands without asking for confirmation', async () => {
        mocks.request.mockResolvedValueOnce({
            command: 'cache:clear',
            label: 'تفريغ ذاكرة التخزين المؤقت',
            output: 'Cache cleared.',
        });
        const wrapper = mountView();

        await buttonContaining(wrapper, 'تشغيل الأمر')!.trigger('click');
        await flushPromises();

        expect(mocks.confirmAction).not.toHaveBeenCalled();
        expect(mocks.request).toHaveBeenCalledWith('/api/system/run-command', 'POST', { command: 'cache:clear' });
        expect(wrapper.text()).toContain('Cache cleared.');
    });

    it('cancels a destructive command without calling the system endpoint', async () => {
        mocks.confirmAction.mockResolvedValueOnce(false);
        const wrapper = mountView();

        await buttonContaining(wrapper, 'بذر قاعدة البيانات')!.trigger('click');
        await buttonContaining(wrapper, 'تشغيل الأمر')!.trigger('click');
        await flushPromises();

        expect(mocks.confirmAction).toHaveBeenCalledWith({
            title: 'تأكيد التنفيذ',
            message: 'سيتم تنفيذ «بذر قاعدة البيانات» وقد تُكتب بيانات في قاعدة البيانات. هل تريد المتابعة؟',
            confirmLabel: 'تنفيذ',
            cancelLabel: 'إلغاء',
        });
        expect(mocks.request).not.toHaveBeenCalled();
        expect(wrapper.text()).toContain('لم يتم تشغيل أي أمر بعد.');
    });

    it('executes a destructive command after confirmation and shows its output', async () => {
        mocks.confirmAction.mockResolvedValueOnce(true);
        mocks.request.mockResolvedValueOnce({
            command: 'db:seed',
            label: 'بذر قاعدة البيانات',
            output: 'Seeded 10 rows.',
        });
        const wrapper = mountView();

        await buttonContaining(wrapper, 'بذر قاعدة البيانات')!.trigger('click');
        await buttonContaining(wrapper, 'تشغيل الأمر')!.trigger('click');
        await flushPromises();

        expect(mocks.confirmAction).toHaveBeenCalledTimes(1);
        expect(mocks.request).toHaveBeenCalledWith('/api/system/run-command', 'POST', { command: 'db:seed' });
        expect(wrapper.text()).toContain('Seeded 10 rows.');
        expect(wrapper.text()).toContain('نجح');
    });
});
