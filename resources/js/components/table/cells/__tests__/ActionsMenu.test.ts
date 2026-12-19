// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vite-plus/test';

const mock = vi.hoisted(() => ({
    page: {
        props: {
            auth: {
                user: {
                    can: { curate_metadata: true } as Record<string, boolean>,
                },
            },
        },
    },
}));

vi.mock('@inertiajs/vue3', async () => {
    const { defineComponent, h } = await import('vue');

    const Link = defineComponent({
        name: 'Link',
        props: { href: { type: String, required: true } },
        setup(props, { slots }) {
            return () => h('a', { href: props.href }, slots.default?.());
        },
    });

    return { Link, usePage: () => mock.page };
});

import ActionsMenu from '../ActionsMenu.vue';

const baseRow = { id: 'book-1', title: 'كتاب البداية', edit_url: '/books/book-1/edit' };
const column = { key: 'actions', label: 'الإجراءات', cell: 'actions' };
const attachAction = {
    key: 'attach',
    label: 'ضم إلى مجموعة أو سلسلة',
    icon: '📦',
    ability: 'curate_metadata',
};

function mountMenu(
    can: Record<string, boolean>,
    rowActions: Array<Record<string, unknown>> = [attachAction],
    row: Record<string, unknown> = baseRow,
) {
    mock.page.props.auth.user.can = can;

    return mount(ActionsMenu, {
        props: {
            row,
            column,
            value: '',
            rowActions,
        } as never,
    });
}

describe('ActionsMenu row actions', () => {
    it('renders the attach action only when the curate_metadata ability is granted', async () => {
        const denied = mountMenu({ curate_metadata: false });
        expect(denied.find('[data-action="attach"]').exists()).toBe(false);

        const allowed = mountMenu({ curate_metadata: true });
        const button = allowed.find('[data-action="attach"]');
        expect(button.exists()).toBe(true);
        expect(button.text()).toBe('📦');
        expect(button.attributes('title')).toBe('ضم إلى مجموعة أو سلسلة');
        expect(button.attributes('aria-label')).toBe('ضم إلى مجموعة أو سلسلة');

        await button.trigger('click');
        expect(allowed.emitted('action')).toEqual([['attach']]);
    });

    it('honors the per-row visibility predicate', () => {
        const rowAction = {
            ...attachAction,
            visible: (row: { title?: string }) => row.title === 'كتاب البداية',
        };

        expect(mountMenu({ curate_metadata: true }, [rowAction], baseRow).find('[data-action="attach"]').exists()).toBe(
            true,
        );
        expect(
            mountMenu({ curate_metadata: true }, [rowAction], { ...baseRow, title: 'كتاب آخر' })
                .find('[data-action="attach"]')
                .exists(),
        ).toBe(false);
    });

    it('keeps real row links beside the row action', () => {
        const wrapper = mountMenu({ curate_metadata: true });

        expect(wrapper.find('[data-action="attach"]').exists()).toBe(true);
        const edit = wrapper.find('a[href="/books/book-1/edit"]');
        expect(edit.exists()).toBe(true);
        expect(edit.text()).toBe('تعديل');
        expect(wrapper.text()).not.toContain('—');
    });

    it('shows the empty placeholder when no action is visible and no link exists', () => {
        const wrapper = mountMenu({ curate_metadata: false }, [attachAction], { id: 'book-2' });

        expect(wrapper.text()).toBe('—');
    });

    it('renders icon-only links with accessible labels when requested', () => {
        mock.page.props.auth.user.can = { curate_metadata: true };
        const wrapper = mount(ActionsMenu, {
            props: {
                row: baseRow,
                column,
                value: '',
                rowActions: [attachAction],
                iconOnly: true,
            } as never,
        });

        const edit = wrapper.find('a[href="/books/book-1/edit"]');
        expect(edit.text()).toBe('⚙️');
        expect(edit.attributes('title')).toBe('تعديل');
        expect(edit.attributes('aria-label')).toBe('تعديل');
        expect(wrapper.find('[data-action="attach"]').text()).toBe('📦');
    });

    it('selects reference icons from the real row shape', () => {
        const iconFor = (row: Record<string, unknown>, href: string): string =>
            mount(ActionsMenu, {
                props: {
                    row,
                    column,
                    value: '',
                    rowActions: [],
                    iconOnly: true,
                } as never,
            })
                .find(`a[href="${href}"]`)
                .text();

        expect(iconFor({ id: 'm-1', century: '10', reader_url: '/m/1/reader' }, '/m/1/reader')).toBe('🔬');
        expect(iconFor({ id: 'a-1', bitrate: '320', player_url: '/a/1/player' }, '/a/1/player')).toBe('🎧');
        expect(iconFor({ id: 'v-1', player_url: '/v/1/player' }, '/v/1/player')).toBe('🎬');
        expect(iconFor({ id: 'au-1', lifespan: '100', profile_url: '/au/1' }, '/au/1')).toBe('📚');
        expect(iconFor({ id: 'p-1', country: 'لبنان', profile_url: '/p/1' }, '/p/1')).toBe('📖');
        expect(iconFor({ id: 'd-1', restore_url: '/d/1/restore' }, '/d/1/restore')).toBe('♻️');
    });
});
