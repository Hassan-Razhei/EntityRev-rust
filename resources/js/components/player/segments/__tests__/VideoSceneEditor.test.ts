// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vite-plus/test';

import SegmentEditorPanel from '../SegmentEditorPanel.vue';
import VideoSceneEditor from '../VideoSceneEditor.vue';

const SEGMENTS = [{ id: 'scene-1', slug: 'scene', title: 'Opening', start: 5, end: 15 }];

describe('VideoSceneEditor', () => {
    it('renders the shared panel in video mode with the supplied props', () => {
        const wrapper = mount(VideoSceneEditor, {
            props: { segments: SEGMENTS, currentTime: 45, duration: 120, busy: true },
        });
        const panel = wrapper.findComponent(SegmentEditorPanel);

        expect(panel.exists()).toBe(true);
        expect(panel.props()).toMatchObject({
            variant: 'video',
            segments: SEGMENTS,
            currentTime: 45,
            duration: 120,
            busy: true,
        });
        expect(wrapper.text()).toContain('فهرسة المشاهد المرئية');
        expect(wrapper.find('[data-test="video-scene-editor"]').exists()).toBe(false);
    });

    it('forwards all panel events', () => {
        const wrapper = mount(VideoSceneEditor, {
            props: { segments: SEGMENTS, currentTime: 0, duration: 120 },
        });
        const panel = wrapper.findComponent(SegmentEditorPanel);
        const payload = { title: 'Scene', start: 5, end: 10 };

        panel.vm.$emit('create', payload);
        panel.vm.$emit('update', SEGMENTS[0]);
        panel.vm.$emit('delete', SEGMENTS[0]);
        panel.vm.$emit('seek', 7);
        panel.vm.$emit('open', SEGMENTS[0]);

        expect(wrapper.emitted('create')).toEqual([[payload]]);
        expect(wrapper.emitted('update')).toEqual([[SEGMENTS[0]]]);
        expect(wrapper.emitted('delete')).toEqual([[SEGMENTS[0]]]);
        expect(wrapper.emitted('seek')).toEqual([[7]]);
        expect(wrapper.emitted('open')).toEqual([[SEGMENTS[0]]]);
    });

    it('uses the defaults when no props are provided', () => {
        const wrapper = mount(VideoSceneEditor);

        expect(wrapper.findComponent(SegmentEditorPanel).props()).toMatchObject({
            variant: 'video',
            segments: [],
            currentTime: 0,
            duration: 0,
            busy: false,
        });
    });
});
