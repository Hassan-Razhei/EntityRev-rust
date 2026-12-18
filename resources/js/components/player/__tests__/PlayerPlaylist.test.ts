// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

import PlayerPlaylist from '../PlayerPlaylist.vue';

const IconStub = {
    name: 'PlayerIcon',
    props: ['name'],
    template: '<i :data-icon="name" />',
};

const SEGMENTS = [
    { id: 'seg-1', slug: 'one', title: 'Intro', start: 10, end: 20 },
    { id: 'seg-2', slug: 'two', title: 'Body', start: 30, end: 60 },
];

const wrappers: Array<{ unmount: () => void }> = [];

const flushUi = async () => {
    await nextTick();
    await nextTick();
};

const mountPlaylist = (props: Record<string, unknown> = {}) => {
    const wrapper = mount(PlayerPlaylist, {
        attachTo: document.body,
        props: {
            title: 'Lesson',
            segments: SEGMENTS,
            activeSlug: null,
            currentTime: 0,
            duration: 120,
            canManageSegments: true,
            ...props,
        },
        global: {
            stubs: { PlayerIcon: IconStub },
        },
    });
    wrappers.push(wrapper);

    return wrapper;
};

afterEach(() => {
    while (wrappers.length > 0) {
        wrappers.pop()?.unmount();
    }
    vi.restoreAllMocks();
    document.body.innerHTML = '';
});

describe('PlayerPlaylist list and navigation', () => {
    it('renders titles, segment labels, times and empty state', async () => {
        const wrapper = mountPlaylist({
            segments: [
                { id: 'seg-1', slug: 'one', label: 'Label', title: 'Title', start: 65, end: 80 },
                { id: 'seg-2', slug: 'two', start: 90 },
            ],
        });

        const rows = wrapper.findAll('.item');
        expect(rows).toHaveLength(2);
        expect(rows[0].text()).toContain('Label');
        expect(rows[0].text()).toContain('1:05');
        expect(rows[1].text()).toContain('مقطع غير مسمى');
        expect(rows[1].text()).toContain('1:30');

        await wrapper.setProps({ segments: [] });
        expect(wrapper.text()).toContain('No segments');
    });

    it('aligns the title according to its script and defaults to the full view label', async () => {
        const wrapper = mountPlaylist({ title: 'الدرس' });
        const title = wrapper.find('span[title="عرض كامل المحتوى"]');

        expect(title.text()).toBe('الدرس');
        expect(title.classes()).toContain('text-right');

        await wrapper.setProps({ title: 'Lesson' });
        expect(wrapper.find('span[title="عرض كامل المحتوى"]').classes()).toContain('text-left');

        await wrapper.setProps({ title: '' });
        expect(wrapper.find('span[title="عرض كامل المحتوى"]').text()).toBe('Original Full View');

        await wrapper.find('span[title="عرض كامل المحتوى"]').trigger('click');
        expect(wrapper.emitted('navigate-full')).toHaveLength(1);
    });

    it('selects a segment on click and marks the active one', async () => {
        const wrapper = mountPlaylist({ activeSlug: 'two' });

        const rows = wrapper.findAll('.item');
        expect(rows[0].attributes('data-active-segment')).toBe('false');
        expect(rows[1].attributes('data-active-segment')).toBe('true');
        expect(rows[1].classes()).toContain('text-lime-400');

        await rows[0].trigger('click');
        expect(wrapper.emitted('select')).toEqual([[SEGMENTS[0]]]);
    });

    it('scrolls the active segment into view on mount and when it changes', async () => {
        const scrollIntoView = vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(() => {});

        const wrapper = mountPlaylist({ activeSlug: 'two' });
        await flushUi();

        expect(scrollIntoView).toHaveBeenCalledWith({
            behavior: 'smooth',
            block: 'center',
            inline: 'nearest',
        });

        scrollIntoView.mockClear();
        await wrapper.setProps({ activeSlug: 'one' });
        await flushUi();

        expect(scrollIntoView).toHaveBeenCalledTimes(1);
    });

    it('toggles the segment tree visibility', async () => {
        const wrapper = mountPlaylist();

        expect(wrapper.findAll('.item')).toHaveLength(2);
        await wrapper
            .find('[data-icon="chevron-down"]')
            .element.parentElement!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        await nextTick();

        expect(wrapper.findAll('.item')).toHaveLength(0);
        expect(wrapper.find('[data-icon="chevron-right"]').exists()).toBe(true);

        await wrapper
            .find('[data-icon="chevron-right"]')
            .element.parentElement!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        await nextTick();
        expect(wrapper.findAll('.item')).toHaveLength(2);
    });

    it('emits close from the header button', async () => {
        const wrapper = mountPlaylist();

        await wrapper.find('[aria-label="إغلاق قائمة الفصول"]').trigger('click');
        expect(wrapper.emitted('close')).toHaveLength(1);
    });
});

describe('PlayerPlaylist segment management', () => {
    it('hides management controls when management is disabled', () => {
        const wrapper = mountPlaylist({ canManageSegments: false });

        expect(wrapper.find('[aria-label="إضافة مقطع"]').exists()).toBe(false);
        expect(wrapper.find('[aria-label="تعديل عنوان المقطع"]').exists()).toBe(false);
        expect(wrapper.find('[aria-label="حذف المقطع"]').exists()).toBe(false);
        expect(wrapper.find('[aria-label="إغلاق قائمة الفصول"]').exists()).toBe(true);
    });

    it('enables edit and delete only for the active segment and deletes it', async () => {
        const wrapper = mountPlaylist({ activeSlug: null });
        const edit = () => wrapper.find('button[aria-label="تعديل عنوان المقطع"]');
        const remove = () => wrapper.find('button[aria-label="حذف المقطع"]');

        expect(edit().attributes('disabled')).toBeDefined();
        expect(remove().attributes('disabled')).toBeDefined();

        await wrapper.setProps({ activeSlug: 'missing' });
        expect(edit().attributes('disabled')).toBeUndefined();
        expect(remove().attributes('disabled')).toBeDefined();

        await wrapper.setProps({ activeSlug: 'two' });
        expect(remove().attributes('disabled')).toBeUndefined();

        await remove().trigger('click');
        expect(wrapper.emitted('delete')).toEqual([[SEGMENTS[1]]]);
    });

    it('edits the active segment inline and saves title and time changes', async () => {
        const wrapper = mountPlaylist({ activeSlug: 'one' });

        await wrapper.find('button[aria-label="تعديل عنوان المقطع"]').trigger('click');
        await flushUi();

        const titleInput = wrapper.find<HTMLInputElement>('.player-edit-title-input');
        const row = wrapper.find('.item');
        const timeInput = row.findAll('input')[1];

        expect(titleInput.exists()).toBe(true);
        expect(titleInput.element.value).toBe('Intro');
        expect(timeInput.element.value).toBe('0:10');
        expect(document.activeElement).toBe(titleInput.element);

        await titleInput.setValue('  Renamed  ');
        await timeInput.setValue('1:05');
        await titleInput.trigger('keyup', { key: 'Enter' });

        expect(wrapper.emitted('update')).toEqual([
            [
                {
                    id: 'seg-1',
                    slug: 'one',
                    title: 'Renamed',
                    start: 65,
                    end: 20,
                },
            ],
        ]);
        expect(wrapper.find('.player-edit-title-input').exists()).toBe(false);
    });

    it('validates the edited time and blocks updates on errors', async () => {
        const wrapper = mountPlaylist({ activeSlug: 'one' });

        await wrapper.find('button[aria-label="تعديل عنوان المقطع"]').trigger('click');
        await flushUi();
        const timeInput = wrapper.findAll('.item input')[1];

        await timeInput.setValue('bad');
        await wrapper.find('.player-edit-title-input').trigger('keyup', { key: 'Enter' });
        expect(wrapper.text()).toContain('صيغة الوقت غير صحيحة');
        expect(wrapper.emitted('update')).toBeUndefined();

        await timeInput.setValue('2:01');
        await wrapper.find('.player-edit-title-input').trigger('keyup', { key: 'Enter' });
        expect(wrapper.text()).toContain('يتجاوز مدة الملف (2:00)');
        expect(wrapper.emitted('update')).toBeUndefined();

        await timeInput.setValue('0:10');
        await wrapper.find('.player-edit-title-input').trigger('keyup', { key: 'Enter' });
        expect(wrapper.emitted('update')).toBeUndefined();
        expect(wrapper.find('.player-edit-title-input').exists()).toBe(false);
    });

    it('cancels editing with escape or the cancel button', async () => {
        const wrapper = mountPlaylist({ activeSlug: 'one' });

        await wrapper.find('button[aria-label="تعديل عنوان المقطع"]').trigger('click');
        await flushUi();
        await wrapper.find('.player-edit-title-input').setValue('Changed');
        await wrapper.find('.player-edit-title-input').trigger('keyup', { key: 'Escape' });
        expect(wrapper.find('.player-edit-title-input').exists()).toBe(false);
        expect(wrapper.emitted('update')).toBeUndefined();

        await wrapper.find('button[aria-label="تعديل عنوان المقطع"]').trigger('click');
        await flushUi();
        await wrapper.find('.item button[title="إلغاء"]').trigger('click');
        expect(wrapper.find('.player-edit-title-input').exists()).toBe(false);
    });

    it('starts editing on double click without selecting the row', async () => {
        const wrapper = mountPlaylist();

        await wrapper.find('.item span[title="Intro"]').trigger('dblclick');
        await flushUi();

        expect(wrapper.find('.player-edit-title-input').exists()).toBe(true);
        expect(wrapper.emitted('select')).toBeUndefined();

        await wrapper.find('.item').trigger('click');
        expect(wrapper.emitted('select')).toBeUndefined();
    });

    it('adds a segment from the current time with validation and default title', async () => {
        const wrapper = mountPlaylist({ currentTime: 65 });

        await wrapper.find('[aria-label="إضافة مقطع"]').trigger('click');
        await flushUi();

        expect(wrapper.emitted('add')).toHaveLength(1);
        const titleInput = wrapper.find<HTMLInputElement>('[aria-label="عنوان المقطع"]');
        const timeInput = wrapper.find<HTMLInputElement>('[aria-label="وقت المقطع"]');
        expect(titleInput.element.value).toBe('');
        expect(timeInput.element.value).toBe('1:05');
        expect(document.activeElement).toBe(titleInput.element);

        await timeInput.setValue('bad');
        await wrapper.find('[aria-label="حفظ المقطع"]').trigger('click');
        expect(wrapper.find('[role="alert"]').text()).toContain('صيغة الوقت غير صحيحة');
        expect(wrapper.emitted('commit-add')).toBeUndefined();

        await timeInput.setValue('2:01');
        await wrapper.find('[aria-label="حفظ المقطع"]').trigger('click');
        expect(wrapper.find('[role="alert"]').text()).toContain('الوقت يتجاوز مدة الملف (الحد الأقصى: 2:00)');
        expect(wrapper.emitted('commit-add')).toBeUndefined();

        await timeInput.setValue('1:30');
        await titleInput.setValue('  New Segment  ');
        await titleInput.trigger('keyup', { key: 'Enter' });
        expect(wrapper.emitted('commit-add')).toEqual([[{ start: 90, title: 'New Segment' }]]);
        expect(wrapper.find('[aria-label="عنوان المقطع"]').exists()).toBe(false);

        await wrapper.find('[aria-label="إضافة مقطع"]').trigger('click');
        await flushUi();
        await wrapper.find('[aria-label="وقت المقطع"]').setValue('1:30');
        await wrapper.find('[aria-label="حفظ المقطع"]').trigger('click');
        expect(wrapper.emitted('commit-add')?.at(-1)).toEqual([{ start: 90, title: 'مقطع عند 1:30' }]);
    });

    it('cancels the add form and clears validation errors', async () => {
        const wrapper = mountPlaylist();

        await wrapper.find('[aria-label="إضافة مقطع"]').trigger('click');
        await flushUi();
        await wrapper.find('[aria-label="وقت المقطع"]').setValue('bad');
        await wrapper.find('[aria-label="حفظ المقطع"]').trigger('click');
        expect(wrapper.find('[role="alert"]').exists()).toBe(true);

        await wrapper.find('[aria-label="إلغاء إضافة المقطع"]').trigger('click');
        expect(wrapper.find('[aria-label="عنوان المقطع"]').exists()).toBe(false);

        await wrapper.find('[aria-label="إضافة مقطع"]').trigger('click');
        await flushUi();
        expect(wrapper.find('[role="alert"]').exists()).toBe(false);
    });
});
