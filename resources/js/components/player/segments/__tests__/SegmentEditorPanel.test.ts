// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vite-plus/test';

import SegmentEditorPanel from '../SegmentEditorPanel.vue';
import SegmentEditorRow from '../SegmentEditorRow.vue';

const SEGMENTS = [
    { id: 'seg-1', slug: 'one', title: 'Intro', start: 10, end: 20 },
    { id: 'seg-2', slug: 'two', title: 'Body', start: 30, end: 40 },
];

const wrappers: Array<{ unmount: () => void }> = [];

const mountPanel = (props: Record<string, unknown> = {}) => {
    const wrapper = mount(SegmentEditorPanel, {
        props: {
            variant: 'audio',
            segments: SEGMENTS,
            currentTime: 65,
            duration: 120,
            busy: false,
            ...props,
        },
    });
    wrappers.push(wrapper);

    return wrapper;
};

const openForm = async (wrapper: ReturnType<typeof mountPanel>) => {
    const button = wrapper.findAll('button').find((candidate) => candidate.text() === 'إضافة عند الموضع')!;
    await button.trigger('click');
    await wrapper.vm.$nextTick();
};

const formFields = (wrapper: ReturnType<typeof mountPanel>) => ({
    title: wrapper.find<HTMLInputElement>('input[aria-label="عنوان العنصر الجديد"]'),
    start: wrapper.find<HTMLInputElement>('input[aria-label="وقت البداية"]'),
    end: wrapper.find<HTMLInputElement>('input[aria-label="وقت النهاية"]'),
    submit: wrapper.find('button[type="submit"]'),
});

afterEach(() => {
    while (wrappers.length > 0) {
        wrappers.pop()?.unmount();
    }
});

describe('SegmentEditorPanel framing and rows', () => {
    it('renders the audio heading, count, playhead time and rows', () => {
        const wrapper = mountPanel();

        expect(wrapper.text()).toContain('تفريغ المقاطع الصوتية');
        expect(wrapper.text()).toContain('2');
        expect(wrapper.text()).toContain('1:05');
        expect(wrapper.findAllComponents(SegmentEditorRow)).toHaveLength(2);
        expect(wrapper.findComponent(SegmentEditorRow).props()).toMatchObject({
            duration: 120,
            variant: 'audio',
            index: 0,
        });
    });

    it('renders the video heading and empty state', async () => {
        const wrapper = mountPanel({ variant: 'video', segments: [] });

        expect(wrapper.text()).toContain('فهرسة المشاهد المرئية');
        expect(wrapper.text()).toContain('لا توجد مشاهد مؤرشفة. ابدأ بالتوثيق الآن.');
        expect(wrapper.findComponent(SegmentEditorRow).exists()).toBe(false);

        await wrapper.setProps({ variant: 'audio' });
        expect(wrapper.text()).toContain('لا توجد مقاطع مضافة بعد. ابدأ بإضافة أول مقطع!');
    });

    it('forwards row update, delete, seek and open events', async () => {
        const wrapper = mountPanel();
        const row = wrapper.findComponent(SegmentEditorRow);
        const segment = SEGMENTS[0];

        row.vm.$emit('update', segment);
        row.vm.$emit('delete', segment);
        row.vm.$emit('seek', 10);
        row.vm.$emit('open', segment);
        await wrapper.vm.$nextTick();

        expect(wrapper.emitted('update')).toEqual([[segment]]);
        expect(wrapper.emitted('delete')).toEqual([[segment]]);
        expect(wrapper.emitted('seek')).toEqual([[10]]);
        expect(wrapper.emitted('open')).toEqual([[segment]]);
    });

    it('blocks the add button while busy', () => {
        const wrapper = mountPanel({ busy: true });
        const add = wrapper.findAll('button').find((button) => button.text() === 'إضافة عند الموضع')!;

        expect(add.attributes('disabled')).toBeDefined();
    });
});

describe('SegmentEditorPanel add form', () => {
    it('opens prefilled for audio and cancels from the toggle button', async () => {
        const wrapper = mountPanel({ currentTime: 65 });
        await openForm(wrapper);

        const fields = formFields(wrapper);
        expect(fields.title.element.value).toBe('مقطع جديد');
        expect(fields.start.element.value).toBe('1:05');
        expect(fields.end.element.value).toBe('');
        expect(fields.title.attributes('placeholder')).toBe('عنوان المقطع...');

        const cancel = wrapper.findAll('button').find((button) => button.text() === 'إلغاء')!;
        await cancel.trigger('click');
        expect(wrapper.find('form').exists()).toBe(false);
        expect(wrapper.findAll('button').some((button) => button.text() === 'إضافة عند الموضع')).toBe(true);
    });

    it('prefills the video form with scene defaults', async () => {
        const wrapper = mountPanel({ variant: 'video', currentTime: 5 });
        await openForm(wrapper);

        const fields = formFields(wrapper);
        expect(fields.title.element.value).toBe('مشهد جديد');
        expect(fields.title.attributes('placeholder')).toBe('عنوان المشهد...');
        expect(fields.start.element.value).toBe('0:05');
    });

    it('validates fields before submitting', async () => {
        const wrapper = mountPanel({ duration: 100, currentTime: 10 });
        await openForm(wrapper);
        const fields = formFields(wrapper);

        await fields.start.setValue('bad');
        expect(wrapper.text()).toContain('صيغة وقت البداية غير صحيحة');
        expect(fields.submit.attributes('disabled')).toBeDefined();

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

        await fields.start.setValue('0:10');
        await fields.title.setValue('   ');
        expect(wrapper.text()).toContain('العنوان مطلوب');
        expect(fields.submit.attributes('disabled')).toBeDefined();

        await wrapper.find('form').trigger('submit');
        expect(wrapper.emitted('create')).toBeUndefined();
    });

    it('submits trimmed titles with parsed times and an optional end', async () => {
        const wrapper = mountPanel({ duration: 100, currentTime: 10 });
        await openForm(wrapper);
        let fields = formFields(wrapper);

        await fields.title.setValue('  New Part  ');
        await fields.start.setValue('0:10');
        await fields.end.setValue('0:25');
        await wrapper.find('form').trigger('submit');

        expect(wrapper.emitted('create')).toEqual([[{ title: 'New Part', start: 10, end: 25 }]]);
        expect(wrapper.find('form').exists()).toBe(false);

        await openForm(wrapper);
        fields = formFields(wrapper);
        await fields.title.setValue('Open Ended');
        await fields.start.setValue('0:10');
        await wrapper.find('form').trigger('submit');

        expect(wrapper.emitted('create')?.at(-1)).toEqual([{ title: 'Open Ended', start: 10, end: null }]);
    });

    it('disables submission while busy even with valid values', async () => {
        const wrapper = mountPanel({ busy: false });
        await openForm(wrapper);

        await wrapper.setProps({ busy: true });
        expect(formFields(wrapper).submit.attributes('disabled')).toBeDefined();
    });
});
