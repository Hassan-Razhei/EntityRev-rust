<template>
    <header
        class="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-gray-200 bg-white/90 px-3 backdrop-blur-xl transition-colors sm:px-5 dark:border-white/10 dark:bg-[#0a0a0a]/85"
    >
        <div class="flex min-w-0 items-center gap-2 sm:gap-3">
            <button
                type="button"
                data-test="mobile-menu-toggle"
                class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-gray-200 bg-gray-100 text-gray-500 transition hover:bg-gray-200 hover:text-gray-900 lg:hidden dark:border-white/10 dark:bg-white/5 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-white"
                :title="isMobileOpen ? 'إغلاق القائمة الجانبية' : 'فتح القائمة الجانبية'"
                :aria-label="isMobileOpen ? 'إغلاق القائمة الجانبية' : 'فتح القائمة الجانبية'"
                :aria-expanded="isMobileOpen"
                aria-controls="appSidebar"
                @click="emit('toggleMobileSidebar')"
            >
                <svg
                    class="h-[18px] w-[18px]"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                >
                    <path stroke-linecap="round" stroke-linejoin="round" d="M4 6h16M4 12h16m-7 6h7" />
                </svg>
            </button>

            <button
                type="button"
                data-test="sidebar-toggle"
                class="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-gray-200 bg-gray-100 text-gray-500 transition hover:bg-gray-200 hover:text-gray-900 lg:flex dark:border-white/10 dark:bg-white/5 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-white"
                :title="isSidebarOpen ? 'طي القائمة الجانبية' : 'توسيع القائمة الجانبية'"
                :aria-label="isSidebarOpen ? 'طي القائمة الجانبية' : 'توسيع القائمة الجانبية'"
                :aria-expanded="isSidebarOpen"
                aria-controls="appSidebar"
                @click="emit('toggleSidebar')"
            >
                <svg
                    class="h-[18px] w-[18px]"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                >
                    <path stroke-linecap="round" stroke-linejoin="round" d="M4 6h16M4 12h16m-7 6h7" />
                </svg>
            </button>

            <button
                type="button"
                data-test="back-button"
                class="flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-gray-200 bg-gray-100 px-2.5 text-gray-500 transition hover:bg-gray-200 hover:text-gray-900 focus-visible:ring-2 focus-visible:ring-emerald-500/40 focus-visible:outline-none dark:border-white/10 dark:bg-white/5 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-white"
                title="رجوع"
                aria-label="رجوع"
                @click="goBack"
            >
                <svg
                    class="h-4 w-4"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                >
                    <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7" />
                </svg>
                <span class="hidden text-[11px] font-extrabold sm:inline">رجوع</span>
            </button>

            <nav
                class="hidden min-w-0 items-center gap-1.5 text-xs font-bold text-gray-400 sm:flex dark:text-zinc-500"
                aria-label="مسار الصفحة"
            >
                <Link
                    href="/dashboard"
                    class="hidden rounded-lg px-1.5 py-1 transition hover:bg-gray-100 hover:text-gray-900 lg:block dark:hover:bg-white/5 dark:hover:text-zinc-200"
                >
                    الرئيسية
                </Link>
                <svg
                    class="hidden h-3 w-3 shrink-0 rotate-180 lg:block"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                >
                    <path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7" />
                </svg>
                <span class="truncate text-gray-900 dark:text-white">{{ title }}</span>
            </nav>
        </div>

        <div class="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <GlobalSearch />
            <ThemeToggle />
            <UserMenu />
        </div>
    </header>
</template>

<script setup lang="ts">
import { Link, router } from '@inertiajs/vue3';

import GlobalSearch from './GlobalSearch.vue';
import ThemeToggle from './ThemeToggle.vue';
import UserMenu from './UserMenu.vue';

defineProps<{
    title: string;
    isSidebarOpen: boolean;
    isMobileOpen: boolean;
}>();

const emit = defineEmits<{
    toggleSidebar: [];
    toggleMobileSidebar: [];
}>();

function cockpitReturnTarget(): string | null {
    if (typeof window === 'undefined') {
        return null;
    }

    const target = new URLSearchParams(window.location.search).get('return_to');

    if (!target || target.length > 2048 || !target.startsWith('/superadmin/dashboard')) {
        return null;
    }

    const next = target.charAt('/superadmin/dashboard'.length);

    return next === '' || next === '?' || next === '#' ? target : null;
}

function goBack(): void {
    const target = cockpitReturnTarget();

    if (target) {
        router.visit(target, { replace: true });
        return;
    }

    if (typeof window !== 'undefined' && window.history.length > 1) {
        window.history.back();
        return;
    }

    router.visit('/dashboard');
}
</script>
