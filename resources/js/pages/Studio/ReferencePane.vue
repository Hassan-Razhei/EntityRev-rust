<script setup lang="ts">
// ─── Reference pane ────────────────────────────────────────────────────
// The read-only half of the manuscript studio: the entity's node tree plus
// the details of the active node. It never renders content the server did
// not send.

import { computed } from 'vue';

import type { ManuscriptVersionData } from '../../composables/manuscriptStore';
import type { NodeSummary, StudioEntity } from '../../composables/studioContracts';
import ManuscriptClient from '../../components/manuscripter/ManuscriptClient.vue';

const props = withDefaults(
    defineProps<{
        entity: StudioEntity;
        nodes: NodeSummary[];
        activeChildId: string | null;
        manuscript?: ManuscriptVersionData | null;
        siblings?: ManuscriptVersionData[];
    }>(),
    {
        manuscript: null,
        siblings: () => [],
    },
);

const showManuscripter = computed(() => props.entity.entity_type === 'manuscript' && props.manuscript !== null);

const emit = defineEmits<{
    navigate: [id: string];
}>();

const activeNode = computed<NodeSummary | null>(
    () => props.nodes.find((node) => node.id === props.activeChildId) ?? null,
);

const formatMs = (value: number | null | undefined): string => {
    if (value === null || value === undefined) {
        return '—';
    }

    const totalSeconds = Math.max(0, Math.floor(value / 1000));
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    const pad = (part: number) => String(part).padStart(2, '0');

    return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${minutes}:${pad(seconds)}`;
};

const indentFor = (depth: number): string => `${0.75 + Math.min(Math.max(depth, 0), 6) * 0.7}rem`;
</script>

<template>
    <ManuscriptClient
        v-if="showManuscripter && manuscript"
        :manuscript="manuscript"
        :siblings="siblings"
        :active-child-id="activeChildId"
        @navigate="(id) => emit('navigate', id)"
    />

    <div v-else class="flex h-full flex-col overflow-hidden bg-[#151515] text-gray-300">
        <header class="shrink-0 border-b border-gray-800 px-4 py-3">
            <h2 class="flex items-center justify-between gap-2 text-sm font-black text-white">
                <span>شجرة المحتوى</span>
                <span class="text-xs font-bold text-gray-500">{{ nodes.length }} عقدة</span>
            </h2>
            <p class="mt-1 truncate text-[11px] text-gray-500">{{ entity.title }} · {{ entity.label }}</p>
        </header>

        <div class="min-h-0 flex-1 overflow-y-auto p-2">
            <p v-if="nodes.length === 0" class="px-3 py-6 text-center text-xs text-gray-500">
                لا توجد عقد بعد. أضف عقدة من شريط الأدوات الأعلى.
            </p>

            <ul v-else class="space-y-1">
                <li v-for="node in nodes" :key="node.id">
                    <button
                        type="button"
                        class="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-right text-xs transition"
                        :class="
                            node.id === activeChildId
                                ? 'bg-emerald-500/10 text-emerald-400'
                                : 'text-gray-400 hover:bg-white/5 hover:text-white'
                        "
                        :style="{ paddingInlineStart: indentFor(node.depth) }"
                        :aria-current="node.id === activeChildId ? 'true' : undefined"
                        @click="emit('navigate', node.id)"
                    >
                        <span class="flex min-w-0 items-center gap-2">
                            <span class="h-1 w-1 shrink-0 rounded-full bg-current opacity-60"></span>
                            <span class="truncate font-bold">{{ node.title }}</span>
                        </span>
                        <span class="shrink-0 text-[10px] text-gray-600">{{ node.node_type_label }}</span>
                    </button>
                </li>
            </ul>
        </div>

        <footer class="shrink-0 border-t border-gray-800 bg-black/20 p-4">
            <template v-if="activeNode">
                <h3 class="mb-2 flex items-center gap-2 text-xs font-black text-white">
                    <span class="truncate">{{ activeNode.title }}</span>
                    <span
                        class="shrink-0 rounded-full border border-white/10 px-2 py-0.5 text-[9px] font-bold text-gray-400"
                    >
                        {{ activeNode.node_type_label }}
                    </span>
                </h3>
                <dl class="grid grid-cols-2 gap-2 text-[10px]">
                    <div class="rounded-lg border border-white/5 bg-black/20 p-2">
                        <dt class="text-gray-500">الترتيب</dt>
                        <dd class="mt-0.5 font-mono font-bold text-gray-300">{{ activeNode.order }}</dd>
                    </div>
                    <div class="rounded-lg border border-white/5 bg-black/20 p-2">
                        <dt class="text-gray-500">العمق</dt>
                        <dd class="mt-0.5 font-mono font-bold text-gray-300">{{ activeNode.depth }}</dd>
                    </div>
                    <div class="rounded-lg border border-white/5 bg-black/20 p-2">
                        <dt class="text-gray-500">البداية</dt>
                        <dd class="mt-0.5 font-mono font-bold text-gray-300" dir="ltr">
                            {{ formatMs(activeNode.start_ms) }}
                        </dd>
                    </div>
                    <div class="rounded-lg border border-white/5 bg-black/20 p-2">
                        <dt class="text-gray-500">النهاية</dt>
                        <dd class="mt-0.5 font-mono font-bold text-gray-300" dir="ltr">
                            {{ formatMs(activeNode.end_ms) }}
                        </dd>
                    </div>
                    <div class="col-span-2 rounded-lg border border-white/5 bg-black/20 p-2">
                        <dt class="text-gray-500">البصمة</dt>
                        <dd class="mt-0.5 truncate font-mono text-gray-300" dir="ltr">
                            {{ activeNode.content_hash ?? 'بلا بصمة' }}
                        </dd>
                    </div>
                </dl>
            </template>

            <p v-else class="text-center text-[11px] italic text-gray-600">اختر عقدة من الشجرة لعرض تفاصيلها.</p>
        </footer>
    </div>
</template>
