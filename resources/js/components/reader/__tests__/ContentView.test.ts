// @vitest-environment happy-dom
import { mount, type VueWrapper } from '@vue/test-utils';
import { nextTick } from 'vue';
import { afterEach, describe, expect, it } from 'vite-plus/test';

import ContentView from '../ContentView.vue';

const wrappers: VueWrapper[] = [];

const mountContent = (props: { html: string; fontSize?: number }) => {
    const wrapper = mount(ContentView, {
        props: { fontSize: 18, ...props },
    });
    wrappers.push(wrapper);

    return wrapper;
};

afterEach(() => {
    while (wrappers.length > 0) {
        wrappers.pop()?.unmount();
    }
    document.body.innerHTML = '';
});

describe('Reader ContentView', () => {
    it('adds an empty alt fallback to images without alt and preserves existing alt text', async () => {
        const wrapper = mountContent({
            html: '<p><img src="/sample.png"><img src="/described.png" alt="وصف الصورة"></p>',
        });

        await nextTick();
        await nextTick();

        const images = wrapper.findAll('img');

        expect(images[0]?.attributes('alt')).toBe('');
        expect(images[1]?.attributes('alt')).toBe('وصف الصورة');
    });

    it('reapplies the alt fallback when the html changes', async () => {
        const wrapper = mountContent({ html: '<p>text</p>' });

        await nextTick();
        await wrapper.setProps({ html: '<p><img src="/later.png"></p>' });
        await nextTick();
        await nextTick();

        expect(wrapper.find('img').attributes('alt')).toBe('');
    });

    it('renders the empty state when there is no html', () => {
        const wrapper = mountContent({ html: '' });

        expect(wrapper.text()).toContain('لا يوجد محتوى متوفر');
        expect(wrapper.find('article').exists()).toBe(true);
    });

    it('applies the requested font size inline and updates it reactively', async () => {
        const wrapper = mountContent({ html: '<p>text</p>', fontSize: 20 });
        const article = wrapper.find('article');

        expect(article.attributes('style')).toContain('font-size: 20px');
        expect(article.attributes('style')).toContain('line-height: 1.8');

        await wrapper.setProps({ fontSize: 26 });

        expect(wrapper.find('article').attributes('style')).toContain('font-size: 26px');
    });
});
