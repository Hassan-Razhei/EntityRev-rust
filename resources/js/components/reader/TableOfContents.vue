<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue';

import { useReaderStore, type ReaderHierarchyNode } from '../../composables/readerStore';
import { useTheme } from '../../composables/readerTheme';

const emit = defineEmits<{ close: [] }>();

const store = useReaderStore();
const { currentThemeClasses: themeClasses } = useTheme();

const searchQuery = ref('');
const expandedNodes = ref<Set<string>>(new Set());
let scrollTimer: ReturnType<typeof setTimeout> | null = null;

interface TreeEntry {
    node: ReaderHierarchyNode;
    children: TreeEntry[];
}

interface FlatNode extends ReaderHierarchyNode {
    level: number;
    isExpanded: boolean;
    hasChildren: boolean;
    isVisible: boolean;
}

// Index wrapper entries instead of cloning or mutating store nodes.
const hierarchyIndex = computed(() => {
    const index = new Map<string, TreeEntry>();

    store.hierarchy.forEach((node) => {
        index.set(node.id, { node, children: [] });
    });

    store.hierarchy.forEach((node) => {
        const parent = node.parent_id ? index.get(node.parent_id) : undefined;
        const entry = index.get(node.id);

        if (parent && entry) {
            parent.children.push(entry);
        }
    });

    return index;
});

// Flatten wrappers with level/expansion info; never write to store nodes.
const treeData = computed<FlatNode[]>(() => {
    const flatTree: FlatNode[] = [];

    const flatten = (entries: TreeEntry[], level = 0, parentExpanded = true): void => {
        entries.forEach((entry) => {
            const isExpanded = expandedNodes.value.has(entry.node.id);
            const hasChildren = entry.children.length > 0;

            flatTree.push({
                ...entry.node,
                level,
                isExpanded,
                hasChildren,
                isVisible: parentExpanded,
            });

            if (hasChildren) {
                flatten(entry.children, level + 1, parentExpanded && isExpanded);
            }
        });
    };

    const roots = store.hierarchy
        .filter((node) => !node.parent_id || !hierarchyIndex.value.has(node.parent_id))
        .map((node) => hierarchyIndex.value.get(node.id))
        .filter((entry): entry is TreeEntry => entry !== undefined);

    flatten(roots);

    return flatTree;
});

// Filter nodes by search while keeping the path to each match visible.
const filteredHierarchy = computed<FlatNode[]>(() => {
    if (!searchQuery.value.trim()) {
        return treeData.value.filter((node) => node.isVisible);
    }

    const query = searchQuery.value.toLowerCase();
    const matchedIds = new Set<string>();
    const ancestorIds = new Set<string>();

    store.hierarchy.forEach((node) => {
        const title = node.title?.toLowerCase() || '';

        if (!title.includes(query)) {
            return;
        }

        matchedIds.add(node.id);

        let parentId = node.parent_id;
        while (parentId) {
            if (ancestorIds.has(parentId)) {
                break;
            }
            ancestorIds.add(parentId);
            parentId = hierarchyIndex.value.get(parentId)?.node.parent_id ?? null;
        }
    });

    return treeData.value.filter((node) => matchedIds.has(node.id) || ancestorIds.has(node.id));
});

const toggleNode = (nodeId: string): void => {
    const next = new Set(expandedNodes.value);

    if (next.has(nodeId)) {
        next.delete(nodeId);
    } else {
        next.add(nodeId);
    }

    expandedNodes.value = next;
};

const handleNavigate = (node: ReaderHierarchyNode): void => {
    store.navigate(node.id);
};

const expandAll = (): void => {
    const next = new Set(expandedNodes.value);

    store.hierarchy.forEach((node) => next.add(node.id));

    expandedNodes.value = next;
};

const collapseAll = (): void => {
    expandedNodes.value = new Set();
};

// Auto-expand the path to the active node and scroll it into view.
watch(
    () => store.activeChildId,
    (newId) => {
        if (!newId) {
            return;
        }

        const next = new Set(expandedNodes.value);
        let currentId: string | null = newId;

        while (currentId) {
            const entry = hierarchyIndex.value.get(currentId);

            if (entry?.node.parent_id) {
                next.add(entry.node.parent_id);
                currentId = entry.node.parent_id;
            } else {
                currentId = null;
            }
        }

        expandedNodes.value = next;

        if (scrollTimer) {
            clearTimeout(scrollTimer);
        }

        scrollTimer = setTimeout(() => {
            document.getElementById(`toc-node-${newId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 100);
    },
    { immediate: true },
);

onUnmounted(() => {
    if (scrollTimer) {
        clearTimeout(scrollTimer);
    }
});
</script>

<template>
    <div
        :class="[
            'flex h-full flex-col border-l shadow-2xl transition-all duration-300',
            themeClasses.sidebar,
            themeClasses.border,
        ]"
    >
        <div :class="['border-b p-6', themeClasses.border]">
            <div class="mb-6 flex items-center justify-between">
                <div class="flex items-center gap-2">
                    <span class="text-xl">📜</span>
                    <h3 class="text-xl font-bold italic tracking-tight">فهرس المحتوى</h3>
                </div>
                <button
                    class="rounded-full p-2 transition-colors hover:bg-black/5 lg:hidden"
                    aria-label="إغلاق الفهرس"
                    @click="emit('close')"
                >
                    <svg
                        xmlns="http://www.w3.org/2000/svg"
                        class="h-6 w-6"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                    >
                        <path
                            stroke-linecap="round"
                            stroke-linejoin="round"
                            stroke-width="2"
                            d="M6 18L18 6M6 6l12 12"
                        />
                    </svg>
                </button>
            </div>

            <div class="flex items-center gap-2">
                <div class="group relative flex-1">
                    <input
                        v-model="searchQuery"
                        type="text"
                        placeholder="ابحث..."
                        aria-label="البحث في الفهرس"
                        class="w-full rounded-2xl border-transparent bg-black/5 py-2.5 pr-10 pl-4 text-xs transition-all focus:bg-white focus:ring-2 focus:ring-blue-500/20"
                    />
                    <svg
                        class="absolute top-1/2 right-4 h-4 w-4 -translate-y-1/2 text-slate-400 transition-colors group-focus-within:text-blue-500"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                    >
                        <path
                            stroke-linecap="round"
                            stroke-linejoin="round"
                            stroke-width="2"
                            d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                        />
                    </svg>
                </div>

                <div class="flex shrink-0 items-center gap-1">
                    <button
                        class="rounded-xl bg-black/5 p-2.5 text-slate-600 transition-all hover:bg-black/10"
                        title="توسيع الكل"
                        aria-label="توسيع الكل"
                        @click="expandAll"
                    >
                        <svg
                            xmlns="http://www.w3.org/2000/svg"
                            class="h-4 w-4"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                        >
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
                        </svg>
                    </button>
                    <button
                        class="rounded-xl bg-black/5 p-2.5 text-slate-600 transition-all hover:bg-black/10"
                        title="طي الكل"
                        aria-label="طي الكل"
                        @click="collapseAll"
                    >
                        <svg
                            xmlns="http://www.w3.org/2000/svg"
                            class="h-4 w-4"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                        >
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 15l7-7 7 7" />
                        </svg>
                    </button>
                </div>
            </div>
        </div>

        <div class="flex-1 overflow-y-auto p-4">
            <nav class="space-y-1">
                <div
                    v-for="node in filteredHierarchy"
                    :id="`toc-node-${node.id}`"
                    :key="node.id"
                    :class="[
                        'group relative my-1 flex w-full cursor-pointer items-center gap-2 p-3 text-right transition-all duration-300',
                        node.id === store.activeChildId
                            ? 'scale-[1.02] rounded-2xl bg-blue-500 text-white shadow-xl shadow-blue-500/30'
                            : 'rounded-xl text-slate-700 hover:bg-black/5 dark:text-slate-300 dark:hover:bg-white/5',
                    ]"
                    :style="{ marginRight: (node.id === store.activeChildId ? 0 : node.level * 1.2) + 'rem' }"
                    @click="handleNavigate(node)"
                >
                    <button
                        v-if="node.hasChildren"
                        :class="[
                            'shrink-0 rounded-lg p-1 transition-transform duration-300',
                            node.id === store.activeChildId
                                ? 'hover:bg-white/20'
                                : 'hover:bg-black/10 dark:hover:bg-white/10',
                            node.isExpanded ? '-rotate-90' : 'rotate-0',
                        ]"
                        :aria-expanded="node.isExpanded"
                        @click.stop="toggleNode(node.id)"
                    >
                        <svg
                            xmlns="http://www.w3.org/2000/svg"
                            class="h-4 w-4"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                        >
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
                        </svg>
                    </button>
                    <div v-else class="flex w-6 shrink-0 items-center justify-center opacity-40">•</div>

                    <div class="min-w-0 flex-1">
                        <div
                            :class="[
                                'truncate text-sm transition-all',
                                node.id === store.activeChildId
                                    ? 'font-bold'
                                    : 'font-medium group-hover:-translate-x-0.5',
                            ]"
                        >
                            {{ node.title }}
                        </div>
                    </div>
                </div>

                <div
                    v-if="filteredHierarchy.length === 0"
                    class="flex flex-col items-center justify-center py-20 opacity-20"
                >
                    <svg
                        xmlns="http://www.w3.org/2000/svg"
                        class="mb-2 h-12 w-12"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                    >
                        <path
                            stroke-linecap="round"
                            stroke-linejoin="round"
                            stroke-width="2"
                            d="M9.172 9.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                        />
                    </svg>
                    <p class="text-sm font-bold italic">لا يوجد نتائج للبحث</p>
                </div>
            </nav>
        </div>

        <div :class="['border-t p-4 text-center', themeClasses.border]">
            <p class="text-[10px] font-black tracking-widest uppercase opacity-30">
                إجمالي الأقسام: {{ store.hierarchy.length }}
            </p>
        </div>
    </div>
</template>
