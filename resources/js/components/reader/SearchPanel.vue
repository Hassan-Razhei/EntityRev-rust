<script setup lang="ts">
import { onUnmounted, ref, watch } from 'vue';

import { useReaderStore, type ReaderSearchResult } from '../../composables/readerStore';
import { highlightSnippet } from '../../composables/readerSearch';
import { useTheme } from '../../composables/readerTheme';
import { requestJson } from '../../composables/studioApi';

const emit = defineEmits<{ close: []; select: [result: ReaderSearchResult] }>();

const store = useReaderStore();
const { currentThemeClasses: themeClasses } = useTheme();

const searchQuery = ref('');
const results = ref<ReaderSearchResult[]>([]);
const isSearching = ref(false);
const hasSearched = ref(false);
let requestSequence = 0;
let searchTimeout: ReturnType<typeof setTimeout> | null = null;

const handleSearch = async (): Promise<void> => {
    const query = searchQuery.value.trim();

    if (!query || !store.type || !store.entity) {
        results.value = [];
        store.setSearchResults([]);
        return;
    }

    const requestId = ++requestSequence;
    isSearching.value = true;
    hasSearched.value = true;

    try {
        const data = await requestJson<{ results?: ReaderSearchResult[] }>(
            `/reader/${encodeURIComponent(store.type)}/${encodeURIComponent(store.entity.slug)}/search?q=${encodeURIComponent(query)}`,
        );

        if (requestId !== requestSequence) {
            return;
        }

        const nextResults = Array.isArray(data?.results) ? data.results : [];
        results.value = nextResults;
        store.setSearchResults(nextResults);
    } catch (error) {
        if (requestId !== requestSequence) {
            return;
        }

        console.error('Search failed:', error);
        results.value = [];
        store.setSearchResults([]);
    } finally {
        if (requestId === requestSequence) {
            isSearching.value = false;
        }
    }
};

watch(searchQuery, () => {
    if (searchTimeout) {
        clearTimeout(searchTimeout);
    }

    searchTimeout = setTimeout(handleSearch, 500);
});

onUnmounted(() => {
    if (searchTimeout) {
        clearTimeout(searchTimeout);
    }

    requestSequence++;
});

const isActive = (result: ReaderSearchResult): boolean => result.id === store.activeChildId;

const formatTimestamp = (timestamp: number): string => {
    const minutes = Math.floor(timestamp / 60);
    const seconds = Math.floor(timestamp % 60);

    return `${minutes}:${String(seconds).padStart(2, '0')}`;
};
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
                <h3 class="text-xl font-bold italic tracking-tight">البحث في الكيان</h3>
                <button
                    class="rounded-full p-2 transition-colors hover:bg-black/5"
                    aria-label="إغلاق البحث"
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

            <div class="group relative">
                <input
                    v-model="searchQuery"
                    type="text"
                    placeholder="ابحث عن نص أو عنوان..."
                    aria-label="البحث في الكيان"
                    class="w-full rounded-2xl border-transparent bg-black/5 py-3 pr-10 pl-4 text-sm transition-all focus:bg-white focus:ring-2 focus:ring-blue-500/20"
                    autofocus
                />
                <div class="absolute top-1/2 right-4 -translate-y-1/2">
                    <svg
                        v-if="!isSearching"
                        class="h-5 w-5 text-slate-400 transition-colors group-focus-within:text-blue-500"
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
                    <svg
                        v-else
                        class="h-5 w-5 animate-spin text-blue-500"
                        xmlns="http://www.w3.org/2000/svg"
                        fill="none"
                        viewBox="0 0 24 24"
                    >
                        <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
                        <path
                            class="opacity-75"
                            fill="currentColor"
                            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                        />
                    </svg>
                </div>
            </div>
        </div>

        <div class="flex-1 overflow-y-auto p-4">
            <div v-if="results.length > 0" class="space-y-3">
                <button
                    v-for="result in results"
                    :id="`search-result-${result.id}`"
                    :key="result.id"
                    :class="[
                        'group relative my-1 w-full items-center border p-4 text-right transition-all duration-300',
                        isActive(result)
                            ? 'scale-[1.02] rounded-2xl border-transparent bg-blue-500 text-white shadow-xl shadow-blue-500/30'
                            : 'rounded-2xl border-transparent bg-black/5 hover:border-blue-500/20 hover:bg-black/10',
                    ]"
                    @click="emit('select', result)"
                >
                    <div class="mb-2 flex items-center justify-between">
                        <span
                            :class="[
                                'text-[10px] font-black tracking-widest uppercase',
                                isActive(result) ? 'text-white' : 'text-blue-500',
                            ]"
                        >
                            {{ result.title }}
                        </span>
                        <div class="flex items-center gap-2">
                            <span
                                v-if="result.timestamp"
                                :class="[
                                    'rounded-md px-1.5 py-0.5 font-mono text-[10px] transition-opacity',
                                    isActive(result)
                                        ? 'bg-white/20 text-white'
                                        : 'bg-black/5 opacity-40 group-hover:opacity-100',
                                ]"
                            >
                                🕒 {{ formatTimestamp(result.timestamp) }}
                            </span>
                            <span
                                v-if="result.page"
                                :class="[
                                    'rounded-md px-1.5 py-0.5 text-[10px] font-bold transition-opacity',
                                    isActive(result)
                                        ? 'bg-white/20 text-white'
                                        : 'bg-black/5 opacity-40 group-hover:opacity-100',
                                ]"
                            >
                                📄 صفحة {{ result.page }}
                            </span>
                        </div>
                    </div>
                    <p
                        :class="[
                            'line-clamp-3 text-xs leading-relaxed',
                            isActive(result) ? 'opacity-90' : 'opacity-70',
                        ]"
                        v-html="
                            highlightSnippet(
                                result.snippet,
                                searchQuery,
                                isActive(result) ? 'bg-white/30 text-white' : 'bg-blue-500/20 text-blue-700',
                            )
                        "
                    />
                </button>
            </div>

            <div
                v-else-if="hasSearched && !isSearching"
                class="flex flex-col items-center justify-center py-20 opacity-20"
            >
                <svg
                    xmlns="http://www.w3.org/2000/svg"
                    class="mb-4 h-16 w-16"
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
                <p class="font-bold italic">لم يتم العثور على نتائج لـ "{{ searchQuery }}"</p>
            </div>

            <div v-else-if="!hasSearched" class="flex flex-col items-center justify-center py-20 opacity-10">
                <svg
                    xmlns="http://www.w3.org/2000/svg"
                    class="mb-4 h-24 w-24"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                >
                    <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        stroke-width="2"
                        d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"
                    />
                </svg>
                <p class="text-sm font-bold italic">
                    ابدأ البحث في محتوى
                    {{ store.type === 'book' ? 'الكتاب' : store.type === 'video' ? 'الفيديو' : 'الكيان' }}
                </p>
            </div>
        </div>

        <div v-if="results.length > 0" :class="['border-t p-4 text-center', themeClasses.border]">
            <p class="text-[10px] font-black tracking-widest uppercase opacity-30">
                تم العثور على {{ results.length }} نتيجة
            </p>
        </div>
    </div>
</template>
