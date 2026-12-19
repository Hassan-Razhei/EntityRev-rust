<template>
    <div v-if="user" ref="menuRoot" class="relative">
        <button
            ref="triggerRef"
            type="button"
            data-test="user-menu-trigger"
            class="flex items-center gap-2 rounded-full border border-gray-200 bg-gray-100 p-0.5 transition hover:bg-gray-200 md:pl-2 dark:border-white/10 dark:bg-white/5 dark:hover:bg-white/10"
            :title="`الملف الشخصي: ${user.name}`"
            :aria-label="`قائمة المستخدم: ${user.name}`"
            aria-haspopup="menu"
            :aria-expanded="isUserMenuOpen"
            aria-controls="user-menu-dropdown"
            @click="isUserMenuOpen = !isUserMenuOpen"
        >
            <span class="hidden text-right leading-tight md:block">
                <span class="block max-w-[120px] truncate text-[11px] font-extrabold text-gray-900 dark:text-white">
                    {{ user.name }}
                </span>
                <span class="block max-w-[120px] truncate text-[10px] text-gray-500 dark:text-zinc-500">
                    {{ roleLabel }}
                </span>
            </span>
            <span
                class="flex h-8 w-8 items-center justify-center rounded-full bg-linear-to-br from-zinc-700 to-zinc-900 text-xs font-black text-white"
                aria-hidden="true"
            >
                {{ userInitial }}
            </span>
        </button>

        <div
            v-if="isUserMenuOpen"
            id="user-menu-dropdown"
            data-test="user-menu"
            role="menu"
            class="absolute left-0 top-[calc(100%+8px)] z-50 w-60 overflow-hidden rounded-2xl border border-gray-200 bg-white p-2 shadow-2xl backdrop-blur-xl dark:border-white/10 dark:bg-[#121215]"
        >
            <div class="border-b border-gray-100 px-3 pb-2.5 pt-1.5 dark:border-white/5">
                <p class="truncate text-sm font-extrabold text-gray-900 dark:text-white">{{ user.name }}</p>
                <p v-if="user.email" class="mt-0.5 truncate text-[11px] text-gray-500 dark:text-zinc-500" dir="ltr">
                    {{ user.email }}
                </p>
                <span
                    class="mt-2 inline-block rounded-full border px-2 py-0.5 text-[10px] font-bold"
                    :class="
                        user.role === 'super_admin'
                            ? 'border-red-500/30 bg-red-500/10 text-red-500 dark:text-red-400'
                            : 'border-gray-200 bg-gray-50 text-gray-600 dark:border-white/10 dark:bg-white/5 dark:text-zinc-300'
                    "
                >
                    {{ roleLabel }}
                </span>
            </div>

            <Link
                href="/dashboard"
                role="menuitem"
                class="mt-1 flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold text-gray-600 transition hover:bg-gray-100 hover:text-gray-900 dark:text-zinc-400 dark:hover:bg-white/5 dark:hover:text-white"
                @click="closeMenu"
            >
                <svg
                    class="h-3.5 w-3.5"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                >
                    <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6"
                    />
                </svg>
                لوحة التحكم الرئيسية
            </Link>

            <Link
                href="/logout"
                method="post"
                as="button"
                role="menuitem"
                class="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-right text-xs font-bold text-red-500 transition hover:bg-red-500/10 dark:text-red-400"
                @click="closeMenu"
            >
                <svg
                    class="h-3.5 w-3.5"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                >
                    <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
                    />
                </svg>
                تسجيل الخروج
            </Link>
        </div>
    </div>
</template>

<script setup lang="ts">
import { Link, usePage } from '@inertiajs/vue3';
import { computed, onMounted, onUnmounted, ref } from 'vue';

import type { SharedPageProps } from './navigation';

const page = usePage<SharedPageProps>();
const user = computed(() => page.props.auth?.user ?? null);
const roleLabel = computed(() => user.value?.role_label || user.value?.role || 'مستخدم');
const userInitial = computed(() => user.value?.name?.trim().charAt(0) || '؟');

const isUserMenuOpen = ref(false);
const menuRoot = ref<HTMLElement | null>(null);
const triggerRef = ref<HTMLButtonElement | null>(null);

function closeMenu(): void {
    isUserMenuOpen.value = false;
}

function handleDocumentClick(event: MouseEvent): void {
    if (!isUserMenuOpen.value) {
        return;
    }

    if (menuRoot.value && !menuRoot.value.contains(event.target as Node)) {
        closeMenu();
    }
}

function handleKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && isUserMenuOpen.value) {
        closeMenu();
        triggerRef.value?.focus();
    }
}

onMounted(() => {
    document.addEventListener('click', handleDocumentClick);
    document.addEventListener('keydown', handleKeydown);
});

onUnmounted(() => {
    document.removeEventListener('click', handleDocumentClick);
    document.removeEventListener('keydown', handleKeydown);
});
</script>
