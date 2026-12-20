// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

const mocks = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('@inertiajs/vue3', () => ({
    Link: { name: 'Link', props: ['href'], template: '<a :href="href"><slot /></a>' },
    router: { get: mocks.get },
}));
import SearchIndex from '../Index.vue';

const AppLayoutStub = { name: 'AppLayout', props: ['title'], template: '<div><slot /></div>' };
const results = {
    books: [{ id: 'book-1', title: 'كتاب الشفاء' }], manuscripts: [], audios: [], videos: [],
    authors: [{ id: 'author-1', title: 'ابن سينا' }], series: [],
};
const wrappers: Array<{ unmount: () => void }> = [];
const mountPage = (term = 'الشفاء', searchResults = results) => {
    const wrapper = mount(SearchIndex, { props: { term, results: searchResults as never }, global: { stubs: { AppLayout: AppLayoutStub } } });
    wrappers.push(wrapper);
    return wrapper;
};
afterEach(() => { while (wrappers.length > 0) wrappers.pop()?.unmount(); mocks.get.mockReset(); document.body.innerHTML = ''; });

describe('Search/Index', () => {
    it('renders populated result groups with entity links and submits new queries', async () => {
        const wrapper = mountPage();
        expect(wrapper.text()).toContain('كتاب الشفاء');
        expect(wrapper.text()).toContain('ابن سينا');
        expect(wrapper.findAll('a').map((link) => link.attributes('href'))).toContain('/books/book-1');
        expect(wrapper.findAll('a').map((link) => link.attributes('href'))).toContain('/authors/author-1');

        await wrapper.find('input[type="search"]').setValue('ابن سينا');
        await wrapper.find('form').trigger('submit');
        expect(mocks.get).toHaveBeenCalledWith('/search', { q: 'ابن سينا' });
    });

    it('renders empty and initial prompts', () => {
        const empty = mountPage('مجهول', { books: [], manuscripts: [], audios: [], videos: [], authors: [], series: [] });
        expect(empty.text()).toContain('لا توجد نتائج مطابقة لبحثك.');
        const initial = mountPage('', { books: [], manuscripts: [], audios: [], videos: [], authors: [], series: [] });
        expect(initial.text()).toContain('اكتب كلمة البحث لعرض النتائج');
    });
});
