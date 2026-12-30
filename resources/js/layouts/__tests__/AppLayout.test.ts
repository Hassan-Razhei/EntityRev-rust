// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

interface TestUser {
    id: string;
    name: string;
    email: string;
    role: string;
    role_label: string;
    can: Record<string, boolean>;
}

const mock = vi.hoisted(() => ({
    routerGet: vi.fn(),
    routerPost: vi.fn(),
    routerVisit: vi.fn(),
    page: {
        url: '/dashboard',
        props: {
            status: null as string | null,
            auth: { user: null as TestUser | null },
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
            visit: mock.routerVisit,
        },
    };
});

import AppLayout from '../AppLayout.vue';

const baseUser: TestUser = {
    id: 'user-1',
    name: 'أحمد علي',
    email: 'ahmed@example.com',
    role: 'user',
    role_label: 'مستخدم',
    can: {},
};

const wrappers: Array<{ unmount: () => void }> = [];

function setUser(overrides: Partial<TestUser> = {}): void {
    mock.page.props.auth = {
        user: {
            ...baseUser,
            ...overrides,
            can: { ...baseUser.can, ...overrides.can },
        },
    };
}

function mockPrefersDark(matches: boolean): void {
    Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        writable: true,
        value: vi.fn().mockImplementation((query: string) => ({
            matches,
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

function mountLayout(title = 'الصفحة'): ReturnType<typeof mount> {
    const wrapper = mount(AppLayout, { props: { title } });
    wrappers.push(wrapper);
    return wrapper;
}

beforeEach(() => {
    window.history.replaceState(null, '', '/dashboard');
    setUser();
    mock.page.url = '/dashboard';
    mock.page.props.status = null;
    mockPrefersDark(false);
    localStorage.clear();
    document.documentElement.classList.remove('dark');
    mock.routerGet.mockClear();
    mock.routerPost.mockClear();
    mock.routerVisit.mockClear();
});

afterEach(() => {
    wrappers.splice(0).forEach((wrapper) => wrapper.unmount());
    document.documentElement.classList.remove('dark');
    localStorage.clear();
});

describe('AppLayout content surface', () => {
    it('uses a theme-aware content surface for light and dark modes', async () => {
        const wrapper = mountLayout();
        await nextTick();

        const panel = wrapper.find('main > div');

        expect(panel.classes()).toContain('app-surface');
        expect(panel.classes()).toContain('bg-[#ffffff]');
        expect(panel.classes()).toContain('text-gray-900');
        expect(panel.classes()).toContain('dark:bg-transparent');
        expect(panel.classes()).toContain('dark:text-[#EDEDEC]');
    });
});

describe('AppLayout theme toggle', () => {
    it('defaults to light when no preference is stored and the system prefers light', async () => {
        const wrapper = mountLayout();
        await nextTick();

        expect(document.documentElement.classList.contains('dark')).toBe(false);
        expect(localStorage.getItem('theme')).toBeNull();
        expect(wrapper.find('[data-test="theme-toggle"]').attributes('aria-pressed')).toBe('false');
    });

    it('follows prefers-color-scheme: dark when no theme is stored', async () => {
        mockPrefersDark(true);
        const wrapper = mountLayout();
        await nextTick();

        expect(document.documentElement.classList.contains('dark')).toBe(true);
        expect(wrapper.find('[data-test="theme-toggle"]').attributes('aria-pressed')).toBe('true');
    });

    it('honors a stored theme over the system preference', async () => {
        localStorage.setItem('theme', 'dark');
        mockPrefersDark(false);

        const first = mountLayout();
        await nextTick();
        expect(document.documentElement.classList.contains('dark')).toBe(true);

        first.unmount();
        localStorage.setItem('theme', 'light');
        mockPrefersDark(true);

        mountLayout();
        await nextTick();
        expect(document.documentElement.classList.contains('dark')).toBe(false);
    });

    it('toggles the dark class and persists the choice across remounts', async () => {
        const wrapper = mountLayout();
        await nextTick();

        await wrapper.find('[data-test="theme-toggle"]').trigger('click');
        expect(document.documentElement.classList.contains('dark')).toBe(true);
        expect(localStorage.getItem('theme')).toBe('dark');

        wrapper.unmount();
        document.documentElement.classList.remove('dark');

        const second = mountLayout();
        await nextTick();
        expect(document.documentElement.classList.contains('dark')).toBe(true);

        await second.find('[data-test="theme-toggle"]').trigger('click');
        expect(document.documentElement.classList.contains('dark')).toBe(false);
        expect(localStorage.getItem('theme')).toBe('light');
    });
});

describe('AppLayout grouped sidebar', () => {
    it('renders grouped navigation for a regular user without restricted links', async () => {
        const wrapper = mountLayout();
        await nextTick();

        expect(wrapper.find('[data-group="main"]').exists()).toBe(true);
        expect(wrapper.find('[data-group="library"]').exists()).toBe(true);
        expect(wrapper.find('[data-group="people"]').exists()).toBe(true);
        expect(wrapper.find('[data-group="organization"]').exists()).toBe(true);
        expect(wrapper.find('[data-group="community"]').exists()).toBe(true);
        expect(wrapper.find('[data-group="studio"]').exists()).toBe(false);
        expect(wrapper.find('[data-group="system"]').exists()).toBe(false);

        for (const href of ['/dashboard', '/search', '/books', '/authors', '/categories', '/comments', '/notes']) {
            expect(wrapper.find(`[data-href="${href}"]`).exists()).toBe(true);
        }

        for (const href of ['/superadmin/dashboard', '/studio/resume', '/activities', '/deletions']) {
            expect(wrapper.find(`[data-href="${href}"]`).exists()).toBe(false);
        }

        expect(wrapper.find('[data-test="app-sidebar"]').text()).not.toContain('1,482');
        expect(wrapper.find('[data-test="app-sidebar"]').text()).not.toContain('428');
    });

    it('renders cockpit, studio, and audit links according to role and permissions', async () => {
        setUser({ role: 'super_admin', can: { access_studio: true, view_audit_logs: true } });
        const wrapper = mountLayout();
        await nextTick();

        for (const href of ['/superadmin/dashboard', '/studio/resume', '/activities', '/deletions']) {
            expect(wrapper.find(`[data-href="${href}"]`).exists()).toBe(true);
        }
        expect(wrapper.find('[data-group="studio"]').exists()).toBe(true);
        expect(wrapper.find('[data-group="system"]').exists()).toBe(true);
    });

    it('shows the studio only for users with studio access', async () => {
        setUser({ role: 'editor', role_label: 'محرر', can: { access_studio: true } });
        const wrapper = mountLayout();
        await nextTick();

        expect(wrapper.find('[data-href="/studio/resume"]').exists()).toBe(true);
        expect(wrapper.find('[data-group="studio"]').exists()).toBe(true);
        expect(wrapper.find('[data-href="/superadmin/dashboard"]').exists()).toBe(false);
        expect(wrapper.find('[data-href="/activities"]').exists()).toBe(false);
        expect(wrapper.find('[data-group="system"]').exists()).toBe(false);
    });

    it('collapses and expands a navigation group', async () => {
        const wrapper = mountLayout();
        await nextTick();

        const toggle = wrapper.find('[aria-controls="nav-group-items-library"]');
        const items = wrapper.find('#nav-group-items-library');

        expect(toggle.attributes('aria-expanded')).toBe('true');
        expect(items.classes()).toContain('grid-rows-[1fr]');

        await toggle.trigger('click');
        expect(toggle.attributes('aria-expanded')).toBe('false');
        expect(items.classes()).toContain('grid-rows-[0fr]');

        await toggle.trigger('click');
        expect(toggle.attributes('aria-expanded')).toBe('true');
        expect(items.classes()).toContain('grid-rows-[1fr]');
    });

    it('collapses and expands all groups from the toolbar', async () => {
        const wrapper = mountLayout();
        await nextTick();

        await wrapper.find('button[aria-label="طي كافة المجموعات"]').trigger('click');
        expect(wrapper.find('[aria-controls="nav-group-items-library"]').attributes('aria-expanded')).toBe('false');
        expect(wrapper.find('[aria-controls="nav-group-items-people"]').attributes('aria-expanded')).toBe('false');

        await wrapper.find('button[aria-label="توسيع كافة المجموعات"]').trigger('click');
        expect(wrapper.find('[aria-controls="nav-group-items-library"]').attributes('aria-expanded')).toBe('true');
        expect(wrapper.find('[aria-controls="nav-group-items-people"]').attributes('aria-expanded')).toBe('true');
    });

    it('collapses the whole sidebar and persists isSidebarOpen across remounts', async () => {
        const wrapper = mountLayout();
        await nextTick();

        const sidebar = wrapper.find('[data-test="app-sidebar"]');
        expect(sidebar.attributes('data-open')).toBe('true');
        expect(wrapper.find('[data-test="sidebar-toggle"]').attributes('aria-label')).toBe('طي القائمة الجانبية');

        await wrapper.find('[data-test="sidebar-toggle"]').trigger('click');
        expect(sidebar.attributes('data-open')).toBe('false');
        expect(localStorage.getItem('isSidebarOpen')).toBe('false');
        expect(wrapper.find('[data-test="sidebar-toggle"]').attributes('aria-label')).toBe('توسيع القائمة الجانبية');

        wrapper.unmount();

        const second = mountLayout();
        await nextTick();

        expect(second.find('[data-test="app-sidebar"]').attributes('data-open')).toBe('false');
        expect(second.find('[data-test="sidebar-toggle"]').attributes('aria-label')).toBe('توسيع القائمة الجانبية');

        await second.find('[data-test="sidebar-toggle"]').trigger('click');
        expect(second.find('[data-test="app-sidebar"]').attributes('data-open')).toBe('true');
        expect(localStorage.getItem('isSidebarOpen')).toBe('true');
    });

    it('opens and closes the mobile sidebar drawer with an overlay', async () => {
        const wrapper = mountLayout();
        await nextTick();

        const mobileToggle = wrapper.find('[data-test="mobile-menu-toggle"]');
        const sidebar = wrapper.find('[data-test="app-sidebar"]');

        expect(mobileToggle.attributes('aria-expanded')).toBe('false');
        expect(sidebar.classes()).toContain('translate-x-full');
        expect(wrapper.find('[data-test="sidebar-overlay"]').exists()).toBe(false);

        await mobileToggle.trigger('click');
        expect(mobileToggle.attributes('aria-expanded')).toBe('true');
        expect(sidebar.classes()).toContain('translate-x-0');
        expect(wrapper.find('[data-test="sidebar-overlay"]').exists()).toBe(true);

        await wrapper.find('[data-test="sidebar-overlay"]').trigger('click');
        expect(mobileToggle.attributes('aria-expanded')).toBe('false');
        expect(wrapper.find('[data-test="sidebar-overlay"]').exists()).toBe(false);
    });

    it('marks the closed mobile sidebar inert and restores it when opened', async () => {
        const originalWidth = window.innerWidth;
        Object.defineProperty(window, 'innerWidth', { configurable: true, value: 500 });
        window.dispatchEvent(new Event('resize'));
        const wrapper = mountLayout();
        await nextTick();

        const sidebar = wrapper.find('[data-test="app-sidebar"]');
        expect(sidebar.attributes('inert')).toBeDefined();
        expect(sidebar.attributes('aria-hidden')).toBe('true');

        await wrapper.find('[data-test="mobile-menu-toggle"]').trigger('click');
        expect(sidebar.attributes('inert')).toBeUndefined();
        expect(sidebar.attributes('aria-hidden')).toBeUndefined();

        Object.defineProperty(window, 'innerWidth', { configurable: true, value: originalWidth });
        window.dispatchEvent(new Event('resize'));
    });
});

describe('AppLayout user menu', () => {
    it('shows the current user and opens a dropdown with dashboard and logout actions', async () => {
        setUser({ name: 'سارة حسن', role_label: 'مديرة النظام', email: 'sara@example.com', role: 'super_admin' });
        const wrapper = mountLayout();
        await nextTick();

        const trigger = wrapper.find('[data-test="user-menu-trigger"]');
        expect(trigger.attributes('aria-expanded')).toBe('false');
        expect(wrapper.text()).toContain('سارة حسن');
        expect(wrapper.text()).toContain('مديرة النظام');
        expect(wrapper.find('[data-test="user-menu"]').exists()).toBe(false);

        await trigger.trigger('click');
        await nextTick();

        expect(trigger.attributes('aria-expanded')).toBe('true');
        const menu = wrapper.find('[data-test="user-menu"]');
        expect(menu.exists()).toBe(true);
        expect(menu.text()).toContain('سارة حسن');
        expect(menu.text()).toContain('مديرة النظام');
        expect(menu.text()).toContain('sara@example.com');

        const dashboard = menu.find('a[data-href="/dashboard"]');
        expect(dashboard.exists()).toBe(true);
        expect(dashboard.text()).toContain('لوحة التحكم الرئيسية');

        const logout = menu.find('button[data-href="/logout"]');
        expect(logout.exists()).toBe(true);
        expect(logout.attributes('data-method')).toBe('post');
        expect(logout.text()).toContain('تسجيل الخروج');

        await trigger.trigger('click');
        expect(wrapper.find('[data-test="user-menu"]').exists()).toBe(false);
    });

    it('closes the dropdown on outside click', async () => {
        const wrapper = mountLayout();
        await nextTick();

        await wrapper.find('[data-test="user-menu-trigger"]').trigger('click');
        expect(wrapper.find('[data-test="user-menu"]').exists()).toBe(true);

        document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        await nextTick();

        expect(wrapper.find('[data-test="user-menu"]').exists()).toBe(false);
    });

    it('closes the dropdown on Escape', async () => {
        const wrapper = mountLayout();
        await nextTick();

        await wrapper.find('[data-test="user-menu-trigger"]').trigger('click');
        expect(wrapper.find('[data-test="user-menu"]').exists()).toBe(true);

        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        await nextTick();

        expect(wrapper.find('[data-test="user-menu"]').exists()).toBe(false);
    });

    it('closes the dropdown when a menu link is chosen', async () => {
        const wrapper = mountLayout();
        await nextTick();

        await wrapper.find('[data-test="user-menu-trigger"]').trigger('click');
        await wrapper.find('[data-test="user-menu"] a[data-href="/dashboard"]').trigger('click');

        expect(wrapper.find('[data-test="user-menu"]').exists()).toBe(false);
    });
});

describe('AppLayout top-bar search', () => {
    it('navigates to /search with the trimmed query', async () => {
        const wrapper = mountLayout();
        await nextTick();

        const input = wrapper.find('[data-test="global-search-input"]');
        await input.setValue('  كتب التراث  ');
        await wrapper.find('form[role="search"]').trigger('submit');
        await flushPromises();

        expect(mock.routerGet).toHaveBeenCalledTimes(1);
        expect(mock.routerGet).toHaveBeenCalledWith('/search', { q: 'كتب التراث' });
    });

    it('submits on Enter from the search input', async () => {
        const wrapper = mountLayout();
        await nextTick();

        const input = wrapper.find('[data-test="global-search-input"]');
        await input.setValue('مخطوطات');
        await input.trigger('keydown', { key: 'Enter' });
        await flushPromises();

        expect(mock.routerGet).toHaveBeenCalledWith('/search', { q: 'مخطوطات' });
    });

    it('ignores empty and whitespace-only queries', async () => {
        const wrapper = mountLayout();
        await nextTick();

        const form = wrapper.find('form[role="search"]');
        await form.trigger('submit');

        const input = wrapper.find('[data-test="global-search-input"]');
        await input.setValue('    ');
        await form.trigger('submit');
        await flushPromises();

        expect(mock.routerGet).not.toHaveBeenCalled();
    });

    it('keeps the search input and submit button rendered for mobile layouts', async () => {
        const wrapper = mountLayout();
        await nextTick();

        const input = wrapper.find('[data-test="global-search-input"]');
        const submit = wrapper.find('[data-test="global-search-submit"]');

        expect(input.exists()).toBe(true);
        expect(input.classes()).not.toContain('hidden');
        expect(submit.exists()).toBe(true);
        expect(submit.attributes('aria-label')).toBe('تنفيذ البحث');
    });
});

describe('AppLayout skip link', () => {
    it('links keyboard users to the main content', async () => {
        const wrapper = mountLayout();
        await nextTick();

        const skip = wrapper.find('[data-test="skip-link"]');
        expect(skip.exists()).toBe(true);
        expect(skip.attributes('href')).toBe('#main-content');
        expect(skip.text()).toBe('تخطَّ إلى المحتوى');

        const main = wrapper.find('main');
        expect(main.attributes('id')).toBe('main-content');
        expect(main.attributes('tabindex')).toBe('-1');
    });
});

describe('AppLayout shell', () => {
    it('renders the shared status flash', async () => {
        mock.page.props.status = 'تم حفظ التغييرات';
        const wrapper = mountLayout();
        await nextTick();

        expect(wrapper.text()).toContain('تم حفظ التغييرات');
    });

    it('returns to the cockpit target when the entity was opened from it', async () => {
        window.history.replaceState(null, '', '/books/book-1?return_to=%2Fsuperadmin%2Fdashboard%3Fpage%3D2%23books');
        const wrapper = mountLayout();
        await nextTick();

        const back = wrapper.find('[data-test="back-button"]');
        expect(back.exists()).toBe(true);
        expect(back.attributes('aria-label')).toBe('رجوع');

        await back.trigger('click');

        expect(mock.routerVisit).toHaveBeenCalledWith('/superadmin/dashboard?page=2#books', { replace: true });
    });
});
