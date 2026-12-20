// @vitest-environment happy-dom
import { mount, type VueWrapper } from '@vue/test-utils';
import { nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

vi.mock('@inertiajs/vue3', () => ({
    router: {
        visit: vi.fn(),
        reload: vi.fn(),
    },
}));

import { useReaderStore, type ReaderHierarchyNode } from '../../../composables/readerStore';
import TableOfContents from '../TableOfContents.vue';

const node = (id: string, title: string, parent_id: string | null, order: number): ReaderHierarchyNode => ({
    id,
    parent_id,
    title,
    slug: id,
    node_type: parent_id ? 'section' : 'chapter',
    order,
    depth: parent_id ? 1 : 0,
    is_leaf: id !== 'root-1',
    start_ms: null,
    end_ms: null,
});

const defaultHierarchy = (): ReaderHierarchyNode[] => [
    node('root-1', 'مقدمة', null, 1),
    node('child-1', 'باب', 'root-1', 2),
    node('root-2', 'خاتمة', null, 3),
];

const store = () => useReaderStore();
const wrappers: VueWrapper[] = [];
let scrollIntoView: ReturnType<typeof vi.spyOn>;

const mountToc = () => {
    const wrapper = mount(TableOfContents, { attachTo: document.body });
    wrappers.push(wrapper);

    return wrapper;
};

beforeEach(() => {
    vi.useFakeTimers();
    const reader = store();

    reader.hierarchy = defaultHierarchy();
    reader.activeChildId = null;
    reader.theme = 'light';
    reader.navigate = vi.fn();
    scrollIntoView = vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(() => {});
    document.documentElement.className = '';
});

afterEach(() => {
    while (wrappers.length > 0) {
        wrappers.pop()?.unmount();
    }
    vi.useRealTimers();
    vi.restoreAllMocks();
    document.documentElement.className = '';
    document.body.innerHTML = '';
});

describe('Reader TableOfContents', () => {
    it('renders the hierarchy without mutating store nodes and hides collapsed children', () => {
        const snapshot = JSON.stringify(store().hierarchy);
        const wrapper = mountToc();

        expect(wrapper.text()).toContain('مقدمة');
        expect(wrapper.text()).toContain('خاتمة');
        expect(wrapper.text()).not.toContain('باب');
        expect(wrapper.text()).toContain('إجمالي الأقسام: 3');
        expect(wrapper.find('#toc-node-root-1 button').attributes('aria-expanded')).toBe('false');

        const [root, child] = store().hierarchy;

        expect(Object.prototype.hasOwnProperty.call(root, 'children')).toBe(false);
        expect(Object.prototype.hasOwnProperty.call(child, 'children')).toBe(false);
        expect(JSON.stringify(store().hierarchy)).toBe(snapshot);
    });

    it('expands and collapses individual nodes and the whole tree', async () => {
        const snapshot = JSON.stringify(store().hierarchy);
        const wrapper = mountToc();
        const expandButton = wrapper.find('#toc-node-root-1 button');

        await expandButton.trigger('click');
        await nextTick();

        expect(expandButton.attributes('aria-expanded')).toBe('true');
        expect(wrapper.text()).toContain('باب');
        expect(wrapper.find('#toc-node-child-1').attributes('style')).toContain('margin-right: 1.2rem');

        await expandButton.trigger('click');
        await nextTick();

        expect(wrapper.text()).not.toContain('باب');

        await wrapper.find('[aria-label="توسيع الكل"]').trigger('click');
        await nextTick();
        expect(wrapper.text()).toContain('باب');
        expect(expandButton.attributes('aria-expanded')).toBe('true');

        await wrapper.find('[aria-label="طي الكل"]').trigger('click');
        await nextTick();
        expect(wrapper.text()).not.toContain('باب');
        expect(expandButton.attributes('aria-expanded')).toBe('false');
        expect(JSON.stringify(store().hierarchy)).toBe(snapshot);
    });

    it('keeps matched nodes and their ancestors visible while searching', async () => {
        const wrapper = mountToc();
        const input = wrapper.find('input');

        await input.setValue('ب');
        await nextTick();

        expect(wrapper.text()).toContain('باب');
        expect(wrapper.text()).toContain('مقدمة');
        expect(wrapper.text()).not.toContain('خاتمة');

        await input.setValue('غير موجود');
        await nextTick();

        expect(wrapper.text()).toContain('لا يوجد نتائج للبحث');

        await input.setValue('');
        await nextTick();
        expect(wrapper.text()).not.toContain('باب');
        expect(wrapper.text()).toContain('خاتمة');
    });

    it('highlights and auto-expands the path to the active node and scrolls it into view', async () => {
        store().activeChildId = 'child-1';
        const wrapper = mountToc();

        vi.advanceTimersByTime(100);
        await nextTick();

        const activeNode = wrapper.find('#toc-node-child-1');

        expect(activeNode.exists()).toBe(true);
        expect(activeNode.classes()).toContain('bg-blue-500');
        expect(wrapper.find('#toc-node-root-1 button').attributes('aria-expanded')).toBe('true');
        expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'center' });

        scrollIntoView.mockClear();
        store().activeChildId = 'root-2';
        await nextTick();
        vi.advanceTimersByTime(100);

        expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'center' });
        expect(wrapper.find('#toc-node-root-2').classes()).toContain('bg-blue-500');
    });

    it('navigates to clicked nodes and ignores clicks on the expand control', async () => {
        const navigate = vi.spyOn(store(), 'navigate').mockImplementation(() => {});
        const wrapper = mountToc();

        await wrapper.find('#toc-node-root-2').trigger('click');
        expect(navigate).toHaveBeenCalledWith('root-2');

        navigate.mockClear();
        await wrapper.find('#toc-node-root-1 button').trigger('click');
        expect(navigate).not.toHaveBeenCalled();

        await wrapper.find('#toc-node-root-1').trigger('click');
        expect(navigate).toHaveBeenCalledWith('root-1');
    });

    it('emits close from the close button', async () => {
        const wrapper = mountToc();

        await wrapper.find('[aria-label="إغلاق الفهرس"]').trigger('click');

        expect(wrapper.emitted('close')).toHaveLength(1);
    });
});
