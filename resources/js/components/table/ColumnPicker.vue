<script setup lang="ts">
// ─── Column picker ──────────────────────────────────────────────────────
// A "الأعمدة" dropdown with one checkbox per column. Required columns are
// always checked and disabled; the emitted key list is the new visibility set.

import { computed, onBeforeUnmount, onMounted, ref, useId } from 'vue';

import type { ColumnDef } from '../../composables/tableContracts';

type PickerColumn = Pick<ColumnDef<unknown>, 'key' | 'label' | 'required'>;

const props = defineProps<{
    columns: PickerColumn[];
    visibleKeys: string[];
}>();

const emit = defineEmits<{ 'update:visible': [keys: string[]] }>();

const isOpen = ref(false);
const root = ref<HTMLElement | null>(null);
const trigger = ref<HTMLButtonElement | null>(null);
const menuId = useId();

const visibleCount = computed(
    () => props.columns.filter((column) => column.required === true || props.visibleKeys.includes(column.key)).length,
);

function isChecked(column: PickerColumn): boolean {
    return column.required === true || props.visibleKeys.includes(column.key);
}

function close(restoreFocus = false): void {
    if (!isOpen.value) return;

    isOpen.value = false;
    if (restoreFocus) trigger.value?.focus();
}

function toggle(key: string, checked: boolean): void {
    const next = new Set(props.visibleKeys);
    if (checked) next.add(key);
    else next.delete(key);

    // Required columns can never be hidden, even if the parent sent an
    // incomplete visible list: always emit their union, in column order.
    for (const column of props.columns) {
        if (column.required === true) next.add(column.key);
    }

    emit(
        'update:visible',
        props.columns.filter((column) => next.has(column.key)).map((column) => column.key),
    );
}

function onDocumentPointerDown(event: MouseEvent): void {
    if (!isOpen.value) return;

    const target = event.target;
    if (target instanceof Node && root.value?.contains(target)) return;

    close();
}

function onDocumentKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Escape' || !isOpen.value) return;

    event.stopPropagation();
    close(true);
}

onMounted(() => {
    document.addEventListener('mousedown', onDocumentPointerDown);
    document.addEventListener('keydown', onDocumentKeydown);
});

onBeforeUnmount(() => {
    document.removeEventListener('mousedown', onDocumentPointerDown);
    document.removeEventListener('keydown', onDocumentKeydown);
});
</script>

<template>
    <div ref="root" class="relative inline-block">
        <button
            ref="trigger"
            type="button"
            class="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-[10px] font-extrabold text-zinc-300 transition hover:border-white/25 hover:text-white focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none"
            :aria-expanded="isOpen"
            :aria-controls="isOpen ? menuId : undefined"
            @click="isOpen = !isOpen"
        >
            <svg
                class="h-3.5 w-3.5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
            >
                <rect x="3" y="4" width="18" height="16" rx="2" />
                <path d="M9 4v16M3 10h18" />
            </svg>
            الأعمدة
            <span class="tabular-nums text-zinc-500">{{ visibleCount }}/{{ columns.length }}</span>
        </button>

        <div
            v-if="isOpen"
            :id="menuId"
            role="group"
            aria-label="الأعمدة الظاهرة"
            class="absolute start-0 top-full z-30 mt-2 max-h-72 w-56 overflow-y-auto rounded-xl border border-white/10 bg-[var(--cockpit-popover-alt)] p-2 shadow-2xl shadow-black/50"
        >
            <p class="px-2 pb-1 text-[9px] font-extrabold tracking-wider text-zinc-600 uppercase">إظهار الأعمدة</p>

            <label
                v-for="column in props.columns"
                :key="column.key"
                class="flex items-center gap-2 rounded-lg px-2 py-1.5 text-[11px] font-bold transition"
                :class="
                    column.required
                        ? 'cursor-default text-zinc-500'
                        : 'cursor-pointer text-zinc-300 hover:bg-white/5 hover:text-white'
                "
            >
                <input
                    type="checkbox"
                    class="h-3.5 w-3.5 shrink-0 rounded border-white/20 bg-black/40 accent-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none disabled:opacity-50"
                    :checked="isChecked(column)"
                    :disabled="column.required === true"
                    @change="toggle(column.key, ($event.target as HTMLInputElement).checked)"
                />
                <span class="flex-1 truncate">{{ column.label }}</span>
                <span
                    v-if="column.required"
                    class="text-[9px] font-extrabold text-zinc-600"
                    title="لا يمكن إخفاء هذا العمود"
                >
                    إلزامي
                </span>
            </label>
        </div>
    </div>
</template>
