import { router, usePage } from '@inertiajs/vue3';
import { computed, ref, type Ref } from 'vue';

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

    const allSelected = computed({
        get: () => rows.value.length > 0 && selected.value.length === rows.value.length,
        set: (value: boolean) => {
            selected.value = value ? rows.value.map((row) => row.id) : [];
        },
    });

    const bulkDestroy = (message: string) => {
        if (selected.value.length === 0 || !confirm(message)) {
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
