// @vitest-environment happy-dom
import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

import PlayerControls from '../PlayerControls.vue';

const wrappers: VueWrapper[] = [];

const mountControls = (props: Record<string, unknown> = {}) => {
    const wrapper = mount(PlayerControls, {
        props: {
            isPlaying: false,
            currentTime: 0,
            duration: 100,
            volume: 0.8,
            playbackRate: 1,
            loopRange: { start: null, end: null, active: false },
            isPlaylistOpen: false,
            segments: [],
            activeSegmentSlug: null,
            isOpen: true,
            isCollapsed: false,
            showPlaylist: true,
            ...props,
        },
    });
    wrappers.push(wrapper);

    return wrapper;
};

const rect = (left: number, width: number) =>
    ({
        left,
        top: 0,
        width,
        height: 16,
        right: left + width,
        bottom: 16,
        x: left,
        y: 0,
        toJSON: () => ({}),
    }) as DOMRect;

afterEach(() => {
    while (wrappers.length > 0) {
        wrappers.pop()?.unmount();
    }
    vi.restoreAllMocks();
});

describe('PlayerControls timeline', () => {
    it('renders progress, time and segment markers', () => {
        const wrapper = mountControls({
            currentTime: 60,
            duration: 100,
            segments: [
                { id: 'sec-1', label: 'Intro', start: 25, end: 50 },
                { id: 'sec-2', title: 'Middle', start: 50, end: 75 },
            ],
        });

        expect(wrapper.find('.progress').attributes('style')).toContain('width: 60%');
        expect(wrapper.text()).toContain('1:00 / 1:40');

        const intro = wrapper.find('[title="Intro"]');
        const middle = wrapper.find('[title="Middle"]');
        expect(intro.attributes('style')).toContain('left: 25%');
        expect(middle.attributes('style')).toContain('left: 50%');
    });

    it('uses zero progress and zero marker offset without a duration', () => {
        const wrapper = mountControls({
            currentTime: 10,
            duration: 0,
            segments: [{ label: 'Intro', start: 25 }],
        });

        expect(wrapper.find('.progress').attributes('style')).toContain('width: 0%');
        expect(wrapper.find('[title="Intro"]').attributes('style')).toContain('left: 0%');
    });

    it('seeks to the clicked timeline position and ignores clicks without duration', async () => {
        const wrapper = mountControls({ duration: 100 });
        const timeline = wrapper.find('.timeline');
        timeline.element.getBoundingClientRect = () => rect(10, 200);

        await timeline.trigger('click', { clientX: 110 });

        expect(wrapper.emitted('seek')).toEqual([[50]]);

        await wrapper.setProps({ duration: 0 });
        await timeline.trigger('click', { clientX: 110 });
        expect(wrapper.emitted('seek')).toHaveLength(1);
    });
});

describe('PlayerControls volume', () => {
    it('mutes and restores the previous volume through the mute button', async () => {
        const wrapper = mountControls({ volume: 0.8 });
        const button = () => wrapper.find('button[aria-label="كتم الصوت"], button[aria-label="إلغاء كتم الصوت"]');

        expect(button().attributes('title')).toBe('Mute');
        expect(button().attributes('aria-pressed')).toBe('false');

        await button().trigger('click');
        expect(wrapper.emitted('update:volume')).toEqual([[0]]);

        await wrapper.setProps({ volume: 0 });
        expect(button().attributes('title')).toBe('Unmute');
        expect(button().attributes('aria-pressed')).toBe('true');

        await button().trigger('click');
        expect(wrapper.emitted('update:volume')).toEqual([[0], [0.8]]);
    });

    it('adjusts volume with the mouse wheel and clamps it', async () => {
        const wrapper = mountControls({ volume: 0.5 });
        const volumeContainer = wrapper.find('button[aria-label="تثبيت مستوى الصوت"]').element.parentElement!;

        volumeContainer.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, bubbles: true, cancelable: true }));
        await wrapper.vm.$nextTick();
        expect(wrapper.emitted('update:volume')).toEqual([[0.55]]);

        await wrapper.setProps({ volume: 0.98 });
        volumeContainer.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, bubbles: true, cancelable: true }));
        await wrapper.vm.$nextTick();
        expect(wrapper.emitted('update:volume')?.at(-1)).toEqual([1]);

        await wrapper.setProps({ volume: 0.02 });
        volumeContainer.dispatchEvent(new WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true }));
        await wrapper.vm.$nextTick();
        expect(wrapper.emitted('update:volume')?.at(-1)).toEqual([0]);
    });

    it('sets volume from slider clicks and drags, and removes drag listeners', async () => {
        const wrapper = mountControls({ volume: 0.5 });
        const slider = wrapper.find('.vol-slider');
        slider.element.getBoundingClientRect = () => rect(0, 100);

        await slider.trigger('click', { clientX: 40 });
        expect(wrapper.emitted('update:volume')).toEqual([[0.4]]);

        await slider.trigger('mousedown', { clientX: 20 });
        expect(wrapper.emitted('update:volume')?.at(-1)).toEqual([0.2]);

        window.dispatchEvent(new MouseEvent('mousemove', { clientX: 80 }));
        expect(wrapper.emitted('update:volume')?.at(-1)).toEqual([0.8]);

        window.dispatchEvent(new MouseEvent('mousemove', { clientX: 200 }));
        expect(wrapper.emitted('update:volume')?.at(-1)).toEqual([1]);

        window.dispatchEvent(new MouseEvent('mousemove', { clientX: -20 }));
        expect(wrapper.emitted('update:volume')?.at(-1)).toEqual([0]);

        const calls = wrapper.emitted('update:volume')!.length;
        window.dispatchEvent(new MouseEvent('mouseup'));
        window.dispatchEvent(new MouseEvent('mousemove', { clientX: 50 }));
        expect(wrapper.emitted('update:volume')).toHaveLength(calls);

        const removeListener = vi.spyOn(window, 'removeEventListener');
        wrapper.unmount();
        wrappers.pop();
        expect(removeListener).toHaveBeenCalledWith('keydown', expect.any(Function));
        expect(removeListener).toHaveBeenCalledWith('mousedown', expect.any(Function));
    });

    it('locks the volume panel until a click outside occurs', async () => {
        const wrapper = mountControls();
        const lock = wrapper.find('button[aria-label="تثبيت مستوى الصوت"]');

        expect(lock.attributes('aria-expanded')).toBe('false');
        await lock.trigger('click');
        expect(lock.attributes('aria-expanded')).toBe('true');

        lock.element.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
        await wrapper.vm.$nextTick();
        expect(lock.attributes('aria-expanded')).toBe('true');

        document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
        await wrapper.vm.$nextTick();
        expect(lock.attributes('aria-expanded')).toBe('false');
    });

    it('handles volume arrow shortcuts only while the player is open', async () => {
        const wrapper = mountControls({ volume: 0.5, isOpen: true });

        const up = new KeyboardEvent('keydown', { key: 'ArrowUp', cancelable: true });
        window.dispatchEvent(up);
        expect(wrapper.emitted('update:volume')?.at(-1)).toEqual([0.55]);
        expect(up.defaultPrevented).toBe(true);

        await wrapper.setProps({ volume: 0.55, isOpen: true });
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', cancelable: true }));
        expect(wrapper.emitted('update:volume')?.at(-1)).toEqual([0.5]);

        await wrapper.setProps({ volume: 0.98, isOpen: true });
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', cancelable: true }));
        expect(wrapper.emitted('update:volume')?.at(-1)).toEqual([1]);

        await wrapper.setProps({ volume: 0.02, isOpen: true });
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', cancelable: true }));
        expect(wrapper.emitted('update:volume')?.at(-1)).toEqual([0]);

        const count = wrapper.emitted('update:volume')!.length;
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', ctrlKey: true }));
        expect(wrapper.emitted('update:volume')).toHaveLength(count);

        const input = document.createElement('input');
        document.body.appendChild(input);
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
        expect(wrapper.emitted('update:volume')).toHaveLength(count);

        await wrapper.setProps({ isOpen: false });
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
        expect(wrapper.emitted('update:volume')).toHaveLength(count);

        await wrapper.setProps({ isOpen: true, isCollapsed: true });
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
        expect(wrapper.emitted('update:volume')).toHaveLength(count);
    });
});

describe('PlayerControls playback and utilities', () => {
    it('emits play toggles and relative seek buttons', async () => {
        const wrapper = mountControls({ currentTime: 30, duration: 100, isPlaying: false });
        const play = wrapper.find('button[aria-label="تشغيل"]');

        expect(play.attributes('title')).toBe('Play');
        await play.trigger('click');
        expect(wrapper.emitted('toggle-play')).toHaveLength(1);

        await wrapper.setProps({ isPlaying: true });
        const pause = wrapper.find('button[aria-label="إيقاف مؤقت"]');
        expect(pause.attributes('title')).toBe('Pause');
        await pause.trigger('click');
        expect(wrapper.emitted('toggle-play')).toHaveLength(2);

        await wrapper.find('button[aria-label="الرجوع 10 ثوانٍ"]').trigger('click');
        await wrapper.find('button[aria-label="التقدم 10 ثوانٍ"]').trigger('click');
        expect(wrapper.emitted('seek')).toEqual([[20], [40]]);
    });

    it('opens the speed menu, marks the active rate and closes after picking', async () => {
        const wrapper = mountControls({ playbackRate: 1 });
        const speedButton = wrapper.find('button[aria-label="سرعة التشغيل"]');

        expect(speedButton.text()).toBe('1x');
        expect(speedButton.attributes('aria-expanded')).toBe('false');
        expect(wrapper.text()).not.toContain('Speed');

        await speedButton.trigger('click');
        expect(speedButton.attributes('aria-expanded')).toBe('true');
        expect(wrapper.text()).toContain('Speed');
        expect(wrapper.text()).toContain('Normal');
        expect(wrapper.text()).toContain('0.25x');
        expect(wrapper.text()).toContain('2x');

        const options = wrapper
            .findAll('button')
            .filter((button) => ['0.25x', '0.5x', '0.75x', '1.5x', '2x'].includes(button.text()));
        expect(options.map((option) => option.text())).toEqual(['0.25x', '0.5x', '0.75x', '1.5x', '2x']);

        const normal = wrapper.findAll('button').find((button) => button.text() === 'Normal')!;
        expect(normal.classes()).toContain('text-yellow-500');

        const fast = wrapper.findAll('button').find((button) => button.text() === '1.5x')!;
        await fast.trigger('click');
        expect(wrapper.emitted('set-playback-rate')).toEqual([[1.5]]);
        expect(wrapper.find('button[aria-label="سرعة التشغيل"]').attributes('aria-expanded')).toBe('false');
    });

    it('emits loop, playlist and fullscreen actions and reflects loop state', async () => {
        const wrapper = mountControls();
        const loop = wrapper.find('button[aria-label="تكرار مقطع"]');

        expect(loop.attributes('aria-pressed')).toBe('false');
        await loop.trigger('click');
        expect(wrapper.emitted('toggle-loop')).toHaveLength(1);

        await wrapper.setProps({ loopRange: { start: 5, end: null, active: false } });
        expect(loop.attributes('aria-pressed')).toBe('true');
        expect(loop.find('svg').classes()).toContain('text-yellow-500');

        const playlist = wrapper.find('button[aria-label="إظهار الفصول"]');
        await playlist.trigger('click');
        expect(wrapper.emitted('toggle-playlist')).toHaveLength(1);

        await wrapper.setProps({ isPlaylistOpen: true });
        const openPlaylist = wrapper.find('button[aria-label="إخفاء الفصول"]');
        expect(openPlaylist.attributes('aria-pressed')).toBe('true');
        expect(openPlaylist.attributes('title')).toBe('Hide Chapters');
        await openPlaylist.trigger('click');
        expect(wrapper.emitted('toggle-playlist')).toHaveLength(2);

        await wrapper.find('button[aria-label="ملء الشاشة"]').trigger('click');
        expect(wrapper.emitted('toggle-fullscreen')).toHaveLength(1);
    });

    it('hides the playlist toggle when playlist display is disabled', () => {
        const wrapper = mountControls({ showPlaylist: false });

        expect(wrapper.find('button[aria-label="إظهار الفصول"]').exists()).toBe(false);
        expect(wrapper.find('button[aria-label="تكرار مقطع"]').exists()).toBe(true);
        expect(wrapper.find('button[aria-label="ملء الشاشة"]').exists()).toBe(true);
    });

    it('removes window keyboard and pointer listeners on unmount', () => {
        const removeListener = vi.spyOn(window, 'removeEventListener');
        const wrapper = mountControls();

        wrapper.unmount();
        wrappers.pop();

        expect(removeListener).toHaveBeenCalledWith('keydown', expect.any(Function));
        expect(removeListener).toHaveBeenCalledWith('mousedown', expect.any(Function));
    });
});
