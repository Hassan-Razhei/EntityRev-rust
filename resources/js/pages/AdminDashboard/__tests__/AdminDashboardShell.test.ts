// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

const mock = vi.hoisted(() => ({
    routerPost: vi.fn(),
    page: {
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
