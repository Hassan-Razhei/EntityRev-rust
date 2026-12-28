// @vitest-environment happy-dom
import { mount, type VueWrapper } from '@vue/test-utils';
import { defineComponent } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

const routerGet = vi.hoisted(() => vi.fn());

vi.mock('@inertiajs/vue3', () => ({
    Head: {
        name: 'Head',
        props: ['title'],
        template: '<div data-test="head">{{ title }}</div>',
    },
    router: {
        get: routerGet,
    },
}));

import type { ManuscriptVersionData } from '../../../composables/manuscriptStore';
import Viewer from '../Viewer.vue';

const MANUSCRIPT: ManuscriptVersionData = {
    id: 'manuscript-uuid-1',
    title: 'ديوان المخطوط',
    catalog_number: 'M-1',
    children: [
        { id: 'page-uuid-1', slug: 'page-1', title: 'Page 1', image_url: 'p1.jpg' },
        { id: 'page-uuid-2', slug: 'page-2', title: 'Page 2', image_url: 'p2.jpg' },
    ],
};

const SIBLINGS: ManuscriptVersionData[] = [
    {
        id: 'sibling-uuid-1',
        title: 'نسخة أخرى',
        catalog_number: 'M-2',
        children: [],
    },
];

const ManuscriptClientStub = defineComponent({
    name: 'ManuscriptClient',
    props: ['manuscript', 'siblings', 'activeChildId', 'backHref'],
    emits: ['navigate'],
    template:
        '<button type="button" data-test="navigate" @click="$emit(\'navigate\', \'page-uuid-2\')">navigate</button>',
});

const wrappers: VueWrapper[] = [];

const mountViewer = () => {
    const wrapper = mount(Viewer, {
        props: {
            manuscript: MANUSCRIPT,
            siblings: SIBLINGS,
            active_child_id: 'page-uuid-2',
        },
        global: {
            stubs: {
                ManuscriptClient: ManuscriptClientStub,
            },
        },
    });

    wrappers.push(wrapper);

    return wrapper;
};

describe('Viewer page', () => {
    beforeEach(() => {
        routerGet.mockReset();
        window.history.replaceState(null, '', '/manuscripts/manuscript-uuid-1/viewer');
    });

    afterEach(() => {
        while (wrappers.length > 0) {
            wrappers.pop()?.unmount();
        }
    });

    it('passes the manuscript, siblings and active child to ManuscriptClient', () => {
        const wrapper = mountViewer();
        const client = wrapper.findComponent(ManuscriptClientStub);

        expect(client.exists()).toBe(true);
        expect(client.props('manuscript')).toEqual(MANUSCRIPT);
        expect(client.props('siblings')).toEqual(SIBLINGS);
        expect(client.props('activeChildId')).toBe('page-uuid-2');
        expect(client.props('backHref')).toBe('/manuscripts/manuscript-uuid-1');
        expect(wrapper.find('[data-test="head"]').text()).toBe('ديوان المخطوط');
    });

    it('keeps the cockpit return target on the back link', () => {
        window.history.replaceState(
            null,
            '',
            '/manuscripts/manuscript-uuid-1/viewer?return_to=%2Fsuperadmin%2Fdashboard%23manuscripts',
        );
        const wrapper = mountViewer();

        expect(wrapper.findComponent(ManuscriptClientStub).props('backHref')).toBe(
            '/manuscripts/manuscript-uuid-1?return_to=%2Fsuperadmin%2Fdashboard%23manuscripts',
        );
    });

    it('navigates to the viewer page route when ManuscriptClient emits navigate', async () => {
        const wrapper = mountViewer();

        await wrapper.find('[data-test="navigate"]').trigger('click');

        expect(routerGet).toHaveBeenCalledTimes(1);
        expect(routerGet).toHaveBeenCalledWith(
            '/manuscripts/manuscript-uuid-1/viewer/page-uuid-2',
            {},
            { preserveState: true, preserveScroll: true },
        );
    });
});
