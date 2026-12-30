// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import {
    useManuscriptStore,
    type ManuscriptStore,
    type ManuscriptVersionData,
} from '../../../composables/manuscriptStore';
import ManuscriptClient from '../ManuscriptClient.vue';

const makeManuscript = (id: string, catalogNumber: string, pageSlugs: string[]): ManuscriptVersionData => ({
    id,
    catalog_number: catalogNumber,
    work_code: catalogNumber,
    children: pageSlugs.map((slug, index) => ({
        id: `${id}-page-${index + 1}`,
        slug,
        image_url: `${slug}.jpg`,
    })),
});

const ENTITY_A = makeManuscript('manuscript-a', 'A-1', ['a-page-1', 'a-page-2', 'a-page-3']);
const SIBLING_A = makeManuscript('sibling-a', 'A-2', ['sibling-page-1', 'sibling-page-2']);
const ENTITY_B = makeManuscript('manuscript-b', 'B-1', ['b-page-1', 'b-page-2']);

const COMPONENT_STUBS = {
    ManuscriptHeader: true,
    ManuscriptFooter: true,
    DefaultView: true,
    GridView: true,
    SingleView: true,
    CompareView: true,
};

interface ClientProps {
    manuscript: ManuscriptVersionData;
    siblings: ManuscriptVersionData[];
    activeChildId: string | null;
}

const mountClient = (props: Partial<ClientProps> = {}) =>
    mount(ManuscriptClient, {
        props: {
            manuscript: ENTITY_A,
            siblings: [SIBLING_A],
            activeChildId: null,
            ...props,
        },
        global: {
            stubs: COMPONENT_STUBS,
        },
    });

describe('ManuscriptClient entity switching', () => {
    let store: ManuscriptStore;

    beforeEach(() => {
        store = useManuscriptStore();
        store.reset();
        store.windowWidth = 1024;
    });

    it('resets per-entity state when the manuscript id changes', async () => {
        const wrapper = mountClient();

        expect(store.manuscript).toEqual(ENTITY_A);

        store.setCompareMode(true);
        store.viewMode = 'grid';
        store.shotNumber = 3;
        store.versionShots = { [ENTITY_A.id]: 2 };

        await wrapper.setProps({ manuscript: ENTITY_B, siblings: [] });
        await nextTick();

        expect(store.manuscript).toEqual(ENTITY_B);
        expect(store.siblings).toEqual([]);
        expect(store.shotNumber).toBe(1);
        expect(store.versionShots).toEqual({});
        expect(store.viewMode).toBe('list');
        expect(store.isCompareMode).toBe(false);
        expect(store.selectedVersionIds).toEqual([ENTITY_B.id]);
        expect(store.activeSlug).toBeNull();

        wrapper.unmount();
    });

    it('keeps the state when the manuscript prop changes but the id is unchanged', async () => {
        const wrapper = mountClient();

        store.shotNumber = 2;

        await wrapper.setProps({
            manuscript: { ...ENTITY_A, catalog_number: 'A-1-updated' },
        });
        await nextTick();

        expect(store.shotNumber).toBe(2);
        expect(store.manuscript?.catalog_number).toBe('A-1');

        wrapper.unmount();
    });

    it('opens on the page named by activeChildId', () => {
        const wrapper = mountClient({ activeChildId: ENTITY_A.children?.[1]?.id ?? null });

        expect(store.shotNumber).toBe(2);
        expect(store.activeSlug).toBe(ENTITY_A.children?.[1]?.slug);

        wrapper.unmount();
    });
});

describe('ManuscriptClient route navigation', () => {
    let store: ManuscriptStore;

    beforeEach(() => {
        store = useManuscriptStore();
        store.reset();
        store.windowWidth = 1024;
    });

    it('navigates to the main manuscript page when the main version is selected', async () => {
        const wrapper = mountClient();
        await nextTick();

        store.setShot(2);
        await nextTick();

        expect(wrapper.emitted('navigate')).toEqual([[ENTITY_A.children?.[1]?.id]]);

        wrapper.unmount();
    });

    it('keeps sibling page changes local instead of navigating the route', async () => {
        const siblingLong = makeManuscript('sibling-long', 'A-9', ['s1', 's2', 's3', 's4']);
        const wrapper = mountClient({ siblings: [siblingLong] });
        await nextTick();

        store.toggleVersionSelection(siblingLong.id);
        store.setShot(3);
        await nextTick();

        expect(store.displayedVersions[0]?.id).toBe(siblingLong.id);
        expect(store.shotNumber).toBe(3);
        expect(wrapper.emitted('navigate')).toBeUndefined();

        wrapper.unmount();
    });

    it('updates only the main copy shot from activeChildId in compare mode', async () => {
        const wrapper = mountClient({ activeChildId: ENTITY_A.children?.[0]?.id ?? null });
        await nextTick();

        store.setCompareMode(true);
        store.setVersionShot(SIBLING_A.id, 2);

        expect(store.shotNumber).toBe(1);

        await wrapper.setProps({ activeChildId: ENTITY_A.children?.[1]?.id ?? null });
        await nextTick();

        expect(store.getVersionShot(ENTITY_A.id)).toBe(2);
        expect(store.getVersionShot(SIBLING_A.id)).toBe(2);
        expect(store.shotNumber).toBe(1);
        expect(wrapper.emitted('navigate')).toBeUndefined();

        wrapper.unmount();
    });

    it('does not navigate when compare mode excludes the main manuscript', async () => {
        const siblingA = makeManuscript('sibling-a', 'A-2', ['s1', 's2']);
        const siblingB = makeManuscript('sibling-b', 'A-3', ['t1', 't2']);
        const wrapper = mountClient({ siblings: [siblingA, siblingB] });
        await nextTick();

        store.setCompareMode(true);
        store.toggleVersionSelection(siblingB.id);
        store.toggleVersionSelection(ENTITY_A.id);
        store.setShot(2);
        await nextTick();

        expect(store.selectedVersionIds).toEqual([siblingA.id, siblingB.id]);
        expect(wrapper.emitted('navigate')).toBeUndefined();

        wrapper.unmount();
    });
});

describe('ManuscriptClient window width tracking', () => {
    let store: ManuscriptStore;
    const wrappers: Array<ReturnType<typeof mountClient>> = [];

    beforeEach(() => {
        store = useManuscriptStore();
        store.reset();
        store.windowWidth = 1024;
        window.innerWidth = 1024;
    });

    afterEach(() => {
        while (wrappers.length > 0) {
            wrappers.pop()?.unmount();
        }

        window.innerWidth = 1024;
        vi.restoreAllMocks();
    });

    const mountTrackedClient = () => {
        const wrapper = mountClient();

        wrappers.push(wrapper);

        return wrapper;
    };

    it('sets windowWidth from window.innerWidth on mount', () => {
        window.innerWidth = 1280;

        mountTrackedClient();

        expect(store.windowWidth).toBe(1280);
    });

    it('updates windowWidth when the window resizes', () => {
        window.innerWidth = 1280;
        mountTrackedClient();

        expect(store.windowWidth).toBe(1280);

        window.innerWidth = 900;
        window.dispatchEvent(new Event('resize'));

        expect(store.windowWidth).toBe(900);
    });

    it('removes the resize listener on unmount', () => {
        const addListener = vi.spyOn(window, 'addEventListener');
        const removeListener = vi.spyOn(window, 'removeEventListener');

        window.innerWidth = 1280;
        const wrapper = mountTrackedClient();
        const resizeListener = addListener.mock.calls.find(([event]) => event === 'resize')?.[1];

        expect(resizeListener).toEqual(expect.any(Function));
        expect(store.windowWidth).toBe(1280);

        const index = wrappers.indexOf(wrapper);

        if (index >= 0) {
            wrappers.splice(index, 1);
        }

        wrapper.unmount();

        expect(removeListener).toHaveBeenCalledWith('resize', resizeListener);

        window.innerWidth = 700;
        window.dispatchEvent(new Event('resize'));

        expect(store.windowWidth).toBe(1280);
    });
});
