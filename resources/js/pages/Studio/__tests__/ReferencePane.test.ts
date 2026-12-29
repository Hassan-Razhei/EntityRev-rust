// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vite-plus/test';

import type { ManuscriptVersionData } from '../../../composables/manuscriptStore';
import type { StudioEntity } from '../../../composables/studioContracts';
import ReferencePane from '../ReferencePane.vue';

const MANUSCRIPT_ENTITY: StudioEntity = {
    id: 'manuscript-1',
    entity_type: 'manuscript',
    title: 'المخطوطة',
    subtitle: null,
    original_title: null,
    copy_symbol: null,
    slug: 'manuscript-one',
    label: 'مخطوطة',
    is_media: false,
    duration_ms: null,
    stream_url: null,
    file_path: null,
};

const MANUSCRIPT: ManuscriptVersionData = {
    id: 'manuscript-1',
    title: 'المخطوطة',
    work_code: 'MS-1',
    children: [
        { id: 'page-1', slug: 'page-1', title: 'الصفحة الأولى', image_url: '/stream/image/page-1.jpg' },
        { id: 'page-2', slug: 'page-2', title: 'الصفحة الثانية', image_url: '/stream/image/page-2.jpg' },
    ],
};

const MANUSCRIPTER_STUB = {
    name: 'ManuscriptClient',
    props: ['manuscript', 'siblings', 'activeChildId'],
    emits: ['navigate'],
    template: '<div data-test="manuscripter" />',
};

describe('ReferencePane manuscript branch', () => {
    it('renders the Manuscripter for a manuscript and forwards its navigation', () => {
        const wrapper = mount(ReferencePane, {
            props: {
                entity: MANUSCRIPT_ENTITY,
                nodes: [],
                activeChildId: 'page-1',
                manuscript: MANUSCRIPT,
                siblings: [],
            },
            global: { stubs: { ManuscriptClient: MANUSCRIPTER_STUB } },
        });

        const client = wrapper.findComponent({ name: 'ManuscriptClient' });

        expect(client.exists()).toBe(true);
        expect(client.props('manuscript')).toEqual(MANUSCRIPT);
        expect(client.props('activeChildId')).toBe('page-1');
        expect(wrapper.text()).not.toContain('شجرة المحتوى');

        client.vm.$emit('navigate', 'page-2');

        expect(wrapper.emitted('navigate')).toEqual([['page-2']]);
    });

    it('keeps the node tree when the entity is not a manuscript', () => {
        const wrapper = mount(ReferencePane, {
            props: {
                entity: { ...MANUSCRIPT_ENTITY, entity_type: 'book', label: 'كتاب' },
                nodes: [],
                activeChildId: null,
                manuscript: MANUSCRIPT,
            },
            global: { stubs: { ManuscriptClient: MANUSCRIPTER_STUB } },
        });

        expect(wrapper.find('[data-test="manuscripter"]').exists()).toBe(false);
        expect(wrapper.text()).toContain('شجرة المحتوى');
    });
});
