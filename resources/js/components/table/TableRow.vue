<script setup lang="ts">
import { computed } from 'vue';

const props = withDefaults(
    defineProps<{
        selected?: boolean;
        clickable?: boolean;
    }>(),
    {
        selected: false,
        clickable: false,
    },
);

const emit = defineEmits<{ click: [] }>();

const stateClass = computed<string>(() => {
    if (props.selected) return 'bg-emerald-500/10 hover:bg-emerald-500/15';
    return props.clickable ? 'hover:bg-white/[0.04]' : '';
});

/** Ignore clicks that originate from controls nested inside the row. */
function isInteractive(target: EventTarget | null): boolean {
    return (
        target instanceof Element &&
        target.closest('a, button, input, select, textarea, label, [role="button"], [role="link"]') !== null
    );
}

function onClick(event: MouseEvent): void {
    if (!props.clickable || isInteractive(event.target)) return;
    emit('click');
}

function onKeydown(event: KeyboardEvent): void {
    if (!props.clickable || event.target !== event.currentTarget) return;
    if (event.key !== 'Enter' && event.key !== ' ') return;

    event.preventDefault();
    emit('click');
}
</script>

<template>
    <tr
        :tabindex="clickable ? 0 : undefined"
        :aria-selected="selected ? 'true' : undefined"
        :class="[
            'border-b border-white/5 align-middle transition-colors duration-150 last:border-b-0',
            stateClass,
            clickable
                ? 'cursor-pointer focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:ring-inset focus-visible:outline-none'
                : '',
        ]"
        @click="onClick"
        @keydown="onKeydown"
    >
        <slot />
    </tr>
</template>
