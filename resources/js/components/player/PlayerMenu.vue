<script setup lang="ts">
// ─── Player menu ─────────────────────────────────────────────────────────
// The brand dropdown: reset the window layout and show shortcuts/help.

import { useMediaStore } from '../../composables/mediaStore';
import PlayerIcon from './PlayerIcon.vue';

defineProps<{ isOpen: boolean }>();

const emit = defineEmits<{ close: []; 'show-shortcuts': [] }>();

const store = useMediaStore();

const handleReset = (): void => {
    store.resetLayout();
    emit('close');
};
</script>

<template>
    <div v-if="isOpen" class="player-menu-container absolute top-[30px] left-0 z-[200]">
        <div class="fixed inset-0 z-[-1]" aria-hidden="true" @click="$emit('close')"></div>

        <div
            class="menu-card min-w-[200px] overflow-hidden rounded-lg border border-white/5 bg-[#1a1a1a] py-2 shadow-2xl"
            role="menu"
            aria-label="قائمة المشغّل"
        >
            <div
                class="flex items-center gap-2 px-3 py-1.5 text-[10px] font-bold tracking-wider text-gray-500 uppercase"
            >
                <PlayerIcon name="monitor" class="h-3 w-3" /> أدوات التحكم
            </div>

            <button type="button" class="menu-item transition-all active:scale-95" role="menuitem" @click="handleReset">
                <PlayerIcon name="rotate" class="h-3.5 w-3.5 text-yellow-500" />
                <span class="flex-1 text-right">إعادة ضبط الموضع</span>
            </button>

            <div class="mx-2 my-1 h-px bg-white/5"></div>
            <div
                class="flex items-center gap-2 px-3 py-1.5 text-[10px] font-bold tracking-wider text-gray-500 uppercase"
            >
                <PlayerIcon name="layers" class="h-3 w-3" /> المساعدة والمعلومات
            </div>

            <button type="button" class="menu-item transition-all" role="menuitem" @click="$emit('show-shortcuts')">
                <PlayerIcon name="keyboard" class="h-3.5 w-3.5 text-blue-400" />
                <span class="flex-1 text-right">دليل الاختصارات</span>
            </button>

            <div class="menu-item group cursor-default">
                <PlayerIcon name="info" class="h-3.5 w-3.5 text-emerald-400" />
                <span class="flex-1 text-right">EntPlayer v2.1</span>
                <span class="text-[9px] text-emerald-500/50">نشط</span>
            </div>
        </div>
    </div>
</template>

<style scoped>
.player-menu-container {
    animation: menu-slide 0.2s cubic-bezier(0.16, 1, 0.3, 1);
    transform-origin: top left;
}

@keyframes menu-slide {
    from {
        opacity: 0;
        transform: translateY(-10px) scale(0.95);
    }
    to {
        opacity: 1;
        transform: translateY(0) scale(1);
    }
}

.menu-card {
    box-shadow:
        0 20px 25px -5px rgba(0, 0, 0, 0.5),
        0 10px 10px -5px rgba(0, 0, 0, 0.4);
}

.menu-item {
    display: flex;
    width: 100%;
    cursor: pointer;
    align-items: center;
    gap: 10px;
    border: none;
    background: transparent;
    padding: 8px 12px;
    text-align: right;
    font-size: 11px;
    color: #ccc;
}

.menu-item:hover {
    background: rgba(255, 255, 255, 0.05);
    color: white;
}
</style>
