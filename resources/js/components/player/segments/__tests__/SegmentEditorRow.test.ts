// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vite-plus/test';

import SegmentEditorRow from '../SegmentEditorRow.vue';

const wrappers: Array<{ unmount: () => void }> = [];

const mountRow = (props: Record<string, unknown> = {}) => {
    const wrapper = mount(SegmentEditorRow, {
        props: {
            segment: { id: 'seg-1', slug: 'one', title: 'Intro', start: 10, end: 20 },
            index: 0,
            duration: 120,
            variant: 'audio',
            ...props,
        },
    });
    wrappers.push(wrapper);

    return wrapper;
};

const inputs = (wrapper: ReturnType<typeof mountRow>) => ({
    title: wrapper.find<HTMLInputElement>('input[aria-label="عنوان المقطع"], input[aria-label="عنوان المشهد"]'),
    start: wrapper.find<HTMLInputElement>('input[aria-label="وقت البداية"]'),
    end: wrapper.find<HTMLInputElement>('input[aria-label="وقت النهاية"]'),
    save: wrapper.findAll('button').find((button) => button.text() === 'حفظ')!,
    revert: wrapper.findAll('button').find((button) => button.text() === 'تراجع'),
});

afterEach(() => {
    while (wrappers.length > 0) {
        wrappers.pop()?.unmount();
    }
});

describe('SegmentEditorRow drafts and actions', () => {
    it('renders the segment title and formatted times', () => {
        const wrapper = mountRow({
            segment: { id: 'seg-1', title: 'Intro', start: 65, end: 90 },
        });
        const fields = inputs(wrapper);

        expect(fields.title.element.value).toBe('Intro');
        expect(fields.start.element.value).toBe('1:05');
        expect(fields.end.element.value).toBe('1:30');
        expect(fields.save.attributes('disabled')).toBeDefined();
        expect(fields.revert).toBeUndefined();
        expect(wrapper.find('button[title="انتقال إلى 1:05"]').text()).toContain('▶ 1:05');
    });

    it('uses label over title and leaves the end empty when missing', () => {
        const wrapper = mountRow({
            segment: { id: 'seg-1', label: 'Label', title: 'Title', start: 0 },
            duration: 0,
        });
        const fields = inputs(wrapper);

        expect(fields.title.element.value).toBe('Label');
        expect(fields.start.element.value).toBe('00:00');
        expect(fields.end.element.value).toBe('');
    });

    it('marks draft changes as dirty and reverts or resets on segment update', async () => {
        const wrapper = mountRow();
        const fields = inputs(wrapper);

        await fields.title.setValue('Changed');
        expect(wrapper.findAll('button').find((button) => button.text() === 'تراجع')).toBeDefined();
        expect(fields.save.attributes('disabled')).toBeUndefined();

        await wrapper
            .findAll('button')
            .find((button) => button.text() === 'تراجع')!
            .trigger('click');
        expect(fields.title.element.value).toBe('Intro');

        await fields.title.setValue('Changed');
        await wrapper.setProps({
            segment: { id: 'seg-1', slug: 'one', title: 'Fresh', start: 15, end: 30 },
        });
        await wrapper.vm.$nextTick();

        expect(fields.title.element.value).toBe('Fresh');
        expect(fields.start.element.value).toBe('0:15');
        expect(fields.end.element.value).toBe('0:30');
    });

    it('saves trimmed titles and parsed times and clears the end when blank', async () => {
        const segment = { id: 'seg-1', slug: 'one', title: 'Intro', start: 10, end: 20 };
        const wrapper = mountRow({ segment });
        const fields = inputs(wrapper);

        await fields.title.setValue('  Renamed  ');
        await fields.start.setValue('0:15');
        await fields.end.setValue('0:25');
        await fields.save.trigger('click');

        expect(wrapper.emitted('update')).toEqual([
            [{ id: 'seg-1', slug: 'one', title: 'Renamed', label: 'Renamed', start: 15, end: 25 }],
        ]);

        await fields.end.setValue('');
        await fields.save.trigger('click');
        expect(wrapper.emitted('update')?.at(-1)).toEqual([
            { id: 'seg-1', slug: 'one', title: 'Renamed', label: 'Renamed', start: 15, end: undefined },
        ]);
    });

    it('falls back to the existing title when the title draft is blank', async () => {
        const wrapper = mountRow();
        const fields = inputs(wrapper);

        await fields.title.setValue('   ');
        await fields.save.trigger('click');

        expect(wrapper.emitted('update')?.at(-1)).toEqual([
            {
                id: 'seg-1',
                slug: 'one',
                title: 'Intro',
                label: 'Intro',
                start: 10,
                end: 20,
            },
        ]);
    });

    it('validates start, end, duration and ordering errors', async () => {
        const wrapper = mountRow({ duration: 100 });
        const fields = inputs(wrapper);

        await fields.start.setValue('bad');
        expect(wrapper.text()).toContain('صيغة وقت البداية غير صحيحة');
        expect(fields.save.attributes('disabled')).toBeDefined();

        await fields.start.setValue('0:10');
        await fields.end.setValue('bad');
        expect(wrapper.text()).toContain('صيغة وقت النهاية غير صحيحة');

        await fields.end.setValue('1:50');
        expect(wrapper.text()).toContain('النهاية تتجاوز مدة الملف');

        await fields.end.setValue('0:05');
        expect(wrapper.text()).toContain('النهاية يجب أن تكون بعد البداية');

        await fields.start.setValue('2:00');
        await fields.end.setValue('');
        expect(wrapper.text()).toContain('البداية تتجاوز مدة الملف');

        await wrapper.find('button[title="حفظ التعديلات"]').trigger('click');
        expect(wrapper.emitted('update')).toBeUndefined();
    });

    it('emits seek, open and delete with the segment', async () => {
        const segment = { id: 'seg-1', slug: 'one', title: 'Intro', start: 10, end: 20 };
        const wrapper = mountRow({ segment });

        await wrapper.find('button[title="انتقال إلى 0:10"]').trigger('click');
        expect(wrapper.emitted('seek')).toEqual([[10]]);

        await wrapper.find('button[title="فتح تفريغ المقطع في المحرر"]').trigger('click');
        expect(wrapper.emitted('open')).toEqual([[segment]]);

        await wrapper.find('button[aria-label="حذف المقطع"]').trigger('click');
        expect(wrapper.emitted('delete')).toEqual([[segment]]);
    });
});

describe('SegmentEditorRow video variant', () => {
    it('renders the scene badge, labels and video-specific affordances', async () => {
        const segment = { id: 'scene-1', slug: 'scene', title: 'Scene', start: 5, end: 15 };
        const wrapper = mountRow({ segment, variant: 'video', index: 2, duration: 60 });

        expect(wrapper.text()).toContain('#3');
        expect(wrapper.find('input[aria-label="عنوان المشهد"]').exists()).toBe(true);
        expect(wrapper.find('input[aria-label="عنوان المشهد"]').attributes('placeholder')).toBe('عنوان المشهد...');
        expect(wrapper.find('button[aria-label="حذف المشهد"]').exists()).toBe(true);
        expect(wrapper.find('button[title="فتح المشهد في المحرر"]').exists()).toBe(true);
        expect(wrapper.find('button[title="انتقال إلى 0:05"]').exists()).toBe(true);
        expect(wrapper.find('.border-r-4').exists()).toBe(true);

        await wrapper.find('button[title="فتح المشهد في المحرر"]').trigger('click');
        await wrapper.find('button[aria-label="حذف المشهد"]').trigger('click');
        expect(wrapper.emitted('open')).toEqual([[segment]]);
        expect(wrapper.emitted('delete')).toEqual([[segment]]);
    });
});
