// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

const mock = vi.hoisted(() => ({
    routerGet: vi.fn(),
    routerPost: vi.fn(),
    page: {
        url: '/dashboard',
        props: {
            status: null as string | null,
            auth: {
                user: {
                    id: 'user-1',
                    name: 'مدير النظام الشامل',
                    email: 'admin@admin.com',
                    role: 'super_admin',
                    role_label: 'مدير النظام الشامل',
                    can: {
                        access_studio: true,
                        view_audit_logs: true,
                    },
                },
            },
        },
    },
}));

vi.mock('@inertiajs/vue3', async () => {
    const { defineComponent, h } = await import('vue');

    const Head = defineComponent({
        name: 'Head',
        props: ['title'],
        render: () => h('div'),
    });

    const Link = defineComponent({
        name: 'Link',
        inheritAttrs: false,
        props: {
            href: { type: String, required: true },
            method: { type: String, default: 'get' },
            as: { type: String, default: 'a' },
        },
        emits: ['click'],
        setup(props, { attrs, emit, slots }) {
            return () =>
                h(
                    props.as === 'button' ? 'button' : 'a',
                    {
                        ...attrs,
                        ...(props.as === 'button' ? { type: 'button' } : { href: props.href }),
                        'data-href': props.href,
                        'data-method': props.method,
                        onClick: (event: MouseEvent) => emit('click', event),
                    },
                    slots.default?.(),
                );
        },
    });

    return {
        Head,
        Link,
        usePage: () => mock.page,
        router: {
            get: mock.routerGet,
            post: mock.routerPost,
            reload: vi.fn(),
            visit: vi.fn(),
        },
    };
});

import Dashboard from '../../pages/Dashboard.vue';
import SearchIndex from '../../pages/Search/Index.vue';

const wrappers: Array<{ unmount: () => void }> = [];

function mockMatchMedia(): void {
    Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        writable: true,
        value: vi.fn().mockImplementation((query: string) => ({
            matches: false,
            media: query,
            onchange: null,
            addListener: vi.fn(),
            removeListener: vi.fn(),
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
            dispatchEvent: vi.fn(),
        })),
    });
}

beforeEach(() => {
    mockMatchMedia();
    localStorage.clear();
    document.documentElement.classList.remove('dark');
    mock.routerGet.mockClear();
    mock.routerPost.mockClear();
});

afterEach(() => {
    wrappers.splice(0).forEach((wrapper) => wrapper.unmount());
    document.documentElement.classList.remove('dark');
    localStorage.clear();
});

describe('standalone pages inside AppLayout', () => {
    it('renders the dashboard inside the shared app shell', async () => {
        const wrapper = mount(Dashboard);
        wrappers.push(wrapper);
        await nextTick();

        expect(wrapper.find('[data-test="app-sidebar"]').exists()).toBe(true);
        expect(wrapper.find('[data-test="theme-toggle"]').exists()).toBe(true);
        expect(wrapper.find('[data-test="user-menu-trigger"]').exists()).toBe(true);
        expect(wrapper.find('[data-test="global-search-input"]').exists()).toBe(true);
        expect(wrapper.find('[data-test="app-sidebar"]').text()).toContain('المكتبة');
        expect(wrapper.find('h1').text()).toContain('مدير النظام الشامل');

        const panel = wrapper.find('main > div');
        const card = wrapper.find('main .grid a');

        expect(panel.classes()).toContain('app-surface');
        expect(panel.classes()).toContain('bg-[#ffffff]');
        expect(panel.classes()).toContain('text-gray-900');
        expect(panel.classes()).toContain('dark:bg-transparent');
        expect(card.classes()).toContain('bg-white/5');
        expect(card.classes()).toContain('border-white/10');
    });

    it('renders the search page inside the shared app shell and submits the page form', async () => {
        const wrapper = mount(SearchIndex, {
            props: {
                term: 'ابن خلدون',
                results: {
                    books: [{ id: 'book-1', title: 'مقدمة ابن خلدون' }],
                    manuscripts: [],
                    audios: [],
                    videos: [],
                    authors: [],
                    publishers: [],
                    bookers: [],
                    categories: [],
                    topics: [],
                    series: [],
                    collections: [],
                    tags: [],
                    languages: [],
                    shelves: [],
                    comments: [],
                    notes: [],
                    activities: [],
                    deletions: [],
                },
                totals: {
                    books: 1,
                    manuscripts: 0,
                    audios: 0,
                    videos: 0,
                    authors: 0,
                    publishers: 0,
                    bookers: 0,
                    categories: 0,
                    topics: 0,
                    series: 0,
                    collections: 0,
                    tags: 0,
                    languages: 0,
                    shelves: 0,
                    comments: 0,
                    notes: 0,
                    activities: 0,
                    deletions: 0,
                },
            },
        });
        wrappers.push(wrapper);
        await nextTick();

        expect(wrapper.find('[data-test="app-sidebar"]').exists()).toBe(true);
        expect(wrapper.find('[data-test="global-search-input"]').exists()).toBe(true);
        expect(wrapper.find('h1').text()).toBe('البحث الشامل');
        expect(wrapper.text()).toContain('مقدمة ابن خلدون');

        const input = wrapper.find('input[placeholder="اكتب كلمة البحث..."]');
        await input.setValue('الكتب');
        await wrapper.find('main form').trigger('submit');
        await flushPromises();

        expect(mock.routerGet).toHaveBeenCalledWith(
            '/search',
            { q: 'الكتب' },
            expect.objectContaining({ preserveState: true }),
        );
    });
});
