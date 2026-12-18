// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import type { Component } from 'vue';
import { describe, expect, it, vi } from 'vite-plus/test';

import PoetryNodeView from '../PoetryNodeView.vue';
import QuranicVerseView from '../QuranicVerseView.vue';

const nodeViewStub = {
    template: '<div><slot /></div>',
};

const mountNodeView = (component: Component, attrs: Record<string, unknown>) => {
    const updateAttributes = vi.fn();
    const deleteNode = vi.fn();
    const wrapper = mount(component, {
        props: {
            node: { attrs },
            updateAttributes,
            deleteNode,
        },
        global: { stubs: { NodeViewWrapper: nodeViewStub } },
    });

    return { wrapper, updateAttributes, deleteNode };
};

describe('Heritage node views', () => {
    it('updates Quran text attributes inline', async () => {
        const { wrapper, updateAttributes } = mountNodeView(QuranicVerseView, {
            text: '',
            surah: '',
            ayah: '',
        });

        await wrapper.find('textarea[aria-label="نص الآية"]').setValue('نص جديد');
        await wrapper.find('input[aria-label="اسم السورة"]').setValue('الفاتحة');
        await wrapper.find('input[aria-label="رقم الآية"]').setValue('2');

        expect(updateAttributes).toHaveBeenCalledWith({ text: 'نص جديد' });
        expect(updateAttributes).toHaveBeenCalledWith({ surah: 'الفاتحة' });
        expect(updateAttributes).toHaveBeenCalledWith({ ayah: '2' });
    });

    it('updates poetry sadr/ajuz attributes inline', async () => {
        const { wrapper, updateAttributes } = mountNodeView(PoetryNodeView, {
            sadr: '',
            ajuz: '',
            poet: '',
            source: '',
        });

        await wrapper.find('input[aria-label="صدر البيت"]').setValue('الصدر');
        await wrapper.find('input[aria-label="عجز البيت"]').setValue('العجز');
        await wrapper.find('input[aria-label="اسم الشاعر"]').setValue('الشاعر');
        await wrapper.find('input[aria-label="مصدر البيت"]').setValue('المصدر');

        expect(updateAttributes).toHaveBeenCalledWith({ sadr: 'الصدر' });
        expect(updateAttributes).toHaveBeenCalledWith({ ajuz: 'العجز' });
        expect(updateAttributes).toHaveBeenCalledWith({ poet: 'الشاعر' });
        expect(updateAttributes).toHaveBeenCalledWith({ source: 'المصدر' });
    });

    it('deletes the heritage node from its inline control', async () => {
        const { wrapper, deleteNode } = mountNodeView(QuranicVerseView, {
            text: '',
            surah: '',
            ayah: '',
        });

        await wrapper.find('button[aria-label="حذف الآية"]').trigger('click');

        expect(deleteNode).toHaveBeenCalled();
    });
});
