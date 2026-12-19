<template>
    <header
        class="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-[var(--cockpit-surface-glass)] px-3 backdrop-blur-xl sm:px-5"
    >
        <div class="flex min-w-0 items-center gap-2 sm:gap-3">
            <button
                type="button"
                class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.03] text-zinc-400 transition hover:bg-white/10 hover:text-white"
                :title="isSidebarCollapsed ? 'توسيع القائمة الجانبية' : 'طي القائمة الجانبية'"
                :aria-label="isSidebarCollapsed ? 'توسيع القائمة الجانبية' : 'طي القائمة الجانبية'"
                :aria-expanded="!isSidebarCollapsed"
                aria-controls="adminCockpitSidebar"
                @click="emit('toggleSidebar')"
            >
                <svg class="h-[18px] w-[18px]" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M4 6h16M4 12h16m-7 6h7" />
                </svg>
            </button>

            <nav class="flex min-w-0 items-center gap-1.5 text-xs font-bold text-zinc-500">
                <button
                    type="button"
                    class="hidden rounded-lg px-1.5 py-1 transition hover:bg-white/5 hover:text-zinc-200 sm:block"
                    title="نظرة عامة على النظام"
                    @click="emit('loadView', 'stats')"
                >
                    الرئيسية
                </button>
                <svg
                    class="hidden h-3 w-3 shrink-0 opacity-70 sm:block"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    viewBox="0 0 24 24"
                >
                    <path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7" />
                </svg>
                <span class="hidden truncate text-zinc-400 sm:block">{{ currentGroupTitle }}</span>
                <svg
                    class="hidden h-3 w-3 shrink-0 opacity-70 sm:block"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    viewBox="0 0 24 24"
                >
                    <path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7" />
                </svg>
                <span class="truncate text-white">{{ currentViewTitle }}</span>
            </nav>
        </div>

        <div class="flex shrink-0 items-center gap-2">
            <!-- Quick search over the shared cockpit query string -->
            <div
                class="hidden items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5 text-zinc-400 transition focus-within:border-white/20 sm:flex"
            >
                <svg
                    class="h-3.5 w-3.5 shrink-0"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    viewBox="0 0 24 24"
                >
                    <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                    />
                </svg>
                <input
                    v-model="searchTerm"
                    type="search"
                    class="w-24 bg-transparent text-xs text-white placeholder-zinc-500 outline-none md:w-40"
                    placeholder="بحث سريع..."
                    @keydown.enter="submitSearch"
                />
            </div>

            <button
                type="button"
                class="group flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/[0.03] text-zinc-400 transition hover:bg-white/10 hover:text-white"
                title="تحديث البيانات"
                aria-label="تحديث البيانات"
                @click="emit('refresh')"
            >
                <svg
                    class="h-[18px] w-[18px] transition-transform duration-500 group-hover:rotate-180"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                >
                    <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                    />
                </svg>
            </button>

            <ThemeToggle />

            <!-- User menu -->
            <div ref="userMenuRef" class="relative">
                <button
                    ref="userMenuButtonRef"
                    type="button"
                    class="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] p-0.5 pl-2 transition hover:bg-white/10"
                    title="الملف الشخصي وحساب المستخدم"
                    :aria-label="`قائمة المستخدم: ${user?.name ?? 'زائر'}`"
                    aria-haspopup="menu"
                    :aria-expanded="isUserMenuOpen"
                    aria-controls="admin-user-menu"
                    @click="isUserMenuOpen = !isUserMenuOpen"
                >
                    <span class="hidden text-right leading-tight xl:block">
                        <span class="block max-w-[120px] truncate text-[11px] font-extrabold text-white">
                            {{ user?.name ?? 'زائر' }}
                        </span>
                        <span class="block max-w-[120px] truncate text-[10px] text-zinc-500">
                            {{ user?.role_label ?? 'بدون دور' }}
                        </span>
                    </span>
                    <span
                        class="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-zinc-700 to-zinc-800 text-xs font-black text-white"
                    >
                        {{ userInitial }}
                    </span>
                </button>

                <div
                    v-if="isUserMenuOpen"
                    id="admin-user-menu"
                    role="menu"
                    class="absolute left-0 top-[calc(100%+8px)] w-60 overflow-hidden rounded-2xl border border-white/10 bg-[var(--cockpit-popover)] p-2 shadow-2xl shadow-black/60"
                >
                    <div class="border-b border-white/10 px-3 pb-2.5 pt-1.5">
                        <p class="truncate text-sm font-extrabold text-white">{{ user?.name ?? 'زائر' }}</p>
                        <p v-if="user?.email" class="mt-0.5 truncate text-[11px] text-zinc-500" dir="ltr">
                            {{ user.email }}
                        </p>
                        <span
                            class="mt-2 inline-block rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-bold text-zinc-300"
                        >
                            {{ user?.role_label ?? 'بدون دور' }}
                        </span>
                    </div>

                    <Link
                        href="/dashboard"
                        role="menuitem"
                        class="mt-1 flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold text-zinc-400 transition hover:bg-white/5 hover:text-white"
                        @click="isUserMenuOpen = false"
                    >
                        <svg class="h-3.5 w-3.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                            <path
                                stroke-linecap="round"
                                stroke-linejoin="round"
                                d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6"
                            />
                        </svg>
                        لوحة التحكم الرئيسية
                    </Link>

                    <button
                        type="button"
                        role="menuitem"
                        class="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold text-red-400 transition hover:bg-red-500/10 hover:text-red-300"
                        @click="logout"
                    >
                        <svg class="h-3.5 w-3.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                            <path
                                stroke-linecap="round"
                                stroke-linejoin="round"
                                d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
                            />
                        </svg>
                        تسجيل الخروج
                    </button>
                </div>
            </div>
        </div>
    </header>
</template>

<script setup lang="ts">
import { Link, router, usePage } from '@inertiajs/vue3';
import { computed, onMounted, onUnmounted, ref } from 'vue';

import type { ViewKey } from '../../composables/useAdminCockpit';
import ThemeToggle from '../../layouts/ThemeToggle.vue';

defineProps<{
    currentGroupTitle: string;
    currentViewTitle: string;
    isSidebarCollapsed: boolean;
}>();

const emit = defineEmits<{
    toggleSidebar: [];
    loadView: [viewKey: ViewKey];
    search: [term: string];
    refresh: [];
}>();

interface SharedUser {
    id: string;
    name: string;
    email: string;
    role: string;
    role_label: string;
    badge_color: string;
    is_active: boolean;
}

interface SharedProps {
    [key: string]: unknown;
    auth?: { user?: SharedUser | null };
}

const page = usePage<SharedProps>();
const user = computed(() => page.props.auth?.user ?? null);
const userInitial = computed(() => user.value?.name?.trim().charAt(0) || '؟');

const searchTerm = ref('');
const isUserMenuOpen = ref(false);
const userMenuRef = ref<HTMLElement | null>(null);
const userMenuButtonRef = ref<HTMLButtonElement | null>(null);

function submitSearch(): void {
    emit('search', searchTerm.value.trim());
}

function logout(): void {
    isUserMenuOpen.value = false;
    router.post('/logout');
}

function closeMenu(): void {
    isUserMenuOpen.value = false;
}

function handleDocumentClick(event: MouseEvent): void {
    if (userMenuRef.value && !userMenuRef.value.contains(event.target as Node)) {
        closeMenu();
    }
}

function handleDocumentKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && isUserMenuOpen.value) {
        closeMenu();
        userMenuButtonRef.value?.focus();
    }
}

onMounted(() => {
    document.addEventListener('click', handleDocumentClick);
    document.addEventListener('keydown', handleDocumentKeydown);
});

onUnmounted(() => {
    document.removeEventListener('click', handleDocumentClick);
    document.removeEventListener('keydown', handleDocumentKeydown);
});
</script>
