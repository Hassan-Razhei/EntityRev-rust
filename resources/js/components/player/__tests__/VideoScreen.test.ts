// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

import VideoScreen from '../VideoScreen.vue';

const wrappers: Array<{ unmount: () => void }> = [];

const mountScreen = (props: Record<string, unknown> = {}) => {
    const wrapper = mount(VideoScreen, {
        props: {
            src: '/stream/video/clip.mp4',
            poster: '/poster.jpg',
            type: 'video',
            isPlaying: false,
            title: 'Clip Title',
            currentTime: 0,
            duration: 100,
            ...props,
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

describe('VideoScreen video surface', () => {
    it('renders a labelled video element with source, poster and metadata preload', () => {
        const wrapper = mountScreen();

        const video = wrapper.find('video');
        expect(video.exists()).toBe(true);
        expect(wrapper.find('audio').exists()).toBe(false);
        expect(video.attributes('src')).toBe('/stream/video/clip.mp4');
        expect(video.attributes('poster')).toBe('/poster.jpg');
        expect(video.attributes('preload')).toBe('metadata');
        expect(video.attributes('aria-label')).toBe('Clip Title');
        expect(video.classes()).toContain('object-contain');
    });

    it('falls back to the default video and audio labels', async () => {
        const wrapper = mountScreen({ title: '' });

        expect(wrapper.find('video').attributes('aria-label')).toBe('مشغّل الفيديو');

        await wrapper.setProps({ type: 'audio' });
        expect(wrapper.find('audio').attributes('aria-label')).toBe('مشغّل الصوت');
    });

    it('omits the src attribute when no source is provided', () => {
        const wrapper = mountScreen({ src: null });

        expect(wrapper.find('video').attributes('src')).toBeUndefined();
        expect(wrapper.find('video').attributes('poster')).toBe('/poster.jpg');
    });

    it('renders a captions track when a captions source is provided', async () => {
        const wrapper = mountScreen({ captionsSrc: '/captions.vtt' });
        const track = wrapper.find('track');

        expect(track.exists()).toBe(true);
        expect(track.attributes('kind')).toBe('captions');
        expect(track.attributes('src')).toBe('/captions.vtt');
        expect(track.attributes('default')).toBeDefined();

        await wrapper.setProps({ captionsSrc: '' });
        expect(wrapper.find('track').exists()).toBe(false);
    });

    it('emits click from the stage via mouse and keyboard with accessible labels', async () => {
        const wrapper = mountScreen();
        const stage = wrapper.find('.stage');

        expect(stage.attributes('role')).toBe('button');
        expect(stage.attributes('aria-label')).toBe('تشغيل');

        await stage.trigger('click');
        await stage.trigger('keydown', { key: 'Enter' });
        await stage.trigger('keydown', { key: ' ' });
        expect(wrapper.emitted('click')).toHaveLength(3);

        await wrapper.setProps({ isPlaying: true });
        expect(wrapper.find('.stage').attributes('aria-label')).toBe('إيقاف مؤقت');
    });

    it('exposes the media element ref', () => {
        const wrapper = mountScreen();

        expect(wrapper.vm.mediaRef).toBeInstanceOf(HTMLVideoElement);
        expect((wrapper.vm.mediaRef as HTMLVideoElement).getAttribute('src')).toBe('/stream/video/clip.mp4');
    });
});

describe('VideoScreen audio surface', () => {
    it('renders a hidden audio element and album art from the poster', async () => {
        const wrapper = mountScreen({ type: 'audio', poster: '/cover.jpg' });
        const audio = wrapper.find('audio');

        expect(wrapper.find('video').exists()).toBe(false);
        expect(audio.exists()).toBe(true);
        expect(audio.attributes('src')).toBe('/stream/video/clip.mp4');
        expect(audio.attributes('preload')).toBe('metadata');
        expect(audio.attributes('poster')).toBeUndefined();
        expect(audio.classes()).toContain('hidden');
        expect(audio.attributes('aria-label')).toBe('Clip Title');

        const art = wrapper.find('.album-art');
        expect(art.exists()).toBe(true);
        expect(art.attributes('style')).toContain('/cover.jpg');
        expect(art.attributes('style')).toContain('background-image');

        await wrapper.setProps({ poster: null });
        expect(wrapper.find('.album-art').exists()).toBe(false);

        await wrapper.setProps({ type: 'video', poster: '/poster.jpg' });
        expect(wrapper.find('.album-art').exists()).toBe(false);
        expect(wrapper.vm.mediaRef).toBeInstanceOf(HTMLVideoElement);
    });

    it('updates the exposed media ref when switching media types', async () => {
        const wrapper = mountScreen({ type: 'video' });

        expect(wrapper.vm.mediaRef).toBeInstanceOf(HTMLVideoElement);
        await wrapper.setProps({ type: 'audio' });
        expect(wrapper.vm.mediaRef).toBeInstanceOf(HTMLAudioElement);
    });
});

describe('VideoScreen overlay metadata', () => {
    it('formats current and total time and shows the title', () => {
        const wrapper = mountScreen({ currentTime: 65, duration: 3661, title: 'Lecture' });

        expect(wrapper.find('.big-time').text()).toBe('1:05');
        expect(wrapper.find('.total-time-small').text()).toBe('/ 1:01:01');
        expect(wrapper.find('.track-details').text()).toContain('Lecture');
    });

    it('shows only the non-empty metadata labels', async () => {
        const wrapper = mountScreen({
            formatLabel: 'MP3',
            channelsLabel: 'Stereo',
            sampleRateLabel: '44100 Hz',
        });

        expect(wrapper.findAll('.meta span').map((span) => span.text())).toEqual(['MP3', 'Stereo', '44100 Hz']);

        await wrapper.setProps({ formatLabel: '', channelsLabel: null, sampleRateLabel: '44100 Hz' });
        expect(wrapper.findAll('.meta span').map((span) => span.text())).toEqual(['44100 Hz']);

        await wrapper.setProps({ sampleRateLabel: null });
        expect(wrapper.find('.meta').exists()).toBe(false);
    });
});
