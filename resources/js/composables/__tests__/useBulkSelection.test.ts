import { nextTick, ref } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';

const mocks = vi.hoisted(() => ({
    post: vi.fn(),
    confirmAction: vi.fn(),
    page: {
        props: {
            auth: {
                user: {
                    can: {
                        soft_delete: true,
                    },
                },
            },
        } as Record<string, unknown>,
    },
}));

vi.mock('@inertiajs/vue3', () => ({
    router: { post: mocks.post },
    usePage: () => mocks.page,
}));

vi.mock('../confirmDialog', () => ({
    confirmAction: mocks.confirmAction,
}));

import { useBulkSelection } from '../useBulkSelection';

beforeEach(() => {
    mocks.post.mockReset();
    mocks.confirmAction.mockReset();
    mocks.page.props = {
        auth: {
            user: {
                can: {
                    soft_delete: true,
                },
            },
        },
    };
});

describe('useBulkSelection', () => {
    it('derives the bulk delete permission from the shared page props', () => {
        const rows = ref([{ id: 'a' }]);

        expect(useBulkSelection(rows, '/bulk').canBulkDelete.value).toBe(true);

        mocks.page.props = { auth: { user: { can: { soft_delete: false } } } };
        expect(useBulkSelection(rows, '/bulk').canBulkDelete.value).toBe(false);

        mocks.page.props = { auth: { user: null } };
        expect(useBulkSelection(rows, '/bulk').canBulkDelete.value).toBe(false);
    });

    it('selects and clears all current rows through the allSelected setter', () => {
        const rows = ref([{ id: 'a' }, { id: 'b' }]);
        const selection = useBulkSelection(rows, '/bulk');

        expect(selection.allSelected.value).toBe(false);

        selection.allSelected.value = true;
        expect(selection.selected.value).toEqual(['a', 'b']);
        expect(selection.allSelected.value).toBe(true);

        selection.allSelected.value = false;
        expect(selection.selected.value).toEqual([]);
        expect(selection.allSelected.value).toBe(false);
    });

    it('checks membership of current row ids instead of relying on lengths', () => {
        const rows = ref([{ id: 'a' }, { id: 'b' }]);
        const selection = useBulkSelection(rows, '/bulk');

        selection.selected.value = ['a', 'ghost'];
        expect(selection.allSelected.value).toBe(false);

        selection.selected.value = ['b', 'a'];
        expect(selection.allSelected.value).toBe(true);

        rows.value = [];
        selection.selected.value = [];
        expect(selection.allSelected.value).toBe(false);
    });

    it('prunes stale selected ids when the rows change', async () => {
        const rows = ref([{ id: 'a' }, { id: 'b' }]);
        const selection = useBulkSelection(rows, '/bulk');

        selection.selected.value = ['a', 'b'];
        expect(selection.allSelected.value).toBe(true);

        rows.value = [{ id: 'b' }, { id: 'c' }];
        await nextTick();

        expect(selection.selected.value).toEqual(['b']);
        expect(selection.allSelected.value).toBe(false);
    });

    it('does not ask for confirmation or post when nothing is selected', async () => {
        const rows = ref([{ id: 'a' }]);
        const selection = useBulkSelection(rows, '/bulk');

        await selection.bulkDestroy('تأكيد الحذف');

        expect(mocks.confirmAction).not.toHaveBeenCalled();
        expect(mocks.post).not.toHaveBeenCalled();
    });

    it('keeps the selection when the confirmation is cancelled', async () => {
        const rows = ref([{ id: 'a' }, { id: 'b' }]);
        const selection = useBulkSelection(rows, '/bulk');

        selection.selected.value = ['a', 'b'];
        mocks.confirmAction.mockResolvedValueOnce(false);

        await selection.bulkDestroy('هل تريد الحذف؟');

        expect(mocks.confirmAction).toHaveBeenCalledWith({
            title: 'تأكيد الحذف',
            message: 'هل تريد الحذف؟',
            confirmLabel: 'حذف',
            cancelLabel: 'إلغاء',
        });
        expect(mocks.post).not.toHaveBeenCalled();
        expect(selection.selected.value).toEqual(['a', 'b']);
    });

    it('posts the selected ids after confirmation and clears them on success', async () => {
        const rows = ref([{ id: 'a' }, { id: 'b' }]);
        const selection = useBulkSelection(rows, '/items/bulk-destroy');

        selection.selected.value = ['a', 'b'];
        mocks.confirmAction.mockResolvedValueOnce(true);

        await selection.bulkDestroy('تأكيد');

        expect(mocks.post).toHaveBeenCalledTimes(1);
        expect(mocks.post).toHaveBeenCalledWith(
            '/items/bulk-destroy',
            { ids: ['a', 'b'] },
            expect.objectContaining({ preserveScroll: true, onSuccess: expect.any(Function) }),
        );
        expect(selection.selected.value).toEqual(['a', 'b']);

        const options = mocks.post.mock.calls[0][2] as { onSuccess: () => void };

        options.onSuccess();
        expect(selection.selected.value).toEqual([]);
    });

    it('reconciles selection changes while the confirmation dialog is open', async () => {
        const rows = ref([{ id: 'a' }, { id: 'b' }]);
        const selection = useBulkSelection(rows, '/bulk');

        selection.selected.value = ['a', 'b'];

        let resolveConfirm: (value: boolean) => void = () => {};
        mocks.confirmAction.mockReturnValueOnce(
            new Promise<boolean>((resolve) => {
                resolveConfirm = resolve;
            }),
        );

        const pending = selection.bulkDestroy('تأكيد');

        rows.value = [{ id: 'b' }, { id: 'c' }];
        await nextTick();
        expect(selection.selected.value).toEqual(['b']);

        resolveConfirm(true);
        await pending;

        expect(mocks.post).toHaveBeenCalledWith('/bulk', { ids: ['b'] }, expect.any(Object));
    });
});
