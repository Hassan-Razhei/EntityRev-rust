// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import { useStudioLock } from '../../../composables/studioLock';
import type { VersionSummary } from '../../../composables/studioContracts';
import VersionHistoryPanel from '../VersionHistoryPanel.vue';

const NODE_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_NODE_ID = '22222222-2222-4222-8222-222222222222';
const LOCK_TOKEN = '64-character-lock-token';

const VERSIONS: VersionSummary[] = [
    {
        version_number: 2,
        created_at: '2026-12-07T12:00:00+00:00',
        change_summary: 'تصحيح سقط',
        title: 'فصل سجل النسخ',
        word_count: 12,
        char_count: 48,
        content_hash: 'hash-2',
    },
    {
        version_number: 1,
        created_at: '2026-12-06T10:00:00+00:00',
        change_summary: null,
        title: 'فصل سجل النسخ',
        word_count: 10,
        char_count: 40,
        content_hash: 'hash-1',
    },
];

const PREVIEW_PAYLOAD = {
    version_number: 2,
    created_at: '2026-12-07T12:00:00+00:00',
    change_summary: 'تصحيح سقط',
    title: 'فصل سجل النسخ',
    content_html: '<p>نص آمن</p>',
    content_json: { type: 'doc', content: [] },
    plain_text: '<p>نص آمن</p>',
    word_count: 12,
    char_count: 48,
    content_hash: 'hash-2',
};

const RESTORE_PAYLOAD = {
    message: 'تم استرجاع النسخة بنجاح',
    restored_content: '<p>نص آمن</p>',
    version_number: 2,
};

const jsonResponse = (payload: unknown, ok = true, status = 200) =>
    ({
        ok,
        status,
        json: async () => payload,
    }) as unknown as Response;

let fetchMock: ReturnType<typeof vi.fn>;
let wrapper: ReturnType<typeof mountPanel> | null = null;

const mountPanel = (props: Record<string, unknown> = {}) =>
    mount(VersionHistoryPanel, {
        props: {
            versions: VERSIONS,
            count: 12,
            type: 'manuscript',
            slug: 'book-one',
            nodeId: NODE_ID,
            disabled: false,
            ...props,
        },
    });

const openPreview = async () => {
    await wrapper!.find('[data-version-number="2"]').trigger('click');
    await flushPromises();
};

beforeEach(() => {
    const lock = useStudioLock();
    lock.reset();

    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
    useStudioLock().reset();
    vi.unstubAllGlobals();
    wrapper?.unmount();
    wrapper = null;
});

describe('VersionHistoryPanel', () => {
    it('renders the version list and the total count', () => {
        wrapper = mountPanel();

        expect(wrapper.text()).toContain('سجل النسخ');
        expect(wrapper.text()).toContain('12 نسخة');
        expect(wrapper.findAll('[data-version-number]')).toHaveLength(2);
        expect(wrapper.text()).toContain('النسخة #2');
        expect(wrapper.text()).toContain('تصحيح سقط');
        expect(wrapper.text()).toContain('12 كلمة');
        expect(wrapper.text()).toContain('بلا وصف تغيير');
    });

    it('renders the selected version plain text safely in a preview', async () => {
        fetchMock.mockResolvedValueOnce(jsonResponse(PREVIEW_PAYLOAD));
        wrapper = mountPanel();

        await openPreview();

        expect(fetchMock).toHaveBeenCalledWith(
            `/studio/manuscript/book-one/${NODE_ID}/versions/2`,
            expect.objectContaining({ method: 'GET' }),
        );

        const preview = wrapper.find('pre');

        expect(preview.exists()).toBe(true);
        expect(preview.text()).toBe('<p>نص آمن</p>');
        expect(wrapper.text()).toContain('النسخة #2 — 12 كلمة');
    });

    it('disables the restore button when no lock matches the node', async () => {
        const lock = useStudioLock();
        lock.status.value = 'locked';
        lock.nodeId.value = OTHER_NODE_ID;
        lock.lockToken.value = LOCK_TOKEN;

        fetchMock.mockResolvedValueOnce(jsonResponse(PREVIEW_PAYLOAD));
        wrapper = mountPanel();

        await openPreview();

        const restoreButton = wrapper.find('button[aria-label^="استرجاع النسخة"]');

        expect(restoreButton.exists()).toBe(true);
        expect(restoreButton.attributes('disabled')).toBeDefined();
        expect(wrapper.text()).toContain('احجز القفل أولاً لتمكين الاسترجاع.');
    });

    it('emits restored after a successful restore', async () => {
        const lock = useStudioLock();
        lock.status.value = 'locked';
        lock.nodeId.value = NODE_ID;
        lock.lockToken.value = LOCK_TOKEN;

        fetchMock
            .mockResolvedValueOnce(jsonResponse(PREVIEW_PAYLOAD))
            .mockResolvedValueOnce(jsonResponse(RESTORE_PAYLOAD));
        wrapper = mountPanel();

        await openPreview();

        const restoreButton = wrapper.find('button[aria-label^="استرجاع النسخة"]');

        expect(restoreButton.attributes('disabled')).toBeUndefined();

        await restoreButton.trigger('click');
        await flushPromises();

        expect(fetchMock).toHaveBeenLastCalledWith(
            `/studio/manuscript/book-one/${NODE_ID}/versions/2/restore`,
            expect.objectContaining({
                method: 'POST',
                body: JSON.stringify({ lock_token: LOCK_TOKEN }),
            }),
        );
        expect(wrapper.emitted('restored')).toEqual([[{ versionNumber: 2 }]]);
        expect(wrapper.emitted('close')).toHaveLength(1);
    });

    it('renders a summaries load error', () => {
        wrapper = mountPanel({ loadError: 'تعذر تحميل السجل' });

        expect(wrapper.text()).toContain('تعذر تحميل السجل');
    });
});
