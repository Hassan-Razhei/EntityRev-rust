// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

const mocks = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('@inertiajs/vue3', () => ({
    Link: { name: 'Link', props: ['href'], template: '<a :href="href"><slot /></a>' },
    router: { get: mocks.get },
}));
import SearchIndex from '../Index.vue';

const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };
const emptyResults = {
    books: [],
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
};
const results = {
    ...emptyResults,
    books: [{ id: 'book-1', title: 'كتاب الشفاء' }],
    authors: [{ id: 'author-1', title: 'ابن سينا' }],
};
const emptyTotals = {
    books: 0,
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
};
const totals = { ...emptyTotals, books: 1, authors: 1 };
const wrappers: Array<{ unmount: () => void }> = [];
const mountPage = (
    term = 'الشفاء',
    searchResults: typeof results = results,
    searchTotals: typeof totals = totals,
    validationError: string | null = null,
) => {
    const wrapper = mount(SearchIndex, {
        props: {
            term,
            results: searchResults,
            totals: searchTotals,
            validation_error: validationError,
        },
        global: { stubs: { AppLayout: AppLayoutStub } },
    });
    wrappers.push(wrapper);
    return wrapper;
};
afterEach(() => {
    while (wrappers.length > 0) wrappers.pop()?.unmount();
    mocks.get.mockReset();
    document.body.innerHTML = '';
});

describe('Search/Index', () => {
    it('renders an accessible search form and populated result groups with entity links', async () => {
        const wrapper = mountPage();
        const form = wrapper.find('form[role="search"]');
        const input = wrapper.find('input[type="search"]');
        const label = wrapper.find('label[for="search-query"]');

        expect(form.attributes('aria-label')).toBe('البحث في المكتبة');
        expect(label.text()).toBe('البحث في المكتبة');
        expect(input.attributes('id')).toBe('search-query');
        expect(input.attributes('name')).toBe('q');
        expect(input.attributes('maxlength')).toBe('100');
        expect(wrapper.text()).toContain('كتاب الشفاء');
        expect(wrapper.text()).toContain('ابن سينا');
        expect(wrapper.findAll('a').map((link) => link.attributes('href'))).toContain('/books/book-1');
        expect(wrapper.findAll('a').map((link) => link.attributes('href'))).toContain('/authors/author-1');

        await input.setValue('  ابن سينا  ');
        await form.trigger('submit');
        expect(mocks.get).toHaveBeenCalledWith(
            '/search',
            { q: 'ابن سينا' },
            expect.objectContaining({ preserveState: true }),
        );
    });

    it('shows the full match total and links to the full resource list when results are truncated', () => {
        const fiveBooks = Array.from({ length: 5 }, (_, index) => ({
            id: `book-${index + 1}`,
            title: `كتاب ${index + 1}`,
        }));
        const wrapper = mountPage('الشفاء', { ...emptyResults, books: fiveBooks }, { ...emptyTotals, books: 8 });

        const section = wrapper.find('[data-test="search-group-books"]');
        expect(section.find('h2').text()).toBe('الكتب');
        expect(section.find('[data-test="group-count"]').text()).toBe('8');
        const link = wrapper.find(`a[href="/books?q=${encodeURIComponent('الشفاء')}"]`);
        expect(link.exists()).toBe(true);
        expect(link.text()).toContain('عرض كل النتائج (8)');
        expect(wrapper.findAll('section')).toHaveLength(1);
    });

    it('disables the submit button while searching and ignores duplicate submits', async () => {
        const wrapper = mountPage('', emptyResults, emptyTotals);
        const form = wrapper.find('form');
        const input = wrapper.find('input[type="search"]');
        const button = wrapper.find('button[type="submit"]');

        await input.setValue('كتاب');
        await form.trigger('submit');
        await nextTick();

        expect(button.attributes('disabled')).toBeDefined();
        expect(button.attributes('aria-busy')).toBe('true');
        expect(button.text()).toContain('جارٍ البحث');
        expect(form.attributes('aria-busy')).toBe('true');
        expect(mocks.get).toHaveBeenCalledTimes(1);

        await form.trigger('submit');
        expect(mocks.get).toHaveBeenCalledTimes(1);

        mocks.get.mock.calls[0][2].onFinish();
        await nextTick();

        expect(button.attributes('disabled')).toBeUndefined();
        expect(button.attributes('aria-busy')).toBeUndefined();
        expect(button.text()).toBe('بحث');
    });

    it('shows a retryable alert when the search request fails on the network', async () => {
        const wrapper = mountPage('', emptyResults, emptyTotals);
        const form = wrapper.find('form');
        await wrapper.find('input[type="search"]').setValue('كتاب');
        await form.trigger('submit');
        const options = mocks.get.mock.calls[0][2];

        const consumed = options.onNetworkError(new Error('offline'));
        options.onFinish();
        await nextTick();

        expect(consumed).toBe(false);
        const alert = wrapper.find('[role="alert"]');
        expect(alert.exists()).toBe(true);
        expect(alert.text()).toContain('تعذر الاتصال بالخادم');
        expect(wrapper.find('button[type="submit"]').attributes('disabled')).toBeUndefined();

        await wrapper.find('[data-test="search-retry"]').trigger('click');
        expect(mocks.get).toHaveBeenCalledTimes(2);
    });

    it('rejects terms longer than 100 characters before sending a request', async () => {
        const wrapper = mountPage('', emptyResults, emptyTotals);
        const input = wrapper.find('input[type="search"]');

        await input.setValue('a'.repeat(101));
        await wrapper.find('form').trigger('submit');
        await nextTick();

        expect(mocks.get).not.toHaveBeenCalled();
        expect(wrapper.find('[role="alert"]').text()).toContain('100');
        expect(input.attributes('aria-invalid')).toBe('true');
        expect(wrapper.find('[data-test="search-status"]').text()).toBe('');
    });

    it('renders a server validation error without showing misleading empty states', () => {
        const wrapper = mountPage(
            'a'.repeat(101),
            emptyResults,
            emptyTotals,
            'كلمة البحث طويلة جدًا. الحد الأقصى 100 حرف.',
        );

        expect(wrapper.find('[role="alert"]').text()).toContain('100');
        expect((wrapper.find('input[type="search"]').element as HTMLInputElement).value).toBe('a'.repeat(101));
        expect(wrapper.text()).not.toContain('لا توجد نتائج');
        expect(wrapper.text()).not.toContain('نتائج البحث عن');
        expect(wrapper.text()).not.toContain('اكتب كلمة البحث لعرض النتائج');
    });

    it('renders empty, initial, and live-announced result states', async () => {
        const empty = mountPage('مجهول', emptyResults, emptyTotals);
        expect(empty.text()).toContain('لا توجد نتائج مطابقة لبحثك.');
        expect(empty.find('[data-test="search-status"]').text()).toContain('لا توجد نتائج');

        const initial = mountPage('', emptyResults, emptyTotals);
        expect(initial.text()).toContain('اكتب كلمة البحث لعرض النتائج');
        expect(initial.find('[data-test="search-status"]').text()).toBe('');

        const populated = mountPage();
        const status = populated.find('[data-test="search-status"]');
        expect(status.attributes('role')).toBe('status');
        expect(status.attributes('aria-live')).toBe('polite');
        expect(status.text()).toContain('2');

        await populated.setProps({ term: 'مجهول', results: emptyResults, totals: emptyTotals });
        expect(status.text()).toContain('لا توجد نتائج');
    });

    it('renders every additional search group with its entity links and full-list link', () => {
        const groups = {
            publishers: ['/publishers', 'دور النشر'],
            bookers: ['/bookers', 'المساهمون'],
            categories: ['/categories', 'التصنيفات'],
            topics: ['/topics', 'الموضوعات'],
            collections: ['/collections', 'المجموعات'],
            tags: ['/tags', 'الوسوم'],
            languages: ['/languages', 'اللغات'],
            shelves: ['/shelves', 'الرفوف'],
            comments: ['/comments', 'التعليقات'],
            notes: ['/notes', 'الملاحظات'],
            activities: ['/activities', 'النشاطات'],
            deletions: ['/deletions', 'المحذوفات'],
        } as const;
        const searchResults = { ...emptyResults };
        const searchTotals = { ...emptyTotals };

        for (const [key, [href]] of Object.entries(groups)) {
            (searchResults as Record<string, Array<{ id: string; title: string }>>)[key] = [
                { id: `${key}-1`, title: `عنصر ${key}` },
            ];
            (searchTotals as Record<string, number>)[key] = key === 'activities' ? 3 : 1;
        }

        const wrapper = mountPage('الشفاء', searchResults, searchTotals);

        for (const [key, [href, label]] of Object.entries(groups)) {
            const section = wrapper.find(`[data-test="search-group-${key}"]`);
            expect(section.find('h2').text()).toBe(label);
            expect(section.find('[data-test="group-count"]').text()).toBe(key === 'activities' ? '3' : '1');
            expect(section.find(`a[href="${href}/${key}-1"]`).exists()).toBe(true);
        }
        expect(wrapper.find(`a[href="/activities?search=${encodeURIComponent('الشفاء')}"]`).text()).toContain(
            'عرض كل النتائج (3)',
        );
        expect(wrapper.findAll('section')).toHaveLength(Object.keys(groups).length);
    });
});
