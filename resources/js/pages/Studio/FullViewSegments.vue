<script setup lang="ts">
// ─── Full-view segments ──────────────────────────────────────────────────
// The second half of the split view: the aggregate document cut at its
// structure markers, so the editor can jump straight to a child while the
// full view stays open.

import { computed } from 'vue';

import { splitFullViewSegments, type FullViewSegment } from '../../components/editor/fullView/splitFullView';
import { useEditorStore } from '../../composables/editorStore';

const props = defineProps<{
    activeChildId: string | null;
}>();

const emit = defineEmits<{
    navigate: [id: string];
}>();

const store = useEditorStore();

const segments = computed<FullViewSegment[]>(() => {
    // The document itself is not reactive; the revision counter is bumped on
    // every editor transaction, so reading it keeps this list in sync.
    void store.revision;

    return splitFullViewSegments(store.editor?.state.doc);
});

const snippet = (segment: FullViewSegment): string =>
    segment.nodes
        .map((node) => node.textContent)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 120);

const isActive = (segment: FullViewSegment): boolean => segment.id === props.activeChildId;
</script>

<template>
    <div class="flex h-full flex-col overflow-hidden bg-[#151515] text-gray-300">
        <header class="shrink-0 border-b border-gray-800 px-4 py-3">
            <h2 class="flex items-center justify-between gap-2 text-sm font-black text-white">
                <span>مقاطع العرض الكامل</span>
                <span class="text-xs font-bold text-gray-500">{{ segments.length }} مقطع</span>
            </h2>
            <p class="mt-1 text-[11px] text-gray-500">
                تُستخرج من علامات البنية داخل المحرر وتُستخدم عند حفظ العرض الكامل.
            </p>
        </header>

        <div class="min-h-0 flex-1 overflow-y-auto p-2">
            <p v-if="segments.length === 0" class="px-3 py-6 text-center text-xs text-gray-500">
                لا توجد علامات مقاطع في المحتوى الحالي.
            </p>

            <ul v-else class="space-y-1">
                <li v-for="(segment, index) in segments" :key="segment.id">
                    <button
                        type="button"
                        class="w-full rounded-lg px-3 py-2 text-right transition"
                        :class="
                            isActive(segment)
                                ? 'bg-amber-500/10 text-amber-300'
                                : 'text-gray-400 hover:bg-white/5 hover:text-white'
                        "
                        :aria-current="isActive(segment) ? 'true' : undefined"
                        @click="emit('navigate', segment.id)"
                    >
                        <span class="flex items-center justify-between gap-2">
                            <span class="flex min-w-0 items-center gap-2">
                                <span
                                    class="shrink-0 rounded bg-white/5 px-1.5 py-0.5 font-mono text-[9px] text-gray-500"
                                >
                                    {{ index + 1 }}
                                </span>
                                <span class="truncate text-xs font-bold">
                                    {{ segment.title || 'مقطع بلا عنوان' }}
                                </span>
                            </span>
                            <span class="shrink-0 text-[10px] text-gray-600"> {{ segment.nodes.length }} عقدة </span>
                        </span>
                        <span v-if="snippet(segment)" class="mt-1 block truncate text-[10px] text-gray-500">
                            {{ snippet(segment) }}
                        </span>
                    </button>
                </li>
            </ul>
        </div>
    </div>
</template>
