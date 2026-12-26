// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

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
        setup(props, { slots, attrs }) {
            return () => h('a', { ...attrs, href: props.href }, slots.default?.());
        },
    });

    return { Link, usePage: () => mock.page };
});

import { statusMetaKey, type CardConfig, type RowAction } from '../../../composables/tableContracts';
import AssetCards from '../AssetCards.vue';

interface CardRow {
    id: string;
    title: string | null;
    status: string | null;
    author: string | null;
    isbn: string | null;
    description: string | null;
    has_cover?: boolean;
    reader_url?: string | null;
    edit_url?: string | null;
    studio_url?: string | null;
    player_url?: string | null;
    show_url?: string | null;
    restore_url?: string | null;
    is_academic?: boolean | null;
    versions_count?: number | null;
    current_node?: string | null;
    editor_name?: string | null;
}

const publishedMeta = {
    published: { label: 'منشور', color: '#10b981', group: 'نشر', weight: 1 },
};

const baseCard: CardConfig<CardRow> = {
    titleField: 'title',
    statusField: 'status',
    descriptionField: 'description',
    thumbnail: true,
    meta: [
        { field: 'author', label: 'المؤلف' },
        { field: 'isbn', label: 'ISBN', mono: true },
    ],
};

function makeRow(overrides: Partial<CardRow> = {}): CardRow {
    return {
        id: 'book-1',
        title: 'كتاب البداية',
        status: 'published',
        author: 'مؤلف الكتاب',
        isbn: '978-1',
        description: 'وصف الكتاب',
        has_cover: true,
        reader_url: '/books/book-1/reader',
        edit_url: '/books/book-1/edit',
        studio_url: '/studio/book/book-1',
        ...overrides,
    };
}

const wrappers: Array<{ unmount: () => void }> = [];

afterEach(() => {
    while (wrappers.length > 0) wrappers.pop()?.unmount();
    vi.restoreAllMocks();
});

function mountCards(
    rows: CardRow[],
    options: {
        card?: CardConfig<CardRow>;
        selectedIds?: string[];
        selectable?: boolean;
        rowActions?: RowAction<CardRow>[];
        rowClickable?: boolean;
        emptyTitle?: string;
        emptyDescription?: string;
        statusMeta?: Record<string, { label: string; color: string; group: string; weight: number }>;
        slots?: Record<string, string>;
    } = {},
) {
    const wrapper = mount(AssetCards, {
        props: {
            rows,
            card: options.card ?? baseCard,
            selectedIds: options.selectedIds ?? [],
            selectable: options.selectable ?? false,
            rowActions: options.rowActions ?? [],
            rowClickable: options.rowClickable ?? false,
            emptyTitle: options.emptyTitle,
            emptyDescription: options.emptyDescription,
        } as never,
        slots: (options.slots ?? {}) as never,
        global: {
            provide: {
                [statusMetaKey]: options.statusMeta ?? {},
            } as never,
        },
    });
    wrappers.push(wrapper);

    return wrapper;
}

describe('AssetCards', () => {
    it('renders real title, status badge, meta, description, thumbnail and links', () => {
        const wrapper = mountCards([makeRow()], { statusMeta: publishedMeta });
        const card = wrapper.find('[data-card-id="book-1"]');

        expect(card.exists()).toBe(true);
        expect(card.find('h3').text()).toBe('كتاب البداية');
        expect(card.find('h3').element.parentElement?.textContent?.trim()).toBe('كتاب البداية');
        expect(card.find('[data-card-footer]').classes()).toContain('flex-nowrap');
        expect(card.find('[data-card-footer]').text()).toContain('منشور');
        expect(card.text()).toContain('منشور');
        expect(card.findAll('dt').map((node) => node.text())).toEqual(['المؤلف', 'ISBN']);
        expect(card.findAll('dd').map((node) => node.text())).toEqual(['مؤلف الكتاب', '978-1']);
        expect(card.findAll('dd')[1].classes()).toContain('font-mono');
        expect(card.text()).toContain('وصف الكتاب');

        const thumbnail = card.find('[role="img"]');
        expect(thumbnail.exists()).toBe(true);
        expect(thumbnail.attributes('aria-label')).toBe('كتاب البداية');
        expect(thumbnail.text()).toContain('ك');

        expect(card.find('a[href="/books/book-1/reader"]').text()).toBe('📖');
        expect(card.find('a[href="/books/book-1/reader"]').attributes('aria-label')).toBe('قراءة');
        expect(card.find('a[href="/books/book-1/edit"]').text()).toBe('⚙️');
        expect(card.find('a[href="/books/book-1/edit"]').attributes('title')).toBe('تعديل');
        expect(card.find('a[href="/studio/book/book-1"]').text()).toBe('✍️');
        expect(card.find('a[href="/studio/book/book-1"]').attributes('aria-label')).toBe('الاستوديو');
    });

    it('omits empty or missing fields without fallback values', () => {
        const empty = makeRow({
            id: 'empty-1',
            title: '   ',
            status: null,
            author: '',
            isbn: null,
            description: '  ',
            reader_url: null,
            edit_url: null,
            studio_url: null,
        });
        const wrapper = mountCards([empty], { statusMeta: publishedMeta });
        const card = wrapper.find('[data-card-id="empty-1"]');

        expect(card.exists()).toBe(true);
        expect(card.find('h3').exists()).toBe(false);
        expect(card.find('dl').exists()).toBe(false);
        expect(card.find('p').exists()).toBe(false);
        expect(card.find('[role="img"]').exists()).toBe(false);
        expect(card.find('[data-card-footer]').text()).toBe('');
        expect(card.text().trim()).toBe('');
        expect(card.html()).not.toContain('—');
        expect(card.html()).not.toContain('بدون عنوان');
        expect(card.text()).not.toContain('منشور');

        const partial = makeRow({
            id: 'partial-1',
            title: 'عنوان جزئي',
            status: '',
            isbn: null,
            description: null,
        });
        const partialWrapper = mountCards([partial]);
        expect(partialWrapper.findAll('dt').map((node) => node.text())).toEqual(['المؤلف']);
        expect(partialWrapper.text()).not.toContain('ISBN');
    });

    it('renders only validated internal row links', () => {
        const row = makeRow({
            id: 'links-1',
            reader_url: '/books/links-1/reader',
            player_url: '//evil.test/player',
            show_url: '/\\evil.test/show',
            edit_url: 'javascript:alert(1)',
            studio_url: 'https://evil.test/studio',
            restore_url: '/deletions/links-1/restore',
        });
        const wrapper = mountCards([row]);

        expect(wrapper.findAll('a').map((link) => link.attributes('href'))).toEqual([
            '/books/links-1/reader',
            '/deletions/links-1/restore',
        ]);
        expect(wrapper.html()).not.toContain('javascript:');
        expect(wrapper.html()).not.toContain('evil.test');
    });

    it('renders meta icons visually while keeping labels accessible', () => {
        const custom: CardConfig<CardRow> = {
            titleField: 'title',
            meta: [
                { field: 'author', label: 'المؤلف', icon: '👤' },
                { field: 'isbn', label: 'ISBN', icon: '🔗', mono: true },
            ],
        };
        const wrapper = mountCards([makeRow()], { card: custom });
        const terms = wrapper.findAll('dt');

        expect(terms[0].text()).toContain('👤');
        expect(terms[0].find('.sr-only').text()).toBe('المؤلف');
        expect(terms[0].attributes('title')).toBe('المؤلف');
        expect(terms[1].text()).toContain('🔗');
        expect(wrapper.find('dd').attributes('title')).toBe('مؤلف الكتاب');
    });

    it('renders configured badges and formatted meta values while keeping zero', () => {
        const custom: CardConfig<CardRow> = {
            titleField: 'title',
            badgeField: 'is_academic',
            badgeFormat: (value) => (value === true ? 'أكاديمي' : 'غير أكاديمي'),
            meta: [{ field: 'versions_count', label: 'الإصدارات', format: (value) => `${String(value)} إصداراً` }],
        };
        const row = makeRow({
            id: 'publisher-1',
            title: 'دار النشر',
            status: null,
            description: null,
            is_academic: true,
            versions_count: 0,
        });
        const wrapper = mountCards([row], { card: custom });
        const card = wrapper.find('[data-card-id="publisher-1"]');

        expect(card.text()).toContain('أكاديمي');
        expect(card.find('dt').text()).toBe('الإصدارات');
        expect(card.find('dd').text()).toBe('0 إصداراً');
    });

    it('renders studio book fields from real values and omits null ones', () => {
        const studioCard: CardConfig<CardRow> = {
            titleField: 'title',
            meta: [
                { field: 'current_node', label: 'العقدة الحالية', icon: '📍' },
                { field: 'editor_name', label: 'آخر محرر', icon: '✍️' },
            ],
        };
        const full = makeRow({
            id: 'studio-1',
            title: 'كتاب قيد التحرير',
            status: null,
            description: null,
            current_node: 'باب الإيمان',
            editor_name: 'محرر الاستوديو',
        });
        const wrapper = mountCards([full], { card: studioCard });
        const card = wrapper.find('[data-card-id="studio-1"]');

        expect(card.findAll('dd').map((node) => node.text())).toEqual(['باب الإيمان', 'محرر الاستوديو']);

        const empty = makeRow({
            id: 'studio-2',
            title: 'كتاب بلا عقد',
            status: null,
            description: null,
            current_node: null,
            editor_name: null,
        });
        const emptyWrapper = mountCards([empty], { card: studioCard });
        const emptyCard = emptyWrapper.find('[data-card-id="studio-2"]');
        expect(emptyCard.find('dl').exists()).toBe(false);
        expect(emptyCard.find('dd').exists()).toBe(false);
    });

    it('handles a null title without rendering fallback text', () => {
        const row = makeRow({
            id: 'null-title-1',
            title: null,
            status: null,
            description: null,
            author: null,
            isbn: null,
            has_cover: false,
            reader_url: null,
            edit_url: null,
            studio_url: null,
        });
        const wrapper = mountCards([row]);
        const card = wrapper.find('[data-card-id="null-title-1"]');

        expect(card.exists()).toBe(true);
        expect(card.find('h3').exists()).toBe(false);
        expect(card.find('[role="img"]').exists()).toBe(false);
        expect(card.text().trim()).toBe('');
    });

    it('toggles row selection through selectedIds and supports select-all', async () => {
        const rows = [makeRow({ id: 'a' }), makeRow({ id: 'b' })];
        const wrapper = mountCards(rows, { selectable: true, selectedIds: ['b'] });
        const first = wrapper.find('input[aria-label="تحديد الصف a"]');
        const second = wrapper.find('input[aria-label="تحديد الصف b"]');

        expect(first.exists()).toBe(true);
        expect((first.element as HTMLInputElement).checked).toBe(false);
        expect((second.element as HTMLInputElement).checked).toBe(true);

        await first.setValue(true);
        expect(wrapper.emitted('update:selectedIds')).toEqual([[['b', 'a']]]);

        const fresh = mountCards(rows, { selectable: true });
        expect(fresh.find('input[aria-label="تحديد الصف a"]').exists()).toBe(true);

        await fresh.find('input[aria-label="تحديد كل الصفوف"]').setValue(true);
        expect(fresh.emitted('update:selectedIds')).toEqual([[['a', 'b']]]);

        const readOnly = mountCards(rows);
        expect(readOnly.find('input[type="checkbox"]').exists()).toBe(false);
    });

    it('renders the shared empty state with forwarded actions', () => {
        const wrapper = mountCards([], {
            emptyTitle: 'لا توجد كتب بعد',
            emptyDescription: 'أضف أول كتاب إلى المكتبة.',
            slots: { actions: '<button type="button">إضافة كتاب</button>' },
        });

        expect(wrapper.text()).toContain('لا توجد كتب بعد');
        expect(wrapper.text()).toContain('أضف أول كتاب إلى المكتبة.');
        expect(wrapper.find('button').text()).toBe('إضافة كتاب');
        expect(wrapper.findAll('[data-card-id]')).toHaveLength(0);
    });

    it('emits row-click for clickable cards and ignores nested controls', async () => {
        const row = makeRow();
        const wrapper = mountCards([row], { rowClickable: true, selectable: true });
        const card = wrapper.find('[data-card-id="book-1"]');

        expect(card.attributes('tabindex')).toBe('0');
        expect(card.classes()).toContain('cursor-pointer');

        await card.trigger('click');
        expect(wrapper.emitted('row-click')).toEqual([[row]]);

        await card.trigger('keydown', { key: 'Enter' });
        expect(wrapper.emitted('row-click')).toEqual([[row], [row]]);

        await card.find('a[href="/books/book-1/reader"]').trigger('click');
        await card.find('input[type="checkbox"]').trigger('click');
        expect(wrapper.emitted('row-click')).toEqual([[row], [row]]);

        const readOnly = mountCards([row]);
        expect(readOnly.find('[data-card-id="book-1"]').classes()).not.toContain('cursor-pointer');
        expect(readOnly.find('[data-card-id="book-1"]').attributes('tabindex')).toBeUndefined();
        await readOnly.find('[data-card-id="book-1"]').trigger('click');
        expect(readOnly.emitted('row-click')).toBeUndefined();
    });

    it('forwards visible row actions with their row and honors abilities', async () => {
        const row = makeRow();
        const attach: RowAction<CardRow> = {
            key: 'attach',
            label: 'ضم إلى مجموعة أو سلسلة',
            icon: '📦',
            ability: 'curate_metadata',
        };

        mock.page.props.auth.user.can = { curate_metadata: true };
        const allowed = mountCards([row], { rowActions: [attach] });
        const button = allowed.find('[data-action="attach"]');
        expect(button.exists()).toBe(true);
        await button.trigger('click');
        expect(allowed.emitted('row-action')).toEqual([[{ action: 'attach', row }]]);

        mock.page.props.auth.user.can = { curate_metadata: false };
        const denied = mountCards([row], { rowActions: [attach] });
        expect(denied.find('[data-action="attach"]').exists()).toBe(false);
    });
});
