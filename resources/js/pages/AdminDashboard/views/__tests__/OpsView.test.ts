// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

const mocks = vi.hoisted(() => ({
    request: vi.fn(),
}));

vi.mock('../../../../composables/systemApi', () => ({
    failureMessage: (reason: unknown) =>
        reason instanceof Error ? reason.message : 'تعذر إكمال الطلب.',
    request: mocks.request,
}));

import OpsView from '../OpsView.vue';

const wrappers: Array<{ unmount: () => void }> = [];

const listing = (path: string, parent: string | null = null) => ({
    root: '/storage',
    path,
    parent,
    items: [
        { name: 'media', path: path ? `${path}/media` : 'media', kind: 'directory', size: null },
        { name: 'readme.txt', path: path ? `${path}/readme.txt` : 'readme.txt', kind: 'file', size: 2048 },
    ],
});

const mountView = () => {
    const wrapper = mount(OpsView);
    wrappers.push(wrapper);

    return wrapper;
};

afterEach(() => {
    while (wrappers.length > 0) wrappers.pop()?.unmount();
    mocks.request.mockReset();
    document.body.innerHTML = '';
});

describe('AdminDashboard OpsView', () => {
    it('loads the storage listing on mount and navigates directories and breadcrumbs', async () => {
        mocks.request.mockResolvedValueOnce(listing(''));
        const wrapper = mountView();

        await flushPromises();
        expect(mocks.request).toHaveBeenCalledWith('/api/system/list-files', 'POST', { path: '' });
        expect(wrapper.text()).toContain('media');
        expect(wrapper.text()).toContain('readme.txt');
        expect(wrapper.text()).toContain('2.0 ك.ب');

        mocks.request.mockResolvedValueOnce(listing('media', ''));
        await wrapper.findAll('button').find((button) => button.text().includes('media'))!.trigger('click');
        await flushPromises();
        expect(mocks.request).toHaveBeenLastCalledWith('/api/system/list-files', 'POST', { path: 'media' });

        mocks.request.mockResolvedValueOnce(listing('media/media', 'media'));
        await wrapper.findAll('button').filter((button) => button.text().includes('media')).at(-1)!.trigger('click');
        await flushPromises();
        expect(mocks.request).toHaveBeenLastCalledWith('/api/system/list-files', 'POST', {
            path: 'media/media',
        });

        mocks.request.mockResolvedValueOnce(listing('', null));
        await wrapper.findAll('button').find((button) => button.text().trim() === 'التخزين')!.trigger('click');
        await flushPromises();
        expect(mocks.request).toHaveBeenLastCalledWith('/api/system/list-files', 'POST', { path: '' });
    });

    it('runs whitelisted shortcuts, shows output and errors, and emits command navigation', async () => {
        mocks.request.mockResolvedValueOnce(listing(''));
        mocks.request.mockResolvedValueOnce({
            command: 'cache:clear',
            label: 'تفريغ الكاش',
            output: 'Cache cleared.',
        });
        const wrapper = mountView();
        await flushPromises();

        await wrapper.findAll('button').find((button) => button.text().includes('تفريغ الكاش'))!.trigger('click');
        await flushPromises();
        expect(mocks.request).toHaveBeenLastCalledWith('/api/system/run-command', 'POST', {
            command: 'cache:clear',
        });
        expect(wrapper.text()).toContain('Cache cleared.');

        mocks.request.mockRejectedValueOnce(new Error('فشل الأمر'));
        await wrapper.findAll('button').find((button) => button.text().includes('اقتباس ملهم'))!.trigger('click');
        await flushPromises();
        expect(wrapper.text()).toContain('فشل الأمر');

        await wrapper.findAll('button').find((button) => button.text().includes('وحدة الأوامر الكاملة'))!.trigger('click');
        expect(wrapper.emitted('navigate')?.at(-1)).toEqual(['commands']);
    });

    it('shows file listing errors', async () => {
        mocks.request.mockRejectedValueOnce(new Error('تعذر جلب الملفات'));
        const wrapper = mountView();
        await flushPromises();

        expect(wrapper.text()).toContain('تعذر جلب الملفات');
    });
});
