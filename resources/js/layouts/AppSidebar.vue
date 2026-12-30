<template>
    <aside
        id="appSidebar"
        ref="sidebarRef"
        data-test="app-sidebar"
        :data-open="String(isOpen)"
        :inert="isMobileHidden ? true : undefined"
        :aria-hidden="isMobileHidden ? 'true' : undefined"
        :class="[
            'fixed inset-y-0 right-0 z-50 flex flex-col border-l border-gray-200 bg-white transition-all duration-300 ease-out dark:border-white/10 dark:bg-[#0d0d10]',
            isOpen ? 'w-64' : 'w-64 lg:w-20',
            isMobileOpen ? 'translate-x-0' : 'translate-x-full lg:translate-x-0',
        ]"
    >
        <div
            class="flex h-16 shrink-0 items-center justify-between border-b border-gray-100 px-3 dark:border-white/10"
            :class="isOpen ? '' : 'lg:justify-center lg:px-0'"
        >
            <Link
                href="/dashboard"
                class="flex items-center gap-3 overflow-hidden rounded-xl px-1 py-1 transition hover:bg-gray-100 dark:hover:bg-white/5"
                @click="emit('closeMobile')"
            >
                <span
                    class="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-linear-to-br from-indigo-500 via-purple-500 to-pink-500 text-sm font-black text-white shadow-lg shadow-purple-500/25"
                >
                    E
                </span>
                <span
                    class="text-xl font-black tracking-tight text-gray-900 dark:text-white"
                    :class="isOpen ? '' : 'lg:hidden'"
                >
                    Entity<span class="text-emerald-600 dark:text-emerald-400">Rev</span>
                </span>
            </Link>

            <button
                type="button"
                class="rounded-lg p-1.5 text-gray-400 transition hover:bg-gray-100 hover:text-gray-900 lg:hidden dark:hover:bg-white/5 dark:hover:text-white"
                title="إغلاق القائمة الجانبية"
                aria-label="إغلاق القائمة الجانبية"
                @click="emit('closeMobile')"
            >
                <svg
                    class="h-4 w-4"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                >
                    <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
            </button>
        </div>

        <nav aria-label="القائمة الرئيسية" class="flex-1 overflow-y-auto px-2.5 py-3">
            <div
                class="mb-2.5 flex items-center justify-between border-b border-gray-100 px-1 pb-2.5 dark:border-white/5"
                :class="isOpen ? '' : 'lg:hidden'"
            >
                <span
                    class="flex items-center gap-1.5 text-[10px] font-extrabold tracking-wide text-gray-500 dark:text-zinc-500"
                >
                    <svg
                        class="h-3 w-3"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2"
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                    >
                        <path stroke-linecap="round" stroke-linejoin="round" d="M4 6h16M4 12h16M4 18h7" />
                    </svg>
                    خريطة المجموعات
                </span>

                <div
                    class="flex items-center gap-0.5 rounded-full border border-gray-200 bg-gray-50 p-0.5 dark:border-white/10 dark:bg-white/5"
                >
                    <button
                        type="button"
                        class="rounded-full px-2 py-0.5 text-[10px] font-extrabold text-gray-500 transition hover:bg-gray-100 hover:text-gray-900 dark:text-zinc-400 dark:hover:bg-white/5 dark:hover:text-white"
                        title="توسيع كافة المجموعات"
                        aria-label="توسيع كافة المجموعات"
                        @click="expandAllGroups"
                    >
                        توسيع
                    </button>
                    <button
                        type="button"
                        class="rounded-full px-2 py-0.5 text-[10px] font-extrabold text-gray-500 transition hover:bg-gray-100 hover:text-gray-900 dark:text-zinc-400 dark:hover:bg-white/5 dark:hover:text-white"
                        title="طي كافة المجموعات"
                        aria-label="طي كافة المجموعات"
                        @click="collapseAllGroups"
                    >
                        طي
                    </button>
                </div>
            </div>

            <div
                v-for="group in navigationGroups"
                :key="group.id"
                :data-group="group.id"
                class="mb-1.5 rounded-xl transition-all"
                :class="group.sovereign ? 'mt-2.5 border-t border-red-500/20 pt-2' : ''"
            >
                <button
                    type="button"
                    class="flex w-full items-center justify-between rounded-xl px-2 py-1.5 text-[11px] font-extrabold transition"
                    :class="[
                        group.sovereign
                            ? 'text-red-600 hover:bg-red-500/10 dark:text-red-400/80 dark:hover:text-red-300'
                            : 'text-gray-500 hover:bg-gray-100 hover:text-gray-900 dark:text-zinc-400 dark:hover:bg-white/5 dark:hover:text-white',
                        isOpen ? '' : 'lg:hidden',
                    ]"
                    :title="group.label"
                    :aria-expanded="!collapsedGroups.has(group.id)"
                    :aria-controls="`nav-group-items-${group.id}`"
                    @click="toggleGroup(group.id)"
                >
                    <span class="flex items-center gap-1.5">
                        <span aria-hidden="true">{{ group.icon }}</span>
                        <span>{{ group.label }}</span>
                    </span>
                    <svg
                        class="h-3.5 w-3.5 shrink-0 transition-transform duration-300"
                        :class="collapsedGroups.has(group.id) ? 'rotate-90' : ''"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2.5"
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                    >
                        <path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7" />
                    </svg>
                </button>

                <div
                    :id="`nav-group-items-${group.id}`"
                    class="grid transition-all duration-300 ease-out"
                    :class="isGroupOpen(group.id) ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'"
                    :inert="!isGroupOpen(group.id) ? true : undefined"
                    :aria-hidden="!isGroupOpen(group.id) ? 'true' : undefined"
                >
                    <div class="overflow-hidden">
                        <ul class="space-y-0.5 pt-0.5">
                            <li v-for="item in group.items" :key="item.href">
                                <Link
                                    :href="item.href"
                                    :title="item.label"
                                    :aria-current="isActive(item.href) ? 'page' : undefined"
                                    :class="[
                                        'flex items-center gap-2.5 rounded-xl border-s-2 px-2.5 py-2 text-xs font-bold transition',
                                        isActive(item.href)
                                            ? 'border-emerald-500 bg-emerald-500/10 text-emerald-800 dark:text-emerald-400'
                                            : 'border-transparent text-gray-600 hover:bg-gray-100 hover:text-gray-900 dark:text-zinc-400 dark:hover:bg-white/5 dark:hover:text-white',
                                        isOpen ? '' : 'lg:justify-center lg:px-0',
                                    ]"
                                    @click="emit('closeMobile')"
                                >
                                    <svg
                                        class="h-4 w-4 shrink-0"
                                        fill="none"
                                        stroke="currentColor"
                                        stroke-linecap="round"
                                        stroke-linejoin="round"
                                        stroke-width="2"
                                        viewBox="0 0 24 24"
                                        aria-hidden="true"
                                    >
                                        <path :d="item.icon" />
                                    </svg>
                                    <span class="truncate" :class="isOpen ? '' : 'lg:hidden'">{{ item.label }}</span>
                                </Link>
                            </li>
                        </ul>
                    </div>
                </div>
            </div>
        </nav>
    </aside>
</template>

<script setup lang="ts">
import { Link, usePage } from '@inertiajs/vue3';
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';

import { buildNavigation, type SharedPageProps } from './navigation';

const props = defineProps<{
    isOpen: boolean;
    isMobileOpen: boolean;
}>();

const emit = defineEmits<{
    closeMobile: [];
}>();

const page = usePage<SharedPageProps>();
const navigationGroups = computed(() => buildNavigation(page.props.auth));
const currentPath = computed(() => (page.url ?? '').split('?')[0]);

const collapsedGroups = ref(new Set<string>());
const sidebarRef = ref<HTMLElement | null>(null);
const isDesktop = ref(typeof window === 'undefined' ? true : window.innerWidth >= 1024);
const isMobileHidden = computed(() => !props.isMobileOpen && !isDesktop.value);

function updateViewport(): void {
    isDesktop.value = window.innerWidth >= 1024;
}

function onWindowKeydown(event: KeyboardEvent): void {
    if (!props.isMobileOpen) return;

    if (event.key === 'Escape') {
        emit('closeMobile');

        return;
    }

    if (event.key === 'Tab' && sidebarRef.value) {
        const items = Array.from(
            sidebarRef.value.querySelectorAll<HTMLElement>(
                'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
            ),
        ).filter((item) => !item.hasAttribute('inert') && item.getAttribute('aria-hidden') !== 'true');

        if (items.length === 0) {
            event.preventDefault();

            return;
        }

        const first = items[0]!;
        const last = items[items.length - 1]!;

        if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
        }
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

function isActive(href: string): boolean {
    return currentPath.value === href || currentPath.value.startsWith(`${href}/`);
}

function isGroupOpen(groupId: string): boolean {
    return !props.isOpen || !collapsedGroups.value.has(groupId);
}

function toggleGroup(groupId: string): void {
    const next = new Set(collapsedGroups.value);

    if (next.has(groupId)) {
        next.delete(groupId);
    } else {
        next.add(groupId);
    }

    collapsedGroups.value = next;
}

function expandAllGroups(): void {
    collapsedGroups.value = new Set();
}

function collapseAllGroups(): void {
    collapsedGroups.value = new Set(navigationGroups.value.map((group) => group.id));
}
</script>
