<template>
    <aside
        id="adminCockpitSidebar"
        ref="sidebarRef"
        :inert="isMobileHidden ? true : undefined"
        :aria-hidden="isMobileHidden ? 'true' : undefined"
        class="fixed inset-y-0 right-0 z-50 flex w-[280px] flex-col border-l border-white/10 bg-[var(--cockpit-surface)] shadow-2xl shadow-black/40 transition-all duration-300 ease-out"
        :class="[
            isCollapsed ? 'lg:w-[76px]' : 'lg:w-[280px]',
            isMobileOpen ? 'translate-x-0' : 'translate-x-full lg:translate-x-0',
        ]"
    >
        <!-- Brand -->
        <div
            class="flex h-16 shrink-0 items-center justify-between border-b border-white/10 px-3"
            :class="isCollapsed ? 'lg:justify-center lg:px-0' : ''"
        >
            <button
                type="button"
                class="flex items-center gap-3 overflow-hidden rounded-xl px-1 py-1 transition hover:bg-white/5"
                title="قمرة القيادة"
                @click="emit('loadView', 'stats')"
            >
                <span
                    class="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 via-purple-500 to-pink-500 text-sm font-black text-[#ffffff] shadow-lg shadow-purple-500/25"
                >
                    E
                </span>
                <span class="text-xl font-black tracking-tight text-white" :class="isCollapsed ? 'lg:hidden' : ''">
                    Entity
                </span>
            </button>

            <button
                type="button"
                class="rounded-lg p-1.5 text-zinc-500 transition hover:bg-white/5 hover:text-white lg:hidden"
                title="إغلاق القائمة"
                @click="emit('close')"
            >
                <svg class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
            </button>
        </div>

        <!-- Navigation -->
        <nav class="flex-1 overflow-y-auto px-2 pb-8 pt-2">
            <!-- Accordion toolbar -->
            <div
                class="mb-2 flex items-center justify-between border-b border-white/5 px-1 pb-2.5"
                :class="isCollapsed ? 'lg:hidden' : ''"
            >
                <span class="flex items-center gap-1.5 text-[10px] font-extrabold tracking-wide text-zinc-600">
                    <svg class="h-3 w-3" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M4 6h16M4 12h16M4 18h7" />
                    </svg>
                    خريطة المجموعات
                </span>

                <div class="flex items-center gap-0.5 rounded-full border border-white/10 bg-white/[0.03] p-0.5">
                    <button
                        type="button"
                        class="rounded-full px-2 py-0.5 text-[10px] font-extrabold transition"
                        :class="
                            allExpanded
                                ? 'bg-red-500/15 text-red-400'
                                : 'text-zinc-500 hover:bg-white/5 hover:text-white'
                        "
                        title="توسيع كافة المجموعات"
                        @click="emit('expandAll')"
                    >
                        توسيع
                    </button>
                    <button
                        type="button"
                        class="rounded-full px-2 py-0.5 text-[10px] font-extrabold transition"
                        :class="
                            allCollapsed
                                ? 'bg-red-500/15 text-red-400'
                                : 'text-zinc-500 hover:bg-white/5 hover:text-white'
                        "
                        title="طي كافة المجموعات"
                        @click="emit('collapseAll')"
                    >
                        طي
                    </button>
                </div>
            </div>

            <!-- Groups -->
            <div
                v-for="group in viewGroups"
                :key="group.id"
                class="mb-1"
                :class="group.id === 'system' ? 'mt-3 border-t border-red-500/20 pt-2' : ''"
            >
                <button
                    type="button"
                    class="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-[11px] font-extrabold transition"
                    :class="[
                        group.id === 'system'
                            ? 'text-red-400/80 hover:bg-red-500/10 hover:text-red-300'
                            : 'text-zinc-500 hover:bg-white/5 hover:text-white',
                        isCollapsed ? 'lg:justify-center' : '',
                    ]"
                    :title="group.label"
                    :aria-expanded="isGroupOpen(group.id)"
                    :aria-controls="`cockpit-group-${group.id}`"
                    @click="emit('toggleGroup', group.id)"
                >
                    <span class="flex items-center gap-2">
                        <span class="text-sm leading-none">{{ group.icon }}</span>
                        <span class="tracking-wide" :class="isCollapsed ? 'lg:hidden' : ''">{{ group.label }}</span>
                        <span
                            class="rounded-full bg-white/5 px-1.5 py-0.5 text-[10px] font-bold text-zinc-500"
                            :class="isCollapsed ? 'lg:hidden' : ''"
                        >
                            {{ group.keys.length }}
                        </span>
                    </span>

                    <svg
                        class="h-3.5 w-3.5 shrink-0 transition-transform duration-300"
                        :class="[collapsedGroups[group.id] ? 'rotate-90' : '', isCollapsed ? 'lg:hidden' : '']"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2.5"
                        viewBox="0 0 24 24"
                    >
                        <path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7" />
                    </svg>
                </button>

                <div
                    :id="`cockpit-group-${group.id}`"
                    class="grid transition-all duration-300 ease-out"
                    :class="isGroupOpen(group.id) ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'"
                    :inert="!isGroupOpen(group.id) ? true : undefined"
                    :aria-hidden="!isGroupOpen(group.id) ? 'true' : undefined"
                >
                    <div class="overflow-hidden">
                        <div class="space-y-0.5 pt-0.5">
                            <button
                                v-for="key in group.keys"
                                :key="key"
                                type="button"
                                class="flex w-full items-center gap-2.5 rounded-xl border-s-2 px-2.5 py-2 text-xs font-bold transition"
                                :class="[
                                    currentViewKey === key
                                        ? 'border-red-500 bg-red-500/10 text-red-400'
                                        : 'border-transparent text-zinc-400 hover:bg-white/5 hover:text-white',
                                    isCollapsed ? 'lg:justify-center lg:px-0' : '',
                                ]"
                                :title="viewCatalog[key].title"
                                @click="emit('loadView', key)"
                            >
                                <svg
                                    class="h-4 w-4 shrink-0"
                                    fill="none"
                                    stroke="currentColor"
                                    stroke-linecap="round"
                                    stroke-linejoin="round"
                                    stroke-width="2"
                                    viewBox="0 0 24 24"
                                >
                                    <path :d="viewIcons[key]" />
                                </svg>
                                <span class="truncate" :class="isCollapsed ? 'lg:hidden' : ''">
                                    {{ viewCatalog[key].title }}
                                </span>
                                <span
                                    v-if="badgeFor(key) !== null"
                                    class="ms-auto rounded-md bg-white/5 px-1.5 py-0.5 text-[10px] font-extrabold text-zinc-500"
                                    :class="[isCollapsed ? 'lg:hidden' : '', key === 'versions' ? 'text-sky-400' : '']"
                                >
                                    {{ badgeFor(key) }}
                                </span>
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </nav>
    </aside>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';

import { trapFocus } from '../../composables/keyboard';
import { viewCatalog, viewGroups, type CockpitStats, type ViewKey } from '../../composables/useAdminCockpit';

const props = defineProps<{
    stats: CockpitStats;
    currentViewKey: ViewKey;
    isCollapsed: boolean;
    isMobileOpen: boolean;
    collapsedGroups: Record<string, boolean>;
    allExpanded: boolean;
    allCollapsed: boolean;
}>();

const emit = defineEmits<{
    loadView: [viewKey: ViewKey];
    toggleGroup: [groupId: string];
    expandAll: [];
    collapseAll: [];
    close: [];
}>();

const sidebarRef = ref<HTMLElement | null>(null);
const isDesktop = ref(typeof window === 'undefined' ? true : window.innerWidth >= 1024);
const isMobileHidden = computed(() => !props.isMobileOpen && !isDesktop.value);

function updateViewport(): void {
    isDesktop.value = window.innerWidth >= 1024;
}

function onWindowKeydown(event: KeyboardEvent): void {
    if (!props.isMobileOpen) return;

    if (event.key === 'Escape') {
        emit('close');

        return;
    }

    if (event.key === 'Tab') {
        trapFocus(event, sidebarRef.value);
    }
}

onMounted(() => {
    window.addEventListener('resize', updateViewport);
    window.addEventListener('keydown', onWindowKeydown);
});

onBeforeUnmount(() => {
    window.removeEventListener('resize', updateViewport);
    window.removeEventListener('keydown', onWindowKeydown);
});

const viewIcons: Record<ViewKey, string> = {
    books: 'M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253',
    manuscripts:
        'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z',
    audios: 'M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3',
    videos: 'M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z',
    authors: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z',
    publishers:
        'M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4',
    categories: 'M3 7v10a2 2 0 002 2h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2zm5-3a2 2 0 100 4 2 2 0 000-4z',
    tags: 'M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z',
    collections:
        'M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10',
    series: 'M4 6h16M4 10h16M4 14h16M4 18h16',
    topics: 'M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z',
    'studio-books':
        'M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z',
    'studio-manuscripts':
        'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z',
    'studio-audios':
        'M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3',
    'studio-videos':
        'M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z',
    versions: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
    stats: 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z',
    ops: 'M13 10V3L4 14h7v7l9-11h-7z',
    users: 'M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z',
    activities: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
    deletions:
        'M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16',
    commands: 'M8 9l3 3-3 3m5 0h3M5 20h14a2 2 0 002-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z',
};

const statKeys: Partial<Record<ViewKey, string>> = {
    books: 'books',
    manuscripts: 'manuscripts',
    audios: 'audios',
    videos: 'videos',
    authors: 'authors',
    publishers: 'publishers',
    categories: 'categories',
    tags: 'tags',
    collections: 'collections',
    series: 'series',
    topics: 'topics',
    'studio-books': 'studio_books',
    'studio-manuscripts': 'studio_manuscripts',
    'studio-audios': 'studio_audios',
    'studio-videos': 'studio_videos',
    versions: 'versions',
    users: 'users',
    activities: 'activities',
    deletions: 'deletions',
};

function badgeFor(key: ViewKey): string | null {
    const statKey = statKeys[key];
    if (!statKey) return null;

    return (props.stats[statKey] ?? 0).toLocaleString();
}

function isGroupOpen(groupId: string): boolean {
    return props.isCollapsed || !props.collapsedGroups[groupId];
}
</script>
