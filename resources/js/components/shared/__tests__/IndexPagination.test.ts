// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

const mocks = vi.hoisted(() => ({ get: vi.fn() }));

vi.mock('@inertiajs/vue3', () => ({
    Link: {
        name: 'Link',
        props: ['href'],
        template: '<a :href="href" :data-preserve-scroll="preserveScroll"><slot /></a>',
    },
    router: { get: mocks.get },
}));

import IndexPagination from '../IndexPagination.vue';

const wrappers: Array<{ unmount: () => void }> = [];

const mountPagination = (links: Array<{ url: string | null; label: string; active: boolean }>) => {
    const wrapper = mount(IndexPagination, { props: { links } });
    wrappers.push(wrapper);

    return wrapper;
};

afterEach(() => {
    while (wrappers.length > 0) wrappers.pop()?.unmount();
    document.body.innerHTML = '';
});

describe('IndexPagination', () => {
    it('renders links and decodes labels without injecting markup', () => {
        const wrapper = mountPagination([
            { url: null, label: '&laquo; Previous', active: false },
            { url: '/books?page=1', label: '1', active: true },
            { url: '/books?page=3', label: '<b>Next</b> &raquo;', active: false },
            { url: '/books?page=4', label: '<img src=x onerror=alert(1)>4', active: false },
        ]);

        expect(wrapper.text()).toContain('السابق');
        expect(wrapper.text()).toContain('التالي');
        expect(wrapper.text()).toContain('4');
        expect(wrapper.find('b').exists()).toBe(false);
        expect(wrapper.find('img').exists()).toBe(false);

        const links = wrapper.findAll('a');
        expect(links).toHaveLength(3);
        expect(links[0]!.attributes('href')).toBe('/books?page=1');
        expect(links[0]!.classes()).toContain('text-emerald-400');
        expect(links[0]!.attributes('aria-current')).toBe('page');
        expect(links[1]!.attributes('href')).toBe('/books?page=3');
        expect(links[1]!.attributes('aria-current')).toBeUndefined();
    });

    it('hides the nav when there are no links', () => {
        const wrapper = mountPagination([]);

        expect(wrapper.find('nav').exists()).toBe(false);
    });

    it('hides the nav when there is only a single active page', () => {
        const wrapper = mountPagination([
            { url: null, label: '&laquo; Previous', active: false },
            { url: '/manuscripts?page=1', label: '1', active: true },
            { url: null, label: 'Next &raquo;', active: false },
        ]);

        expect(wrapper.find('nav').exists()).toBe(false);
    });
});
