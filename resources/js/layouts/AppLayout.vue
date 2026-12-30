<template>
    <div
        class="min-h-screen bg-gray-50 font-sans text-gray-900 transition-colors dark:bg-[#0a0a0a] dark:text-[#EDEDEC]"
        dir="rtl"
    >
        <Head :title="title" />

        <a
            href="#main-content"
            data-test="skip-link"
            class="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:right-3 focus:z-[100] focus:rounded-xl focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-emerald-700 focus:shadow-lg dark:focus:bg-zinc-900 dark:focus:text-emerald-300"
        >
            تخطَّ إلى المحتوى
        </a>

        <AppSidebar :is-open="isSidebarOpen" :is-mobile-open="isMobileOpen" @close-mobile="isMobileOpen = false" />

        <div
            v-if="isMobileOpen"
            data-test="sidebar-overlay"
            class="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden"
            @click="isMobileOpen = false"
        />

        <div
            :class="[
                'flex min-h-screen flex-col transition-[margin] duration-300 ease-out',
                isSidebarOpen ? 'lg:mr-64' : 'lg:mr-20',
            ]"
            :inert="isMobileOpen ? true : undefined"
        >
            <AppNavbar
                :title="title"
                :is-sidebar-open="isSidebarOpen"
                :is-mobile-open="isMobileOpen"
                @toggle-sidebar="toggleSidebar"
                @toggle-mobile-sidebar="isMobileOpen = !isMobileOpen"
            />

            <main id="main-content" tabindex="-1" class="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
                <div
                    class="app-surface rounded-2xl border border-[#e5e7eb] bg-[#ffffff] px-6 py-8 text-gray-900 shadow-sm dark:border-transparent dark:bg-transparent dark:text-[#EDEDEC] dark:shadow-none"
                >
                    <div
                        v-if="status"
                        role="status"
                        aria-live="polite"
                        class="mb-6 rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-5 py-3 text-sm text-emerald-300"
                    >
                        {{ status }}
                    </div>
                    <slot />
                </div>
            </main>
        </div>
    </div>
</template>

<script setup lang="ts">
import { Head, usePage } from '@inertiajs/vue3';
import { computed, ref } from 'vue';

import AppNavbar from './AppNavbar.vue';
import AppSidebar from './AppSidebar.vue';
import type { SharedPageProps } from './navigation';

defineProps<{ title: string }>();

const page = usePage<SharedPageProps>();
const status = computed(() => page.props.status);

function storedSidebarOpen(): boolean {
    if (typeof localStorage === 'undefined') {
        return true;
    }

    return localStorage.getItem('isSidebarOpen') !== 'false';
}

const isSidebarOpen = ref(storedSidebarOpen());
const isMobileOpen = ref(false);

function toggleSidebar(): void {
    isSidebarOpen.value = !isSidebarOpen.value;

    if (typeof localStorage !== 'undefined') {
        localStorage.setItem('isSidebarOpen', String(isSidebarOpen.value));
    }
}
</script>
