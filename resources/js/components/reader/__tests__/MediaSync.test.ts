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

import type { ReaderHierarchyNode } from '../../../composables/readerStore';
import { useReaderStore } from '../../../composables/readerStore';
import MediaSync from '../MediaSync.vue';

const node = (
    id: string,
    slug: string,
    title: string,
    start_ms: number | null,
    end_ms: number | null,
): ReaderHierarchyNode => ({
    id,
    parent_id: null,
    title,
    slug,
    node_type: 'segment',
    order: 1,
    depth: 0,
    is_leaf: true,
    start_ms,
    end_ms,
});

const defaultHierarchy = (): ReaderHierarchyNode[] => [
    node('node-a', 'a', 'First Segment', 0, 10_000),
    node('node-b', 'b', 'Second Segment', 10_000, 20_000),
    node('node-c', 'c', 'Third Segment', 20_000, null),
];

const store = () => useReaderStore();
const wrappers: VueWrapper[] = [];
let scrollIntoView: ReturnType<typeof vi.spyOn>;

const mountSync = (
    props: { currentTime?: number; hierarchy?: ReaderHierarchyNode[]; activeSlug?: string | null } = {},
) => {
    const wrapper = mount(MediaSync, {
        props: {
            currentTime: 5,
            hierarchy: defaultHierarchy(),
            activeSlug: 'a',
            ...props,
        },
    });
    wrappers.push(wrapper);

    return wrapper;
};

beforeEach(() => {
    const reader = store();

    reader.theme = 'light';
    reader.hierarchy = defaultHierarchy();
    reader.entity = {
        id: 'audio-1',
        title: 'Audio',
        subtitle: null,
        copy_symbol: null,
        slug: 'audio',
        entity_type: 'audio',
        label: 'صوتي',
        is_media: true,
        is_restricted: false,
        stream_url: null,
        file_path: null,
        duration_ms: null,
    };
    reader.type = 'audio';
    scrollIntoView = vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(() => {});
});

afterEach(() => {
    while (wrappers.length > 0) {
        wrappers.pop()?.unmount();
    }
    vi.restoreAllMocks();
    document.body.innerHTML = '';
});

describe('Reader MediaSync', () => {
    it('renders segments with resolved bounds and highlights the active time range', () => {
        const wrapper = mountSync({ currentTime: 5 });

        expect(wrapper.text()).toContain('First Segment');
        expect(wrapper.text()).toContain('Second Segment');
        expect(wrapper.text()).toContain('Third Segment');
        expect(wrapper.text()).toContain('00:00 - 00:10');
        expect(wrapper.text()).toContain('00:10 - 00:20');
        expect(wrapper.text()).toContain('00:20 - —');
        expect(wrapper.find('[style*="width: 50%"]').exists()).toBe(true);

        const segments = wrapper.findAll('[class*="cursor-pointer"]');

        expect(segments[0]?.classes()).toContain('bg-blue-500/10');
        expect(segments[1]?.classes()).not.toContain('bg-blue-500/10');
    });

    it('advances the active segment and progress with playback time', async () => {
        const wrapper = mountSync({ currentTime: 5 });

        await wrapper.setProps({ currentTime: 15 });

        const segments = wrapper.findAll('[class*="cursor-pointer"]');

        expect(segments[0]?.classes()).not.toContain('bg-blue-500/10');
        expect(segments[1]?.classes()).toContain('bg-blue-500/10');
        expect(wrapper.find('[style*="width: 50%"]').exists()).toBe(true);

        await wrapper.setProps({ currentTime: 25 });

        expect(wrapper.findAll('[class*="cursor-pointer"]')[2]?.classes()).toContain('bg-blue-500/10');
        expect(wrapper.find('[style*="width"]').exists()).toBe(false);
    });

    it('falls back to the next segment start when displaying bounds', () => {
        const wrapper = mountSync({
            hierarchy: [node('node-a', 'a', 'Open First', 0, null), node('node-b', 'b', 'Last Open', 10_000, null)],
            activeSlug: 'a',
            currentTime: 2,
        });

        expect(wrapper.text()).toContain('00:00 - 00:10');
        expect(wrapper.text()).toContain('00:10 - —');
    });

    it('navigates and seeks when a non-active segment is clicked', async () => {
        const navigate = vi.spyOn(store(), 'navigate').mockImplementation(() => {});
        const wrapper = mountSync({ activeSlug: 'a' });
        const segments = wrapper.findAll('[class*="cursor-pointer"]');

        await segments[1]?.trigger('click');

        expect(navigate).toHaveBeenCalledWith('b');
        expect(wrapper.emitted('seek')?.[0]).toEqual([10]);

        navigate.mockClear();
        await segments[0]?.trigger('click');

        expect(navigate).not.toHaveBeenCalled();
        expect(wrapper.emitted('seek')?.[1]).toEqual([0]);
    });

    it('scrolls the active slug segment into view without navigating', async () => {
        const navigate = vi.spyOn(store(), 'navigate').mockImplementation(() => {});
        const wrapper = mountSync({ activeSlug: 'a' });

        scrollIntoView.mockClear();
        await wrapper.setProps({ activeSlug: 'b' });
        await nextTick();

        expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'center' });
        expect(navigate).not.toHaveBeenCalled();
    });

    it('scrolls the segment containing the current time into view', async () => {
        const wrapper = mountSync({ currentTime: 5 });

        scrollIntoView.mockClear();
        await wrapper.setProps({ currentTime: 15 });
        await nextTick();

        expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'center' });
    });

    it('forwards scroll events from the media sync viewport', async () => {
        const wrapper = mountSync();

        await wrapper.find('#media-sync-viewport').trigger('scroll');

        expect(wrapper.emitted('scroll')).toHaveLength(1);
    });

    it('shows the empty state when there are no segments', () => {
        const wrapper = mountSync({ hierarchy: [], activeSlug: null, currentTime: 0 });

        expect(wrapper.text()).toContain('لا توجد مقاطع بعد');
        expect(wrapper.findAll('[class*="cursor-pointer"]')).toHaveLength(0);
    });
});
