<script setup lang="ts">
// ─── Player header ──────────────────────────────────────────────────────
// Window controls, the centered title and the brand menu. Dragging starts
// from pointerdown on the bar; the embedded variant keeps only the title and
// the collapse toggle.

import { computed, ref } from 'vue';

import type { PlayerRecording } from '../../composables/playerRecordings';

import PlayerIcon from './PlayerIcon.vue';
import PlayerMenu from './PlayerMenu.vue';

const props = withDefaults(
    defineProps<{
        title?: string;
        subtitle?: string | null;
        isDocked?: boolean;
        isIntegrated?: boolean;
        isCollapsed?: boolean;
        sizeMode?: string;
        embedded?: boolean;
        formatLabel?: string | null;
        copySymbol?: string | null;
        recordings?: PlayerRecording[];
        activeRecordingId?: string | null;
    }>(),
    {
        title: '',
        subtitle: null,
        isDocked: false,
        isIntegrated: false,
        isCollapsed: false,
        sizeMode: 'standard',
        embedded: false,
        formatLabel: null,
        copySymbol: null,
        recordings: () => [],
        activeRecordingId: null,
    },
);

const emit = defineEmits<{
    'toggle-dock': [];
    'cycle-size': [];
    close: [];
    'start-drag': [event: PointerEvent];
    'toggle-collapse': [];
    'select-recording': [recording: PlayerRecording];
}>();

const headerTitle = computed(() => props.subtitle?.trim() || props.title);
const copySymbolLabel = computed(() => props.copySymbol?.trim() ?? '');
const recordingBadges = computed(() => props.recordings.filter((recording) => recording.copy_symbol.trim().length > 0));

const isMenuOpen = ref(false);
const toggleMenu = (): void => {
    isMenuOpen.value = !isMenuOpen.value;
};

const onPointerDown = (event: PointerEvent): void => {
    if (!props.embedded) {
        emit('start-drag', event);
    }
};

const sizeIcon = (): string => {
    if (props.sizeMode === 'mini') return 'minimize';
    if (props.sizeMode === 'theater') return 'stretch';
    if (props.sizeMode === 'full') return 'maximize';

    return 'square';
};
</script>

<template>
    <div
        dir="rtl"
        class="header relative z-[100] flex h-[30px] shrink-0 items-center justify-between border-b border-[#2a2a2a] bg-[#1f1f1f] px-2 shadow-md select-none"
        :class="embedded ? 'cursor-default' : 'cursor-grab'"
        @pointerdown="onPointerDown"
    >
        <!-- Window controls (hidden when embedded). -->
        <div v-if="!embedded" class="header-controls flex h-full items-center">
            <div
                class="win-btn close group flex h-full w-7 cursor-pointer items-center justify-center hover:bg-[#d00] hover:text-white"
                role="button"
                tabindex="0"
                aria-label="إغلاق المشغّل"
                title="Close"
                @click.stop="$emit('close')"
                @keydown.enter.prevent="$emit('close')"
                @keydown.space.prevent="$emit('close')"
            >
                <PlayerIcon name="x" class="h-3 w-3 text-[#aaaaaa] group-hover:text-white" />
            </div>

            <div
                class="win-btn flex h-full w-7 cursor-pointer items-center justify-center hover:bg-[#333]"
                role="button"
                tabindex="0"
                aria-label="تغيير حجم المشغّل"
                :title="
                    sizeMode === 'mini'
                        ? 'الحجم الصغير'
                        : sizeMode === 'standard'
                          ? 'الحجم القياسي'
                          : sizeMode === 'theater'
                            ? 'حجم المسرح'
                            : 'الملء الكامل'
                "
                @click.stop="$emit('cycle-size')"
                @keydown.enter.prevent="$emit('cycle-size')"
                @keydown.space.prevent="$emit('cycle-size')"
            >
                <PlayerIcon
                    :name="sizeIcon()"
                    class="h-3 w-3"
                    :class="sizeMode !== 'standard' ? 'text-yellow-500' : 'text-[#aaaaaa]'"
                />
            </div>

            <div
                class="win-btn flex h-full w-7 cursor-pointer items-center justify-center hover:bg-[#333]"
                role="button"
                tabindex="0"
                aria-label="تصغير المشغّل"
                :aria-pressed="isCollapsed"
                :title="isCollapsed ? 'توسيع' : 'تصغير'"
                @click.stop="$emit('toggle-collapse')"
                @keydown.enter.prevent="$emit('toggle-collapse')"
                @keydown.space.prevent="$emit('toggle-collapse')"
            >
                <PlayerIcon name="minus" class="h-3 w-3 text-[#aaaaaa]" />
            </div>

            <div
                class="win-btn flex h-full w-7 cursor-pointer items-center justify-center transition-colors hover:bg-[#333]"
                role="button"
                tabindex="0"
                aria-label="تثبيت أو تعويم المشغّل"
                :aria-pressed="isDocked || isIntegrated"
                :title="isDocked || isIntegrated ? 'إلغاء التثبيت (تعويم)' : 'تثبيت'"
                @click.stop="$emit('toggle-dock')"
                @keydown.enter.prevent="$emit('toggle-dock')"
                @keydown.space.prevent="$emit('toggle-dock')"
            >
                <PlayerIcon
                    :name="!isDocked && !isIntegrated ? 'pin-off' : 'pin'"
                    class="h-3 w-3"
                    :class="!isDocked && !isIntegrated ? 'text-[#aaaaaa]' : 'text-yellow-500'"
                />
            </div>
        </div>

        <!-- Embedded variant: collapse only. -->
        <button
            v-else
            type="button"
            class="flex h-full w-7 items-center justify-center text-[#aaaaaa] transition-colors hover:bg-[#333] hover:text-white"
            :aria-label="isCollapsed ? 'توسيع المشغّل' : 'تصغير المشغّل'"
            :aria-pressed="isCollapsed"
            @click.stop="$emit('toggle-collapse')"
        >
            <PlayerIcon :name="isCollapsed ? 'plus' : 'minus'" class="h-3 w-3" />
        </button>

        <!-- Centered title and copy symbol. -->
        <div
            class="pointer-events-none absolute top-1/2 left-1/2 flex h-full max-w-[40%] -translate-x-1/2 -translate-y-1/2 items-center justify-center gap-1.5 overflow-hidden select-none"
        >
            <div class="marquee-container flex min-w-0 items-center overflow-hidden whitespace-nowrap">
                <div class="track-title truncate text-[11px] font-medium text-[#aaaaaa]">{{ headerTitle }}</div>
            </div>
            <div
                v-if="recordingBadges.length > 0"
                class="copy-symbols pointer-events-auto flex min-w-0 max-w-[75%] shrink items-center gap-1 overflow-x-auto"
                @pointerdown.stop
            >
                <button
                    v-for="recording in recordingBadges"
                    :key="recording.id"
                    type="button"
                    class="recording-chip shrink-0 rounded border px-1.5 py-0.5 font-mono text-[9px] leading-none font-bold transition-colors"
                    :class="
                        recording.id === activeRecordingId
                            ? 'border-yellow-400 bg-yellow-500/25 text-yellow-200'
                            : 'border-yellow-500/25 bg-yellow-500/5 text-yellow-400 hover:bg-yellow-500/15'
                    "
                    :aria-pressed="recording.id === activeRecordingId"
                    :aria-label="`تشغيل النسخة ${recording.copy_symbol}`"
                    :title="recording.subtitle?.trim() || recording.title"
                    dir="auto"
                    @click.stop="$emit('select-recording', recording)"
                >
                    {{ recording.copy_symbol }}
                </button>
            </div>
            <span
                v-else-if="copySymbolLabel"
                class="copy-symbol shrink-0 rounded border border-yellow-500/30 bg-yellow-500/10 px-1.5 py-0.5 font-mono text-[9px] leading-none font-bold text-yellow-400"
                dir="auto"
            >
                {{ copySymbolLabel }}
            </span>
        </div>

        <!-- Brand (hidden when embedded). -->
        <div v-if="!embedded" class="relative flex items-center" dir="ltr">
            <div
                class="pot-logo ml-2 flex cursor-pointer items-center gap-1 rounded px-2 py-1 text-[11px] font-bold text-[#aaa] transition-all hover:bg-white/5 hover:text-white active:scale-95"
                role="button"
                tabindex="0"
                aria-label="قائمة المشغّل"
                aria-haspopup="menu"
                :aria-expanded="isMenuOpen"
                :class="{ 'bg-white/10 text-white shadow-[0_0_10px_rgba(255,255,255,0.1)]': isMenuOpen }"
                @click.stop="toggleMenu"
                @keydown.enter.prevent="toggleMenu"
                @keydown.space.prevent="toggleMenu"
            >
                EntPlayer
                <PlayerIcon
                    name="chevron-down"
                    class="h-3 w-3 transition-transform duration-300"
                    :class="{ 'rotate-180': isMenuOpen }"
                />
            </div>

            <PlayerMenu :is-open="isMenuOpen" @close="isMenuOpen = false" @show-shortcuts="isMenuOpen = false" />

            <span v-if="formatLabel" class="mx-2 text-[11px] font-bold text-yellow-500 uppercase opacity-80">
                {{ formatLabel }}
            </span>
        </div>
    </div>
</template>

<style scoped>
[role='button']:focus-visible {
    outline: 2px solid #eab308;
    outline-offset: -2px;
}

.track-title {
    min-width: 0;
}

.copy-symbols {
    scrollbar-width: none;
}

.copy-symbols::-webkit-scrollbar {
    display: none;
}
</style>
