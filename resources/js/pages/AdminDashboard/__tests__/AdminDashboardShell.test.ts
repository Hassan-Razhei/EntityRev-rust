// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

const mock = vi.hoisted(() => ({
    routerPost: vi.fn(),
    page: {
        url: '/superadmin/dashboard',
        props: {
            auth: {
                user: {
                    id: 'user-1',
                    name: 'مدير النظام الشامل',
                    email: 'admin@admin.com',
                    role: 'super_admin',
                    role_label: 'مدير النظام الشامل',
                    badge_color: 'bg-red-500/10 text-red-500 border-red-500/20',
                    is_active: true,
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
            post: mock.routerPost,
            get: vi.fn(),
            reload: vi.fn(),
            visit: vi.fn(),
        },
    };
});

import { useAdminCockpit } from '../../../composables/useAdminCockpit';
import { libraryConfigs } from '../assets/library';
import AdminDashboardIndex from '../Index.vue';
import AdminDashboardNavbar from '../AdminDashboardNavbar.vue';
import AdminDashboardSidebar from '../AdminDashboardSidebar.vue';

const wrappers: Array<{ unmount: () => void }> = [];

function mockMatchMedia({ desktop = true, dark = false }: { desktop?: boolean; dark?: boolean } = {}): void {
    Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        writable: true,
        value: vi.fn().mockImplementation((query: string) => {
            const matches = query.includes('min-width') ? desktop : dark;

            return {
                matches,
                media: query,
                onchange: null,
                addListener: vi.fn(),
                removeListener: vi.fn(),
                addEventListener: vi.fn(),
                removeEventListener: vi.fn(),
                dispatchEvent: vi.fn(),
            };
        }),
    });
}

beforeEach(() => {
    mockMatchMedia();
    localStorage.clear();
    document.documentElement.classList.remove('dark');
    mock.routerPost.mockClear();
});

afterEach(() => {
    wrappers.splice(0).forEach((wrapper) => wrapper.unmount());
    document.documentElement.classList.remove('dark');
    localStorage.clear();
});

describe('library cockpit config', () => {
    it('adds the copy symbol column, sort option and card field for each library asset', () => {
        const checks = [
            { config: libraryConfigs.manuscripts, label: 'رمز النسخة', after: 'work_code' },
            { config: libraryConfigs.audios, label: 'رمز التسجيل', after: 'event_code' },
            { config: libraryConfigs.videos, label: 'رمز التسجيل', after: 'event_code' },
        ];

        for (const { config, label, after } of checks) {
            const copyIndex = config.columns.findIndex((column) => column.key === 'copy_symbol');

            expect(copyIndex).toBe(config.columns.findIndex((column) => column.key === after) + 1);
            expect(config.columns[copyIndex]).toMatchObject({
                label,
                sortKey: label,
                sortInitial: 'asc',
            });
            expect(config.sortOptions).toContainEqual({ label, sort: label, direction: 'asc' });
            expect(config.cards?.meta).toContainEqual(expect.objectContaining({ field: 'copy_symbol', label }));
        }
    });
});

describe('useAdminCockpit sidebar persistence', () => {
    it('persists the collapsed state across instances on desktop', () => {
        const first = useAdminCockpit();
        expect(first.isSidebarCollapsed.value).toBe(false);

        first.toggleSidebar();
        expect(first.isSidebarCollapsed.value).toBe(true);
        expect(localStorage.getItem('adminCockpitSidebarCollapsed')).toBe('true');

        const second = useAdminCockpit();
        expect(second.isSidebarCollapsed.value).toBe(true);

        second.toggleSidebar();
        expect(second.isSidebarCollapsed.value).toBe(false);
        expect(localStorage.getItem('adminCockpitSidebarCollapsed')).toBe('false');
    });

    it('does not persist the mobile drawer state', () => {
        mockMatchMedia({ desktop: false });
        const cockpit = useAdminCockpit();

        expect(cockpit.isSidebarCollapsed.value).toBe(false);
        cockpit.toggleSidebar();

        expect(cockpit.isMobileNavOpen.value).toBe(true);
        expect(localStorage.getItem('adminCockpitSidebarCollapsed')).toBeNull();
    });
});

describe('AdminDashboardNavbar', () => {
    it('toggles the global theme from the cockpit navbar', async () => {
        const wrapper = mount(AdminDashboardNavbar, {
            props: {
                currentGroupTitle: 'النظام',
                currentViewTitle: 'الإحصائيات',
                isSidebarCollapsed: false,
            },
        });
        wrappers.push(wrapper);
        await nextTick();

        const toggle = wrapper.find('[data-test="theme-toggle"]');
        expect(toggle.exists()).toBe(true);

        await toggle.trigger('click');
        expect(document.documentElement.classList.contains('dark')).toBe(true);
        expect(localStorage.getItem('theme')).toBe('dark');
        expect(toggle.attributes('aria-pressed')).toBe('true');

        await toggle.trigger('click');
        expect(document.documentElement.classList.contains('dark')).toBe(false);
        expect(localStorage.getItem('theme')).toBe('light');
        expect(toggle.attributes('aria-pressed')).toBe('false');
    });

    it('shows the theme toggle and supports the accessible user menu', async () => {
        const wrapper = mount(AdminDashboardNavbar, {
            props: {
                currentGroupTitle: 'النظام',
                currentViewTitle: 'الإحصائيات',
                isSidebarCollapsed: false,
            },
        });
        wrappers.push(wrapper);
        await nextTick();

        expect(wrapper.find('[data-test="theme-toggle"]').exists()).toBe(true);

        const trigger = wrapper.find('button[title="الملف الشخصي وحساب المستخدم"]');
        expect(trigger.attributes('aria-haspopup')).toBe('menu');
        expect(trigger.attributes('aria-expanded')).toBe('false');

        await trigger.trigger('click');
        await nextTick();

        expect(trigger.attributes('aria-expanded')).toBe('true');
        const menu = wrapper.find('#admin-user-menu');
        expect(menu.exists()).toBe(true);
        expect(menu.attributes('role')).toBe('menu');
        expect(menu.text()).toContain('مدير النظام الشامل');
        expect(menu.text()).toContain('admin@admin.com');

        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        await nextTick();
        expect(wrapper.find('#admin-user-menu').exists()).toBe(false);
        expect(trigger.attributes('aria-expanded')).toBe('false');

        await trigger.trigger('click');
        await nextTick();
        document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        await nextTick();
        expect(wrapper.find('#admin-user-menu').exists()).toBe(false);

        await trigger.trigger('click');
        await nextTick();
        const logout = Array.from(wrapper.find('#admin-user-menu').element.querySelectorAll('button')).find((button) =>
            button.textContent?.includes('تسجيل الخروج'),
        );
        expect(logout).toBeTruthy();
        logout?.click();
        await nextTick();
        expect(mock.routerPost).toHaveBeenCalledWith('/logout');
    });
});

function cockpitProps(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    const emptyPage = {
        data: [],
        meta: { total: 0, per_page: 25, current_page: 1, last_page: 1, from: null, to: null },
    };

    return {
        stats: {},
        statusMeta: {},
        assetStatuses: { books: [], manuscripts: [], audios: [], videos: [] },
        recentActivities: [],
        recentUsers: [],
        books: emptyPage,
        manuscripts: emptyPage,
        audios: emptyPage,
        videos: emptyPage,
        authors: emptyPage,
        publishers: emptyPage,
        deletions: [],
        categories: [],
        tags: [],
        versions: [],
        studioBooks: [],
        studioManuscripts: emptyPage,
        studioAudios: emptyPage,
        studioVideos: emptyPage,
        collections: [],
        series: [],
        topics: [],
        ...overrides,
    };
}

describe('AdminDashboardIndex', () => {
    it('scopes the cockpit subtree so the light palette can remap its surfaces', async () => {
        const wrapper = mount(AdminDashboardIndex, {
            props: cockpitProps() as never,
            global: {
                stubs: {
                    AdminDashboardSidebar: true,
                    AdminDashboardNavbar: true,
                    StatsView: true,
                    LibraryView: true,
                    PeopleView: true,
                    SystemView: true,
                    StudioView: true,
                    TaxonomyView: true,
                    OpsView: true,
                    CommandsView: true,
                },
            },
        });
        wrappers.push(wrapper);
        await nextTick();

        const root = wrapper.find('.admin-cockpit');
        expect(root.exists()).toBe(true);
        expect(root.classes()).toContain('bg-[var(--cockpit-bg)]');
    });

    it('passes the real collections and series destinations into the library view', async () => {
        const collections = [{ id: 'collection-1', name: 'المجموعة الأولى' }];
        const series = [{ id: 'series-1', title: 'السلسلة الأولى' }];
        const LibraryViewStub = {
            name: 'LibraryView',
            props: [
                'libraryType',
                'items',
                'stats',
                'statusMeta',
                'assetStatuses',
                'categories',
                'collections',
                'series',
                'createUrl',
                'filters',
            ],
            template: '<div data-test="library-view" />',
        };

        window.location.hash = '#books';
        const wrapper = mount(AdminDashboardIndex, {
            props: cockpitProps({ collections, series }) as never,
            global: {
                stubs: {
                    AdminDashboardSidebar: true,
                    AdminDashboardNavbar: true,
                    StatsView: true,
                    LibraryView: LibraryViewStub,
                    PeopleView: true,
                    SystemView: true,
                    StudioView: true,
                    TaxonomyView: true,
                    OpsView: true,
                    CommandsView: true,
                },
            },
        });
        wrappers.push(wrapper);
        await nextTick();
        await nextTick();

        const library = wrapper.findComponent(LibraryViewStub);
        expect(library.exists()).toBe(true);
        expect(library.props('libraryType')).toBe('books');
        expect(library.props('collections')).toEqual(collections);
        expect(library.props('series')).toEqual(series);

        wrapper.unmount();
        window.history.replaceState(null, '', '/superadmin/dashboard');
    });
});

describe('AdminDashboardSidebar', () => {
    it('exposes group expansion state and emits toggleGroup', async () => {
        const wrapper = mount(AdminDashboardSidebar, {
            props: {
                stats: {},
                currentViewKey: 'stats',
                isCollapsed: false,
                isMobileOpen: false,
                collapsedGroups: {},
                allExpanded: true,
                allCollapsed: false,
            } as never,
        });
        wrappers.push(wrapper);
        await nextTick();

        expect(wrapper.find('span.text-\\[\\#ffffff\\]').text()).toBe('E');

        const group = wrapper.find('button[title="المكتبة"]');
        expect(group.attributes('aria-expanded')).toBe('true');
        expect(group.attributes('aria-controls')).toBe('cockpit-group-library');
        expect(wrapper.find('#cockpit-group-library').exists()).toBe(true);

        await group.trigger('click');
        expect(wrapper.emitted('toggleGroup')).toEqual([['library']]);

        await wrapper.setProps({ collapsedGroups: { library: true } } as never);
        expect(group.attributes('aria-expanded')).toBe('false');
    });
});
