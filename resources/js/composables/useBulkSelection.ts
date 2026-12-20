import { router, usePage } from '@inertiajs/vue3';
import { computed, ref, watch, type Ref } from 'vue';

import { confirmAction } from './confirmDialog';

interface SelectableRow {
    id: string;
}

interface PageProps {
    [key: string]: unknown;
    auth?: {
        user?: {
            can?: {
                soft_delete?: boolean;
            };
        } | null;
    };
}

/**
 * Checkbox state for a paginated table and the request that deletes the selected rows.
 *
 * The bulk delete button is only offered to roles that hold the soft-delete ability; the
 * server checks the same ability again.
 */
export function useBulkSelection(rows: Ref<SelectableRow[]>, endpoint: string) {
    const page = usePage<PageProps>();
    const selected = ref<string[]>([]);

    const canBulkDelete = computed(() => page.props.auth?.user?.can?.soft_delete === true);

    watch(
        rows,
        (nextRows) => {
            const currentIds = new Set(nextRows.map((row) => row.id));
            const nextSelected = selected.value.filter((id) => currentIds.has(id));

            if (nextSelected.length !== selected.value.length) {
                selected.value = nextSelected;
            }
        },
        { immediate: true },
    );

    const allSelected = computed({
        get: () => {
            if (rows.value.length === 0) {
                return false;
            }

            const selectedIds = new Set(selected.value);

            return rows.value.every((row) => selectedIds.has(row.id));
        },
        set: (value: boolean) => {
            selected.value = value ? rows.value.map((row) => row.id) : [];
        },
    });

    const bulkDestroy = async (message: string): Promise<void> => {
        if (selected.value.length === 0) {
            return;
        }

        const confirmed = await confirmAction({
            title: 'تأكيد الحذف',
            message,
            confirmLabel: 'حذف',
            cancelLabel: 'إلغاء',
        });

        if (!confirmed || selected.value.length === 0) {
            return;
        }

        router.post(
            endpoint,
            { ids: selected.value },
            {
                preserveScroll: true,
                onSuccess: () => {
                    selected.value = [];
                },
            },
        );
    };

    return { allSelected, bulkDestroy, canBulkDelete, selected };
}
