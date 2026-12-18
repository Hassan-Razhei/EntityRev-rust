// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vite-plus/test';

import AudioSegmentEditor from '../AudioSegmentEditor.vue';
import SegmentEditorPanel from '../SegmentEditorPanel.vue';

const SEGMENTS = [{ id: 'seg-1', slug: 'one', title: 'Intro', start: 10, end: 20 }];

describe('AudioSegmentEditor', () => {
    it('renders the shared panel in audio mode with the supplied props', () => {
        const wrapper = mount(AudioSegmentEditor, {
            props: { segments: SEGMENTS, currentTime: 25, duration: 120, busy: true },
        });
        const panel = wrapper.findComponent(SegmentEditorPanel);

        expect(panel.exists()).toBe(true);
        expect(panel.props()).toMatchObject({
            variant: 'audio',
            segments: SEGMENTS,
            currentTime: 25,
            duration: 120,
            busy: true,
        });
        expect(wrapper.text()).toContain('تفريغ المقاطع الصوتية');
    });

    it('forwards all panel events', () => {
        const wrapper = mount(AudioSegmentEditor, {
            props: { segments: SEGMENTS, currentTime: 0, duration: 120 },
        });
        const panel = wrapper.findComponent(SegmentEditorPanel);
        const payload = { title: 'New', start: 5, end: null };

        panel.vm.$emit('create', payload);
        panel.vm.$emit('update', SEGMENTS[0]);
        panel.vm.$emit('delete', SEGMENTS[0]);
        panel.vm.$emit('seek', 12);
        panel.vm.$emit('open', SEGMENTS[0]);

        expect(wrapper.emitted('create')).toEqual([[payload]]);
        expect(wrapper.emitted('update')).toEqual([[SEGMENTS[0]]]);
        expect(wrapper.emitted('delete')).toEqual([[SEGMENTS[0]]]);
        expect(wrapper.emitted('seek')).toEqual([[12]]);
        expect(wrapper.emitted('open')).toEqual([[SEGMENTS[0]]]);
    });

    it('uses the defaults when no props are provided', () => {
        const wrapper = mount(AudioSegmentEditor);

        expect(wrapper.findComponent(SegmentEditorPanel).props()).toMatchObject({
            variant: 'audio',
            segments: [],
            currentTime: 0,
            duration: 0,
            busy: false,
        });
    });
});
