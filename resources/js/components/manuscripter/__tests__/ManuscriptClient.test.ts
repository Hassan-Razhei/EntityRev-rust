// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { beforeEach, describe, expect, it } from 'vite-plus/test';

import {
    useManuscriptStore,
    type ManuscriptStore,
    type ManuscriptVersionData,
} from '../../../composables/manuscriptStore';
import ManuscriptClient from '../ManuscriptClient.vue';

const makeManuscript = (id: string, catalogNumber: string, pageSlugs: string[]): ManuscriptVersionData => ({
    id,
    catalog_number: catalogNumber,
    code: catalogNumber,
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
