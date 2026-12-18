import type { VueWrapper } from '@vue/test-utils';
import { nextTick } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

import { createClock, dispatchTimeUpdate, prepareMediaElement } from './mediaTestHelpers';

export interface EmbeddedPlayerHostSuite {
    description: string;
    mediaTag: 'audio' | 'video';
    mountHost: () => VueWrapper;
}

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

/** Shared behavioral suite for the real embedded player mounted by the audio and video pages. */
export function describeEmbeddedPlayerOperations({ description, mediaTag, mountHost }: EmbeddedPlayerHostSuite) {
    describe(description, () => {
        const prepare = async (duration = 120) => {
            const wrapper = mountHost();

            await nextTick();
            await nextTick();

            const media = wrapper.find(mediaTag).element as HTMLMediaElement;
            prepareMediaElement(media, duration);
            await nextTick();

            return {
                wrapper,
                media,
                root: wrapper.find('.pot-window-v2').element as HTMLElement,
            };
        };

        afterEach(() => {
            delete (document as { fullscreenElement?: unknown }).fullscreenElement;
            delete (document as { exitFullscreen?: unknown }).exitFullscreen;
        });

        it('plays and pauses from the stage and controls, and updates the overlay and timeline', async () => {
            const { wrapper, media } = await prepare(120);
            const stage = () => wrapper.find('.stage');

            expect(wrapper.find('.total-time-small').text()).toBe('/ 2:00');
            expect(stage().attributes('aria-label')).toBe('تشغيل');
            expect(media.paused).toBe(true);

            await stage().trigger('click');
            await nextTick();

            expect(media.paused).toBe(false);
            expect(stage().attributes('aria-label')).toBe('إيقاف مؤقت');
            expect(wrapper.find('button[aria-label="إيقاف مؤقت"]').exists()).toBe(true);

            await wrapper.find('button[aria-label="إيقاف مؤقت"]').trigger('click');
            await nextTick();

            expect(media.paused).toBe(true);
            expect(stage().attributes('aria-label')).toBe('تشغيل');

            await stage().trigger('keydown', { key: 'Enter' });
            await nextTick();
            expect(media.paused).toBe(false);

            const clock = createClock();
            clock.advance();
            dispatchTimeUpdate(media, 30);
            await nextTick();

            expect(wrapper.find('.big-time').text()).toBe('0:30');
            expect(wrapper.find('.total-time-small').text()).toBe('/ 2:00');
            expect(wrapper.find('.progress').attributes('style')).toContain('width: 25%');
            expect(wrapper.text()).toContain('0:30 / 2:00');
        });

        it('seeks through the timeline, skip controls and keyboard arrows', async () => {
            const { wrapper, media } = await prepare(120);
            const clock = createClock();

            clock.advance();
            dispatchTimeUpdate(media, 30);
            await nextTick();

            const timeline = wrapper.find('.timeline');
            timeline.element.getBoundingClientRect = () => rect(0, 200);

            await timeline.trigger('click', { clientX: 100 });
            await nextTick();

            expect(media.currentTime).toBe(60);
            expect(wrapper.find('.big-time').text()).toBe('1:00');
            expect(wrapper.find('.progress').attributes('style')).toContain('width: 50%');

            await wrapper.find('button[aria-label="التقدم 10 ثوانٍ"]').trigger('click');
            await nextTick();
            expect(media.currentTime).toBe(70);

            await wrapper.find('button[aria-label="الرجوع 10 ثوانٍ"]').trigger('click');
            await nextTick();
            expect(media.currentTime).toBe(60);

            const right = new KeyboardEvent('keydown', { key: 'ArrowRight', cancelable: true });
            window.dispatchEvent(right);
            await nextTick();

            expect(right.defaultPrevented).toBe(true);
            expect(media.currentTime).toBe(70);

            const left = new KeyboardEvent('keydown', { key: 'ArrowLeft', cancelable: true });
            window.dispatchEvent(left);
            await nextTick();

            expect(left.defaultPrevented).toBe(true);
            expect(media.currentTime).toBe(60);
            expect(wrapper.find('.progress').attributes('style')).toContain('width: 50%');
        });

        it('mutes, restores, drags, wheels and shortcuts the volume', async () => {
            const { wrapper, media } = await prepare(120);
            const mute = () => wrapper.find('button[aria-label="كتم الصوت"], button[aria-label="إلغاء كتم الصوت"]');

            expect(media.volume).toBe(1);

            await mute().trigger('click');
            await nextTick();
            expect(media.muted).toBe(true);
            expect(media.volume).toBe(0);
            expect(mute().attributes('aria-pressed')).toBe('true');
            expect(mute().attributes('aria-label')).toBe('إلغاء كتم الصوت');

            await mute().trigger('click');
            await nextTick();
            expect(media.muted).toBe(false);
            expect(media.volume).toBe(1);

            const slider = wrapper.find('.vol-slider');
            slider.element.getBoundingClientRect = () => rect(0, 100);

            await slider.trigger('click', { clientX: 25 });
            await nextTick();
            expect(media.volume).toBeCloseTo(0.25);
            expect(media.muted).toBe(false);

            await mute().trigger('click');
            await nextTick();
            expect(media.volume).toBe(0);

            await mute().trigger('click');
            await nextTick();
            expect(media.volume).toBeCloseTo(0.25);

            await slider.trigger('mousedown', { clientX: 20 });
            await nextTick();
            expect(media.volume).toBeCloseTo(0.2);

            window.dispatchEvent(new MouseEvent('mousemove', { clientX: 80 }));
            await nextTick();
            expect(media.volume).toBeCloseTo(0.8);

            window.dispatchEvent(new MouseEvent('mouseup'));

            const volumeBox = wrapper.find('button[aria-label="تثبيت مستوى الصوت"]').element.parentElement!;
            volumeBox.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, bubbles: true, cancelable: true }));
            await nextTick();
            expect(media.volume).toBeCloseTo(0.85);

            volumeBox.dispatchEvent(new WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true }));
            await nextTick();
            expect(media.volume).toBeCloseTo(0.8);

            await slider.trigger('click', { clientX: 50 });
            await nextTick();
            expect(media.volume).toBeCloseTo(0.5);

            window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
            await nextTick();
            expect(media.volume).toBeCloseTo(0.55);

            window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
            await nextTick();
            expect(media.volume).toBeCloseTo(0.5);
        });

        it('changes playback rate and enforces the active loop range', async () => {
            const { wrapper, media } = await prepare(120);

            await wrapper.find('button[aria-label="سرعة التشغيل"]').trigger('click');
            await nextTick();

            const option = wrapper.findAll('button').find((button) => button.text() === '1.5x');
            expect(option).toBeDefined();
            await option!.trigger('click');
            await nextTick();

            expect(media.playbackRate).toBe(1.5);
            expect(wrapper.find('button[aria-label="سرعة التشغيل"]').text()).toBe('1.5x');

            const clock = createClock();
            const loop = () => wrapper.find('button[aria-label="تكرار مقطع"]');

            clock.advance();
            dispatchTimeUpdate(media, 10);
            await nextTick();
            await loop().trigger('click');
            await nextTick();
            expect(loop().attributes('aria-pressed')).toBe('true');

            clock.advance();
            dispatchTimeUpdate(media, 20);
            await nextTick();

            const play = vi.spyOn(media, 'play');
            await loop().trigger('click');
            await nextTick();

            expect(media.currentTime).toBe(10);
            expect(play).toHaveBeenCalled();
            expect(loop().attributes('aria-pressed')).toBe('true');

            media.currentTime = 25;
            media.dispatchEvent(new Event('timeupdate'));
            await nextTick();
            expect(media.currentTime).toBe(10);

            await loop().trigger('click');
            await nextTick();
            expect(loop().attributes('aria-pressed')).toBe('false');
        });

        it('requests fullscreen and collapses or expands the embedded player', async () => {
            const { wrapper, root } = await prepare(120);
            const requestFullscreen = vi.fn();
            root.requestFullscreen = requestFullscreen;

            await wrapper.find('button[aria-label="ملء الشاشة"]').trigger('click');
            expect(requestFullscreen).toHaveBeenCalledTimes(1);

            Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: root });
            const exitFullscreen = vi.fn();
            Object.defineProperty(document, 'exitFullscreen', { configurable: true, value: exitFullscreen });

            await wrapper.find('button[aria-label="ملء الشاشة"]').trigger('click');
            expect(exitFullscreen).toHaveBeenCalledTimes(1);

            await wrapper.find('button[aria-label="تصغير المشغّل"]').trigger('click');
            await nextTick();

            expect(wrapper.find('button[aria-label="توسيع المشغّل"]').exists()).toBe(true);
            expect(wrapper.find('.stage').attributes('style')).toContain('display: none');
            expect(wrapper.find('button[aria-label="ملء الشاشة"]').exists()).toBe(true);

            await wrapper.find('button[aria-label="توسيع المشغّل"]').trigger('click');
            await nextTick();

            expect(wrapper.find('button[aria-label="تصغير المشغّل"]').exists()).toBe(true);
            expect(wrapper.find('.stage').attributes('style') ?? '').not.toContain('display: none');
        });

        it('handles playback keyboard shortcuts and ignores typing and collapsed state', async () => {
            const { wrapper, media, root } = await prepare(120);
            const clock = createClock();

            const space = new KeyboardEvent('keydown', { key: ' ', cancelable: true });
            window.dispatchEvent(space);
            await nextTick();
            expect(space.defaultPrevented).toBe(true);
            expect(media.paused).toBe(false);

            window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
            await nextTick();
            expect(media.paused).toBe(true);

            clock.advance();
            dispatchTimeUpdate(media, 30);
            await nextTick();

            window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
            await nextTick();
            expect(media.currentTime).toBe(40);

            window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
            await nextTick();
            expect(media.currentTime).toBe(30);

            window.dispatchEvent(new KeyboardEvent('keydown', { key: 'm' }));
            await nextTick();
            expect(media.muted).toBe(true);
            window.dispatchEvent(new KeyboardEvent('keydown', { key: 'm' }));
            await nextTick();
            expect(media.muted).toBe(false);

            const requestFullscreen = vi.fn();
            root.requestFullscreen = requestFullscreen;
            window.dispatchEvent(new KeyboardEvent('keydown', { key: 'f' }));
            expect(requestFullscreen).toHaveBeenCalledTimes(1);

            const input = document.createElement('input');
            document.body.appendChild(input);
            input.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
            await nextTick();
            expect(media.paused).toBe(true);

            window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', ctrlKey: true }));
            await nextTick();
            expect(media.paused).toBe(true);

            await wrapper.find('button[aria-label="تصغير المشغّل"]').trigger('click');
            await nextTick();
            window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
            await nextTick();
            expect(media.paused).toBe(true);
        });
    });
}
