// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vite-plus/test';

import StatsView from '../StatsView.vue';

const wrappers: Array<{ unmount: () => void }> = [];

const statusMeta = {
    draft: { label: 'مسودة', color: '#f59e0b', group: 'books', weight: 1 },
    published: { label: 'منشور', color: '#10b981', group: 'books', weight: 2 },
};
const stats = {
    books: 10,
    manuscripts: 5,
    audios: 3,
    videos: 2,
    books_draft: 4,
    books_published: 6,
    manuscripts_published: 5,
    funnel_drafts: 4,
    funnel_reviewed: 3,
    funnel_scholarly: 2,
    funnel_published: 6,
    studio_books: 1,
    studio_manuscripts: 2,
    studio_audios: 0,
    studio_videos: 0,
    authors: 8,
    categories: 4,
};

const mountView = () => {
    const wrapper = mount(StatsView, {
        props: { stats, statusMeta },
    });
    wrappers.push(wrapper);

    return wrapper;
};

afterEach(() => {
    while (wrappers.length > 0) wrappers.pop()?.unmount();
    document.body.innerHTML = '';
});

describe('AdminDashboard StatsView', () => {
    it('renders KPI totals, status slices and funnel panels', () => {
        const wrapper = mountView();

        expect(wrapper.text()).toContain('20');
        expect(wrapper.text()).toContain('مسودة');
        expect(wrapper.text()).toContain('منشور');
        expect(wrapper.text()).toContain('أصل مؤرشف');
        expect(wrapper.text()).toContain('المؤلفون');
        expect(wrapper.text()).toContain('مسار النشر والتحقيق');
        expect(wrapper.find('ol').text()).toContain('منشور للعامة');
    });

    it('emits navigation for asset cards, studio cards and entity KPIs', async () => {
        const wrapper = mountView();

        const assetButton = wrapper.findAll('button').find((button) => button.text().includes('BOOKS'))!;
        await assetButton.trigger('click');
        expect(wrapper.emitted('navigate')?.at(-1)).toEqual(['books']);

        const studioButton = wrapper.findAll('button').find((button) => button.text().includes('صوتيات قيد العمل'))!;
        await studioButton.trigger('click');
        expect(wrapper.emitted('navigate')?.at(-1)).toEqual(['studio-audios']);

        const entityButton = wrapper.findAll('button').find((button) => button.text().includes('المؤلفون'))!;
        await entityButton.trigger('click');
        expect(wrapper.emitted('navigate')?.at(-1)).toEqual(['authors']);
    });
});
