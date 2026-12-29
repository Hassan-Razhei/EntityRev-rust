<script setup lang="ts">
import { Head, Link, router, usePage } from '@inertiajs/vue3';
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';

import MediaPlayer from '../../components/player/MediaPlayer.vue';
import ContentView from '../../components/reader/ContentView.vue';
import MediaSync from '../../components/reader/MediaSync.vue';
import ProgressBar from '../../components/reader/ProgressBar.vue';
import ReadingControls from '../../components/reader/ReadingControls.vue';
import SearchPanel from '../../components/reader/SearchPanel.vue';
import TableOfContents from '../../components/reader/TableOfContents.vue';
import type { MediaSegment } from '../../composables/mediaStore';
import { consumeMediaAutoplay, scheduleMediaAutoplay } from '../../composables/mediaAutoplay';
import type { RecordingSelection } from '../../composables/mediaContracts';
import { buildPlayerSource } from '../../composables/playerSource';
import { createRafCoalescer } from '../../composables/rafCoalesce';
import { normalizeTimeUpdate, type TimeUpdatePayload } from '../../composables/readerContract';
import { useReaderStore, type ReaderPageProps, type ReaderSearchResult } from '../../composables/readerStore';
import { getReaderShortcut } from '../../composables/readerShortcuts';
import { useTheme } from '../../composables/readerTheme';

const props = defineProps<ReaderPageProps>();

const store = useReaderStore();
const { currentThemeClasses: themeClasses } = useTheme();
const page = usePage<{ auth: { user: { id: string } | null } }>();
const isAuthenticated = computed(() => Boolean(page.props.auth?.user));

const isSettingsOpen = ref(false);
const currentTime = ref(0);
const playerRef = ref<InstanceType<typeof MediaPlayer> | null>(null);
const pendingSeek = ref<number | null>(null);
const showScrollTop = ref(false);

const isMedia = computed(() => props.entity.is_media);
const mediaType = computed<'audio' | 'video'>(() => (props.entity.entity_type === 'audio' ? 'audio' : 'video'));
const autoplay = ref(props.entity.is_media && consumeMediaAutoplay(props.entity.id));

watch(
    () => props.entity.id,
    (id) => {
        autoplay.value = props.entity.is_media && consumeMediaAutoplay(id);
    },
);

const selectRecording = (recording: RecordingSelection): void => {
    if (recording.id === props.entity.id) {
        return;
    }

    scheduleMediaAutoplay(recording.id);
    router.visit(`/reader/${encodeURIComponent(props.entity.entity_type)}/${encodeURIComponent(recording.slug)}`);
};

const source = computed(() =>
    buildPlayerSource({
        media: { stream_url: props.entity.stream_url, file_path: props.entity.file_path },
        type: props.entity.entity_type === 'audio' ? 'audio' : 'video',
    }),
);

const mediaSegments = computed<MediaSegment[]>(() =>
    props.hierarchy.map((node) => ({
        id: node.id,
        slug: node.slug,
        title: node.title,
        start: node.start_ms != null ? node.start_ms / 1000 : undefined,
        end: node.end_ms != null ? node.end_ms / 1000 : undefined,
    })),
);

const handleTimeUpdate = (payload: TimeUpdatePayload): void => {
    currentTime.value = normalizeTimeUpdate(payload);
};

const flushPendingSeek = (): void => {
    const player = playerRef.value;

    if (!player || pendingSeek.value === null || typeof player.seek !== 'function') {
        return;
    }

    player.seek(pendingSeek.value);
    pendingSeek.value = null;
};

const handleSeek = (time: number): void => {
    const numericTime = Number(time);

    if (!Number.isFinite(numericTime)) {
        return;
    }

    if (playerRef.value && typeof playerRef.value.seek === 'function') {
        playerRef.value.seek(numericTime);
    } else {
        pendingSeek.value = numericTime;
    }
};

watch(playerRef, flushPendingSeek, { flush: 'post' });

const handleSegmentNavigate = (segment: MediaSegment): void => {
    if (segment.id) {
        store.navigate(String(segment.id));
    }
};

const seekToActiveSlug = (slug: string | null): void => {
    if (!slug || !isMedia.value) {
        return;
    }

    const node = props.hierarchy.find((entry) => entry.slug === slug);

    if (!node || node.start_ms === null || !Number.isFinite(node.start_ms)) {
        return;
    }

    const start = node.start_ms / 1000;
    const end = node.end_ms !== null && Number.isFinite(node.end_ms) ? node.end_ms / 1000 : start + 1;
    const isAlreadyInSegment = currentTime.value >= start && currentTime.value <= end;

    if (!isAlreadyInSegment) {
        handleSeek(start);
    }
};

watch(() => props.active_slug, seekToActiveSlug, { immediate: true });

const handleSearchResult = (result: ReaderSearchResult): void => {
    if (result.id !== props.active_child_id) {
        store.navigate(result.id);
    }

    if (result.timestamp !== null) {
        handleSeek(result.timestamp);
    }
};

// ─── Scroll progress and position persistence ────────────────────────────

let positionTimer: ReturnType<typeof setTimeout> | null = null;
let pendingScrollTarget: HTMLElement | null = null;

const persistReadingPosition = (scrollTop: number): void => {
    if (!isAuthenticated.value) {
        return;
    }

    if (positionTimer) {
        clearTimeout(positionTimer);
    }

    positionTimer = setTimeout(() => {
        void store.savePosition(store.currentNode?.slug || props.active_slug || '', scrollTop);
    }, 600);
};

const commitScroll = (): void => {
    const target = pendingScrollTarget;
    pendingScrollTarget = null;

    if (!target) {
        return;
    }

    const scrollable = Math.max(0, target.scrollHeight - target.clientHeight);

    showScrollTop.value = target.scrollTop > 300;
    store.scrollProgress = scrollable > 0 ? Math.min(100, Math.max(0, (target.scrollTop / scrollable) * 100)) : 0;

    persistReadingPosition(Math.round(target.scrollTop));
};

const scrollCoalescer = createRafCoalescer(commitScroll);

const handleScroll = (event: Event): void => {
    pendingScrollTarget = event.target as HTMLElement;
    scrollCoalescer.schedule();
};

const scrollToTop = (): void => {
    const mediaViewport = document.getElementById('media-sync-viewport');

    if (mediaViewport) {
        mediaViewport.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
        document.getElementById('reader-viewport')?.scrollTo({ top: 0, behavior: 'smooth' });
    }
};

// ─── Keyboard shortcuts ──────────────────────────────────────────────────

const handleKeydown = (event: KeyboardEvent): void => {
    const action = getReaderShortcut(event, { rtl: true, authenticated: isAuthenticated.value });

    if (!action) {
        return;
    }

    switch (action) {
        case 'previous': {
            const target = store.prevNode;
            if (target) {
                store.navigate(target.id);
            }
            break;
        }
        case 'next': {
            const target = store.nextNode;
            if (target) {
                store.navigate(target.id);
            }
            break;
        }
        case 'toggle-fullscreen':
            store.toggleFullscreen();
            break;
        case 'toggle-toc':
            store.toggleToc();
            break;
        case 'toggle-search':
            if (isAuthenticated.value) {
                event.preventDefault();
                store.toggleSearch();
            }
            break;
        case 'toggle-settings':
            isSettingsOpen.value = !isSettingsOpen.value;
            break;
    }
};

onMounted(async () => {
    store.init(props);
    window.addEventListener('keydown', handleKeydown);

    const offset = Number(props.reading_position?.scroll_offset ?? 0);
    const savedSlug = props.reading_position?.node_slug ?? null;
    const appliesToActiveNode = !props.active_slug || !savedSlug || savedSlug === props.active_slug;

    if (isAuthenticated.value && appliesToActiveNode && Number.isFinite(offset) && offset > 0) {
        document.getElementById('reader-viewport')?.scrollTo({ top: offset });
    }

    await nextTick();
    await nextTick();
    flushPendingSeek();
});

onUnmounted(() => {
    window.removeEventListener('keydown', handleKeydown);

    if (positionTimer) {
        clearTimeout(positionTimer);
    }

    scrollCoalescer.cancel();
});

// Inertia keeps this page mounted between child navigations.
watch(
    () => props.active_child_id,
    (newId) => {
        store.activeChildId = newId;

        if (newId) {
            const node = store.hierarchy.find((entry) => entry.id === newId);

            if (node) {
                store.currentNode = { id: node.id, slug: node.slug, title: node.title };
            }
        }
    },
    { immediate: true },
);
</script>

<template>
    <Head :title="title" />

    <div
        :class="['flex h-screen flex-col transition-colors duration-300', themeClasses.bg, themeClasses.text]"
        dir="rtl"
    >
        <header
            :class="[
                'sticky top-0 z-30 flex h-14 items-center justify-between border-b px-4 backdrop-blur-md',
                themeClasses.bg,
                themeClasses.border,
            ]"
        >
            <div class="flex items-center gap-4">
                <Link
                    :href="`/${entity.entity_type}s/${entity.id}`"
                    class="rounded-full p-2 transition-colors hover:bg-black/5"
                    aria-label="العودة إلى صفحة المصدر"
                >
                    <svg
                        xmlns="http://www.w3.org/2000/svg"
                        class="h-6 w-6 rotate-180"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                    >
                        <path
                            stroke-linecap="round"
                            stroke-linejoin="round"
                            stroke-width="2"
                            d="M10 19l-7-7m0 0l7-7m-7 7h18"
                        />
                    </svg>
                </Link>
                <div class="overflow-hidden">
                    <h1 class="max-w-[200px] truncate text-lg font-bold sm:max-w-md">{{ entity.title }}</h1>
                    <div class="flex items-center gap-2">
                        <span
                            v-if="is_full_view"
                            class="rounded border border-amber-500/20 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-bold text-amber-600 uppercase"
                        >
                            كامل المحتوى
                        </span>
                        <p class="truncate text-xs opacity-60">
                            {{ is_full_view ? 'استعراض شامل' : store.currentNode?.title }}
                        </p>
                    </div>
                </div>
            </div>

            <div class="flex items-center gap-2">
                <button
                    v-if="isAuthenticated"
                    :class="[
                        'rounded-lg p-2 transition-colors',
                        store.isSearchOpen ? 'bg-blue-500 text-white' : 'hover:bg-black/5',
                    ]"
                    aria-label="البحث في الكيان"
                    :aria-pressed="store.isSearchOpen"
                    @click="store.toggleSearch()"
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
                            d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                        />
                    </svg>
                </button>

                <button
                    :class="[
                        'rounded-lg p-2 transition-colors',
                        store.isTocOpen ? 'bg-blue-500 text-white' : 'hover:bg-black/5',
                    ]"
                    aria-label="فتح الفهرس"
                    :aria-pressed="store.isTocOpen"
                    @click="store.toggleToc()"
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
                            d="M4 6h16M4 12h16M4 18h16"
                        />
                    </svg>
                </button>

                <button
                    class="rounded-lg p-2 transition-colors hover:bg-black/5"
                    aria-label="إعدادات القراءة"
                    @click="isSettingsOpen = true"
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
                            d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
                        />
                        <path
                            stroke-linecap="round"
                            stroke-linejoin="round"
                            stroke-width="2"
                            d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                        />
                    </svg>
                </button>

                <button
                    v-if="isMedia"
                    :class="[
                        'rounded-lg p-2 transition-colors',
                        !store.isMediaVisible ? 'bg-blue-500 text-white' : 'hover:bg-black/5',
                    ]"
                    title="وضع التركيز"
                    aria-label="وضع التركيز"
                    :aria-pressed="!store.isMediaVisible"
                    @click="store.toggleMedia()"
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
                            d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                        />
                        <path
                            stroke-linecap="round"
                            stroke-linejoin="round"
                            stroke-width="2"
                            d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                        />
                    </svg>
                </button>
            </div>

            <div class="pointer-events-auto absolute bottom-0 left-0 w-full translate-y-1/2 px-4">
                <ProgressBar :progress="store.scrollProgress" />
            </div>
        </header>

        <div class="relative flex flex-1 overflow-hidden">
            <aside v-if="store.isTocOpen" class="z-20 h-full w-80 flex-shrink-0 transition-all duration-300">
                <TableOfContents @close="store.toggleToc()" />
            </aside>

            <aside
                v-else-if="isAuthenticated && store.isSearchOpen"
                class="z-20 h-full w-80 flex-shrink-0 transition-all duration-300"
            >
                <SearchPanel @close="store.toggleSearch()" @select="handleSearchResult" />
            </aside>

            <main id="reader-viewport" class="relative flex-1 overflow-y-auto" @scroll="handleScroll">
                <MediaSync
                    v-if="isMedia"
                    :current-time="currentTime"
                    :hierarchy="hierarchy"
                    :active-slug="active_slug"
                    @seek="handleSeek"
                    @scroll="handleScroll"
                />

                <ContentView v-if="entity.entity_type === 'book'" :html="html_content" :font-size="store.fontSize" />

                <div v-if="entity.entity_type === 'manuscript'" class="flex flex-col gap-12 pb-20">
                    <div
                        v-for="sibling in siblings_content"
                        :id="`node-${sibling.slug}`"
                        :key="sibling.id"
                        class="min-h-screen border-b border-gray-100 last:border-0 dark:border-white/5"
                    >
                        <ContentView :html="sibling.html_content" :font-size="store.fontSize" />
                    </div>
                    <ContentView
                        v-if="siblings_content.length === 0"
                        :html="html_content"
                        :font-size="store.fontSize"
                    />
                </div>

                <div v-if="isMedia" v-show="store.isMediaVisible" class="px-6 pb-10">
                    <MediaPlayer
                        ref="playerRef"
                        embedded
                        :src="source.src"
                        :type="mediaType"
                        :title="entity.title"
                        :subtitle="entity.subtitle"
                        :copy-symbol="entity.copy_symbol"
                        :event-recordings="event_recordings"
                        :recording-id="entity.id"
                        :autoplay="autoplay"
                        @select-recording="selectRecording"
                        :segments="mediaSegments"
                        :can-manage-segments="false"
                        :duration-hint="entity.duration_ms !== null ? entity.duration_ms / 1000 : null"
                        @timeupdate="handleTimeUpdate"
                        @segment-change="handleSegmentNavigate"
                        @ready="flushPendingSeek"
                    />
                </div>

                <button
                    v-show="showScrollTop"
                    :class="[
                        'fixed bottom-20 left-6 z-40 rounded-full border border-black/10 p-3 shadow-xl transition-all duration-500 hover:scale-110',
                        themeClasses.bg,
                    ]"
                    aria-label="العودة إلى الأعلى"
                    @click="scrollToTop"
                >
                    <svg
                        xmlns="http://www.w3.org/2000/svg"
                        class="h-6 w-6 opacity-60"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                    >
                        <path
                            stroke-linecap="round"
                            stroke-linejoin="round"
                            stroke-width="2"
                            d="M5 10l7-7m0 0l7 7m-7-7v18"
                        />
                    </svg>
                </button>
            </main>
        </div>

        <ReadingControls :is-open="isSettingsOpen" @close="isSettingsOpen = false" />

        <footer
            :class="[
                'flex h-16 shrink-0 items-center justify-between border-t px-6',
                themeClasses.bg,
                themeClasses.border,
            ]"
        >
            <button
                :disabled="!store.prevNode"
                class="flex items-center gap-2 rounded-lg px-4 py-2 transition-all hover:bg-black/5 disabled:cursor-not-allowed disabled:opacity-30"
                @click="store.prevNode && store.navigate(store.prevNode.id)"
            >
                <svg
                    xmlns="http://www.w3.org/2000/svg"
                    class="h-5 w-5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                >
                    <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        stroke-width="2"
                        d="M14 5l7 7m0 0l-7 7m7-7H3"
                    />
                </svg>
                <span>السابق</span>
            </button>

            <div class="hidden items-center gap-4 text-sm opacity-60 sm:flex">
                <span>{{ Math.max(store.activeNodeIndex + 1, 0) }} من {{ store.activeList.length }}</span>
            </div>

            <button
                :disabled="!store.nextNode"
                class="flex items-center gap-2 rounded-lg px-4 py-2 transition-all hover:bg-black/5 disabled:cursor-not-allowed disabled:opacity-30"
                @click="store.nextNode && store.navigate(store.nextNode.id)"
            >
                <span>التالي</span>
                <svg
                    xmlns="http://www.w3.org/2000/svg"
                    class="h-5 w-5 rotate-180"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                >
                    <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        stroke-width="2"
                        d="M14 5l7 7m0 0l-7 7m7-7H3"
                    />
                </svg>
            </button>
        </footer>
    </div>
</template>
