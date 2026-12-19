<script setup lang="ts">
// ─── Filter select ────────────────────────────────────────────────────────
// One labelled native select for a single filter value. The options are
// always supplied by the parent (the real backend values); the only option
// added here is the empty one that clears the filter, and only when a
// placeholder is given.

interface FilterSelectOption {
    value: string;
    label: string;
    count?: number;
}

const props = withDefaults(
    defineProps<{
        label: string;
        modelValue: string | null;
        options: FilterSelectOption[];
        placeholder?: string;
    }>(),
    {
        placeholder: '',
    },
);

const emit = defineEmits<{ 'update:modelValue': [value: string | null] }>();

function optionLabel(option: FilterSelectOption): string {
    return option.count === undefined ? option.label : `${option.label} (${option.count.toLocaleString()})`;
}

function onChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    emit('update:modelValue', value === '' ? null : value);
}
</script>

<template>
    <label class="flex items-center gap-1.5 text-[10px] font-extrabold text-zinc-500">
        <span>{{ label }}</span>
        <select
            :value="modelValue ?? ''"
            class="max-w-56 rounded-lg border border-white/10 bg-[var(--cockpit-surface)] px-2.5 py-1.5 text-[11px] font-bold text-zinc-300 transition focus:border-emerald-500/40 focus-visible:ring-2 focus-visible:ring-emerald-500/30 focus-visible:outline-none"
            @change="onChange"
        >
            <option v-if="placeholder" value="">{{ placeholder }}</option>
            <option v-for="option in props.options" :key="option.value" :value="option.value">
                {{ optionLabel(option) }}
            </option>
        </select>
    </label>
</template>
