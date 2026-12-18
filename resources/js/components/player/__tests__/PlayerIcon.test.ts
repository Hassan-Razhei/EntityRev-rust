// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vite-plus/test';

import PlayerIcon from '../PlayerIcon.vue';

describe('PlayerIcon', () => {
    it('renders a decorative svg with a viewBox', () => {
        const wrapper = mount(PlayerIcon, { props: { name: 'play' } });
        const svg = wrapper.find('svg');

        expect(svg.attributes('aria-hidden')).toBe('true');
        expect(svg.element.getAttribute('viewBox')).toBe('0 0 24 24');
        expect(svg.find('polygon').exists()).toBe(true);
    });

    it('renders the icon shapes for each supported tag type', () => {
        const expectTag = (name: string, tag: string) => {
            const wrapper = mount(PlayerIcon, { props: { name } });
            expect(wrapper.find(tag).exists()).toBe(true);
        };

        expectTag('pause', 'rect');
        expectTag('music', 'circle');
        expectTag('maximize', 'polyline');
        expectTag('maximize', 'line');
        expectTag('pin', 'path');

        const pause = mount(PlayerIcon, { props: { name: 'pause' } });
        expect(pause.findAll('rect')).toHaveLength(2);
    });

    it('renders an empty svg for an unknown icon name', () => {
        const wrapper = mount(PlayerIcon, { props: { name: 'does-not-exist' } });

        expect(wrapper.find('svg').exists()).toBe(true);
        expect(wrapper.element.children).toHaveLength(0);
    });
});
