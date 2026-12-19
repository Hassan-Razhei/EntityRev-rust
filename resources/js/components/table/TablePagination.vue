<script setup lang="ts">
import { computed, ref, watch } from 'vue';

import type { PageMeta } from '../../composables/useAdminCockpit';

const props = defineProps<{ meta: PageMeta }>();

const emit = defineEmits<{ 'update:page': [page: number] }>();

type PageItem = number | 'gap';

const lastPage = computed(() => Math.max(1, props.meta.last_page));
const currentPage = computed(() => Math.min(Math.max(1, props.meta.current_page), lastPage.value));
const canGoPrevious = computed(() => currentPage.value > 1);
const canGoNext = computed(() => currentPage.value < lastPage.value);
const canJump = computed(() => props.meta.total > 0 && lastPage.value > 1);

const jumpInput = ref(String(currentPage.value));

// Navigation (local or server-driven) changes the open page: never leave a
// previously typed page number behind.
watch([() => props.meta.current_page, () => props.meta.last_page], () => {
    jumpInput.value = String(currentPage.value);
});

/** First page, the current page ± 1 and the last page, with gaps between. */
const pageItems = computed<PageItem[]>(() => {
    const last = lastPage.value;
    const current = currentPage.value;

    if (last <= 7) return Array.from({ length: last }, (_, index) => index + 1);

    const items: PageItem[] = [1];
    const start = Math.max(2, current - 1);
    const end = Math.min(last - 1, current + 1);

    if (start > 2) items.push('gap');
    for (let page = start; page <= end; page += 1) items.push(page);
    if (end < last - 1) items.push('gap');
    items.push(last);

    return items;
});

function goToPage(page: number): void {
    if (page < 1 || page > lastPage.value || page === currentPage.value) return;
    emit('update:page', page);
}

function parseJumpPage(raw: string): number | null {
    const trimmed = raw.trim();
    if (!/^[+-]?\d+$/.test(trimmed)) return null;

    const page = Number(trimmed);

    return Number.isFinite(page) ? page : null;
}

function onJumpInput(event: Event): void {
    jumpInput.value = (event.target as HTMLInputElement).value;
}

function submitJump(): void {
    if (!canJump.value) return;

    const parsed = parseJumpPage(jumpInput.value);
    if (parsed === null) return;

    const target = Math.min(Math.max(1, parsed), lastPage.value);
    jumpInput.value = String(target);
    goToPage(target);
}
</script>

<template>
    <nav
        class="flex flex-wrap items-center justify-between gap-3 text-[11px] font-bold text-zinc-500"
        aria-label="ترقيم الصفحات"
    >
        <p aria-live="polite">
            <template v-if="meta.total > 0">
                عرض <span class="tabular-nums text-zinc-300">{{ meta.from ?? 0 }}</span>–
                <span class="tabular-nums text-zinc-300">{{ meta.to ?? 0 }}</span> من
                <span class="tabular-nums text-zinc-300">{{ meta.total.toLocaleString() }}</span>
            </template>
            <template v-else>لا توجد نتائج لعرضها</template>
        </p>

        <div class="flex flex-wrap items-center gap-1.5">
            <p class="px-1 tabular-nums">الصفحة {{ currentPage }} / {{ lastPage }}</p>

            <button
                type="button"
                class="rounded-lg border border-white/10 px-3 py-1.5 text-zinc-400 transition hover:border-white/25 hover:text-white focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-40"
                :disabled="!canGoPrevious"
                @click="goToPage(currentPage - 1)"
            >
                السابق
            </button>

            <template v-for="(item, index) in pageItems" :key="index">
                <span v-if="item === 'gap'" class="px-1 text-zinc-600" aria-hidden="true">…</span>
                <button
                    v-else
                    type="button"
                    class="min-w-7 rounded-lg border px-2 py-1.5 tabular-nums transition focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none"
                    :class="
                        item === currentPage
                            ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                            : 'border-white/10 text-zinc-400 hover:border-white/25 hover:text-white'
                    "
                    :aria-current="item === currentPage ? 'page' : undefined"
                    @click="goToPage(item)"
                >
                    {{ item }}
                </button>
            </template>

            <button
                type="button"
                class="rounded-lg border border-white/10 px-3 py-1.5 text-zinc-400 transition hover:border-white/25 hover:text-white focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-40"
                :disabled="!canGoNext"
                @click="goToPage(currentPage + 1)"
            >
                التالي
            </button>

            <div v-if="canJump" class="flex items-center gap-1.5 border-s border-white/10 ps-2.5">
                <label class="flex items-center gap-1.5">
                    <span>الانتقال إلى صفحة</span>
                    <input
                        :value="jumpInput"
                        type="number"
                        min="1"
                        :max="lastPage"
                        step="1"
                        inputmode="numeric"
                        aria-label="الانتقال إلى صفحة"
                        class="w-14 rounded-lg border border-white/10 bg-[var(--cockpit-surface)] px-2 py-1.5 text-center text-[11px] font-bold tabular-nums text-zinc-200 transition placeholder:text-zinc-600 focus:border-emerald-500/40 focus-visible:ring-2 focus-visible:ring-emerald-500/30 focus-visible:outline-none"
                        @input="onJumpInput"
                        @keydown.enter.prevent="submitJump"
                    />
                </label>
                <button
                    type="button"
                    class="rounded-lg border border-white/10 px-2.5 py-1.5 text-zinc-400 transition hover:border-white/25 hover:text-white focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none"
                    @click="submitJump"
                >
                    انتقال
                </button>
            </div>
        </div>
    </nav>
</template>
