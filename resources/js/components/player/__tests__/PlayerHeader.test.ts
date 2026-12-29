// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

import PlayerHeader from '../PlayerHeader.vue';

const IconStub = {
    name: 'PlayerIcon',
    props: ['name'],
    template: '<i :data-icon="name" />',
};

const MenuStub = {
    name: 'PlayerMenu',
    props: ['isOpen'],
    emits: ['close', 'show-shortcuts'],
    template: '<div data-test="menu" :data-open="String(isOpen)" />',
};

const makeRecording = (id: string, symbol: string, overrides: Record<string, unknown> = {}) => ({
    id,
    slug: id,
    copy_symbol: symbol,
    title: `Title ${symbol}`,
    subtitle: `Subtitle ${symbol}`,
    src: `/${id}.mp3`,
    poster: null,
    durationHint: 60,
    formatLabel: 'MP3',
    channelsLabel: null,
    sampleRateLabel: null,
    ...overrides,
});

const wrappers: Array<{ unmount: () => void }> = [];

const mountHeader = (props: Record<string, unknown> = {}) => {
    const wrapper = mount(PlayerHeader, {
        props: {
            title: 'Title',
            isDocked: false,
            isIntegrated: false,
            isCollapsed: false,
            sizeMode: 'standard',
            embedded: false,
            formatLabel: null,
            ...props,
        },
        global: {
            stubs: {
                PlayerIcon: IconStub,
                PlayerMenu: MenuStub,
            },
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
});

describe('PlayerHeader window controls', () => {
    it('renders the title and all labelled window controls', () => {
        const wrapper = mountHeader({ title: 'Lesson', formatLabel: 'MP3' });

        expect(wrapper.find('.track-title').text()).toBe('Lesson');
        expect(wrapper.text()).toContain('MP3');
        expect(wrapper.find('[aria-label="إغلاق المشغّل"]').attributes('title')).toBe('Close');
        expect(wrapper.find('[aria-label="تغيير حجم المشغّل"]').attributes('title')).toBe('الحجم القياسي');
        expect(wrapper.find('[aria-label="تغيير حجم المشغّل"] [data-icon]').attributes('data-icon')).toBe('square');
        expect(wrapper.find('[aria-label="تصغير المشغّل"]').attributes('aria-pressed')).toBe('false');
        expect(wrapper.find('[aria-label="تثبيت أو تعويم المشغّل"]').attributes('aria-pressed')).toBe('false');
        expect(wrapper.find('[aria-label="تثبيت أو تعويم المشغّل"] [data-icon]').attributes('data-icon')).toBe(
            'pin-off',
        );
        expect(wrapper.find('.pot-logo').text()).toContain('EntPlayer');
    });

    it('shows the subtitle instead of the title and falls back when missing', async () => {
        const wrapper = mountHeader({ title: 'Lesson', subtitle: '  Intro  ', copySymbol: '001' });

        expect(wrapper.find('.track-title').text()).toBe('Intro');
        expect(wrapper.find('.copy-symbol').text()).toBe('001');

        await wrapper.setProps({ subtitle: null });
        expect(wrapper.find('.track-title').text()).toBe('Lesson');

        await wrapper.setProps({ subtitle: '   ' });
        expect(wrapper.find('.track-title').text()).toBe('Lesson');
    });

    it('shows the copy symbol as a badge beside the title only when present', async () => {
        const wrapper = mountHeader({ title: 'Lesson', copySymbol: '  ج-1  ' });

        const badge = wrapper.find('.copy-symbol');
        expect(badge.exists()).toBe(true);
        expect(badge.text()).toBe('ج-1');

        await wrapper.setProps({ copySymbol: null });
        expect(wrapper.find('.copy-symbol').exists()).toBe(false);

        await wrapper.setProps({ copySymbol: '   ' });
        expect(wrapper.find('.copy-symbol').exists()).toBe(false);
    });

    it('reflects size mode icons and labels', async () => {
        const wrapper = mountHeader({ sizeMode: 'mini' });
        const size = wrapper.find('[aria-label="تغيير حجم المشغّل"]');

        expect(size.attributes('title')).toBe('الحجم الصغير');
        expect(size.find('[data-icon]').attributes('data-icon')).toBe('minimize');
        expect(size.find('[data-icon]').classes()).toContain('text-yellow-500');

        await wrapper.setProps({ sizeMode: 'theater' });
        expect(size.attributes('title')).toBe('حجم المسرح');
        expect(size.find('[data-icon]').attributes('data-icon')).toBe('stretch');

        await wrapper.setProps({ sizeMode: 'full' });
        expect(size.attributes('title')).toBe('الملء الكامل');
        expect(size.find('[data-icon]').attributes('data-icon')).toBe('maximize');
    });

    it('reflects docked, integrated and collapsed states', async () => {
        const wrapper = mountHeader({ isDocked: true, isCollapsed: true });
        const dock = wrapper.find('[aria-label="تثبيت أو تعويم المشغّل"]');
        const collapse = wrapper.find('[aria-label="تصغير المشغّل"]');

        expect(dock.attributes('aria-pressed')).toBe('true');
        expect(dock.attributes('title')).toBe('إلغاء التثبيت (تعويم)');
        expect(dock.find('[data-icon]').attributes('data-icon')).toBe('pin');
        expect(collapse.attributes('aria-pressed')).toBe('true');
        expect(collapse.attributes('title')).toBe('توسيع');

        await wrapper.setProps({ isDocked: false, isIntegrated: true });
        expect(dock.attributes('aria-pressed')).toBe('true');
        expect(dock.attributes('title')).toBe('إلغاء التثبيت (تعويم)');
    });

    it('emits window actions on click and keyboard activation', async () => {
        const wrapper = mountHeader();

        await wrapper.find('[aria-label="إغلاق المشغّل"]').trigger('click');
        await wrapper.find('[aria-label="تغيير حجم المشغّل"]').trigger('click');
        await wrapper.find('[aria-label="تصغير المشغّل"]').trigger('click');
        await wrapper.find('[aria-label="تثبيت أو تعويم المشغّل"]').trigger('click');

        expect(wrapper.emitted('close')).toHaveLength(1);
        expect(wrapper.emitted('cycle-size')).toHaveLength(1);
        expect(wrapper.emitted('toggle-collapse')).toHaveLength(1);
        expect(wrapper.emitted('toggle-dock')).toHaveLength(1);

        await wrapper.find('[aria-label="تغيير حجم المشغّل"]').trigger('keydown', { key: 'Enter' });
        await wrapper.find('[aria-label="تثبيت أو تعويم المشغّل"]').trigger('keydown', { key: ' ' });
        await wrapper.find('[aria-label="إغلاق المشغّل"]').trigger('keydown', { key: 'Enter' });

        expect(wrapper.emitted('cycle-size')).toHaveLength(2);
        expect(wrapper.emitted('toggle-dock')).toHaveLength(2);
        expect(wrapper.emitted('close')).toHaveLength(2);
    });

    it('starts dragging from the header pointerdown only when not embedded', async () => {
        const wrapper = mountHeader();
        const event = new Event('pointerdown', { bubbles: true });

        wrapper.element.dispatchEvent(event);

        expect(wrapper.emitted('start-drag')).toHaveLength(1);
        expect(wrapper.emitted('start-drag')![0][0]).toBe(event);

        const embedded = mountHeader({ embedded: true });
        embedded.element.dispatchEvent(new Event('pointerdown', { bubbles: true }));
        expect(embedded.emitted('start-drag')).toBeUndefined();
    });
});

describe('PlayerHeader embedded variant and menu', () => {
    it('shows only the title and collapse toggle when embedded', async () => {
        const wrapper = mountHeader({ embedded: true, title: 'Reader Title', isCollapsed: false, formatLabel: 'MP3' });

        expect(wrapper.find('[aria-label="إغلاق المشغّل"]').exists()).toBe(false);
        expect(wrapper.find('.pot-logo').exists()).toBe(false);
        expect(wrapper.find('[data-test="menu"]').exists()).toBe(false);
        expect(wrapper.text()).not.toContain('MP3');
        expect(wrapper.find('.track-title').text()).toBe('Reader Title');

        const collapse = wrapper.find('button[aria-label="تصغير المشغّل"]');
        expect(collapse.attributes('aria-pressed')).toBe('false');
        expect(collapse.find('[data-icon]').attributes('data-icon')).toBe('minus');

        await collapse.trigger('click');
        expect(wrapper.emitted('toggle-collapse')).toHaveLength(1);

        await wrapper.setProps({ isCollapsed: true });
        const expand = wrapper.find('button[aria-label="توسيع المشغّل"]');
        expect(expand.attributes('aria-pressed')).toBe('true');
        expect(expand.find('[data-icon]').attributes('data-icon')).toBe('plus');
    });

    it('lists every event copy symbol, marks the active one and emits selection', async () => {
        const recordings = [
            makeRecording('rec-1', '001'),
            makeRecording('rec-2', '002', { title: 'Second Recording', subtitle: null }),
        ];
        const wrapper = mountHeader({ recordings, activeRecordingId: 'rec-1', copySymbol: '001' });
        const chips = wrapper.findAll('.recording-chip');

        expect(chips.map((chip) => chip.text())).toEqual(['001', '002']);
        expect(chips[0]?.attributes('aria-pressed')).toBe('true');
        expect(chips[1]?.attributes('aria-pressed')).toBe('false');
        expect(chips[1]?.attributes('title')).toBe('Second Recording');

        await chips[1]?.trigger('click');

        expect(wrapper.emitted('select-recording')).toHaveLength(1);
        expect(wrapper.emitted('select-recording')?.[0]?.[0]).toMatchObject({ id: 'rec-2', copy_symbol: '002' });
    });

    it('keeps the copy symbol badge in the embedded header when present', () => {
        const wrapper = mountHeader({ embedded: true, title: 'Reader Title', copySymbol: '001' });

        expect(wrapper.find('.copy-symbol').text()).toBe('001');
        expect(wrapper.find('.track-title').text()).toBe('Reader Title');
    });

    it('toggles the brand menu with mouse and keyboard and closes on its events', async () => {
        const wrapper = mountHeader();
        const logo = wrapper.find('.pot-logo');
        const menu = () => wrapper.findComponent(MenuStub);

        expect(logo.attributes('aria-haspopup')).toBe('menu');
        expect(logo.attributes('aria-expanded')).toBe('false');
        expect(menu().props('isOpen')).toBe(false);

        await logo.trigger('click');
        expect(logo.attributes('aria-expanded')).toBe('true');
        expect(menu().props('isOpen')).toBe(true);

        menu().vm.$emit('close');
        await wrapper.vm.$nextTick();
        expect(menu().props('isOpen')).toBe(false);

        await logo.trigger('keydown', { key: 'Enter' });
        expect(menu().props('isOpen')).toBe(true);
        menu().vm.$emit('show-shortcuts');
        await wrapper.vm.$nextTick();
        expect(menu().props('isOpen')).toBe(false);

        await logo.trigger('keydown', { key: ' ' });
        expect(menu().props('isOpen')).toBe(true);
    });
});
