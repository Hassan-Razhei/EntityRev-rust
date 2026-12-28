<template>
    <div
        dir="rtl"
        class="admin-cockpit min-h-screen bg-[var(--cockpit-bg)] font-sans text-zinc-100 selection:bg-red-500/30"
    >
        <Head title="قمرة القيادة" />

        <AdminDashboardSidebar
            :stats="stats"
            :current-view-key="currentViewKey"
            :is-collapsed="isSidebarCollapsed"
            :is-mobile-open="isMobileNavOpen"
            :collapsed-groups="collapsedGroups"
            :all-expanded="allGroupsExpanded"
            :all-collapsed="allGroupsCollapsed"
            @load-view="loadView"
            @toggle-group="toggleGroup"
            @expand-all="expandAllGroups"
            @collapse-all="collapseAllGroups"
            @close="closeMobileNav"
        />

        <div
            v-if="isMobileNavOpen"
            class="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden"
            @click="closeMobileNav"
        />

        <div
            class="flex min-h-screen flex-col transition-[margin] duration-300 ease-out"
            :class="isSidebarCollapsed ? 'lg:mr-[76px]' : 'lg:mr-[280px]'"
            :inert="isMobileNavOpen ? true : undefined"
        >
            <AdminDashboardNavbar
                :current-group-title="currentGroupTitle"
                :current-view-title="currentViewTitle"
                :is-sidebar-collapsed="isSidebarCollapsed"
                @toggle-sidebar="toggleSidebar"
                @load-view="loadView"
                @search="handleSearch"
                @refresh="handleRefresh"
            />

            <main class="mx-auto w-full max-w-[1600px] flex-1 px-4 pb-16 pt-6 sm:px-6 lg:px-8">
                <div
                    v-if="flashStatus"
                    role="status"
                    aria-live="polite"
                    class="mb-4 rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-4 py-2.5 text-xs font-bold text-emerald-300"
                >
                    {{ flashStatus }}
                </div>

                <StatsView
                    v-if="currentViewKey === 'stats'"
                    :stats="stats"
                    :status-meta="statusMeta"
                    @navigate="loadView"
                />

                <LibraryView
                    v-else-if="isLibraryView"
                    :library-type="libraryType"
                    :items="libraryAsset"
                    :stats="stats"
                    :status-meta="statusMeta"
                    :asset-statuses="assetStatuses"
                    :categories="categories"
                    :collections="collections"
                    :series="series"
                    :create-url="`/${currentViewKey}/create`"
                    :filters="filters"
                />

                <PeopleView
                    v-else-if="isPeopleView"
                    :people-type="peopleType"
                    :items="peopleAsset"
                    :stats="stats"
                    :create-url="`/${currentViewKey}/create`"
                    :filters="filters"
                />

                <SystemView
                    v-else-if="isSystemView"
                    :system-type="systemType"
                    :stats="stats"
                    :recent-users="recentUsers"
                    :deletions="deletions"
                    :recent-activities="recentActivities"
                    :filters="filters"
                />

                <StudioView
                    v-else-if="isStudioView"
                    :studio-type="studioType"
                    :items="studioItems"
                    :studio-asset="studioAsset"
                    :versions="versions"
                    :filters="filters"
                    :stats="stats"
                    :status-meta="statusMeta"
                />

                <TaxonomyView
                    v-else-if="isTaxonomyView"
                    :taxonomy-type="taxonomyType"
                    :items="taxonomyItems"
                    :filters="filters"
                    :stats="stats"
                />

                <OpsView v-else-if="currentViewKey === 'ops'" @navigate="loadView" />

                <CommandsView v-else-if="currentViewKey === 'commands'" />

                <footer
                    class="mt-12 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5 text-[11px] font-medium text-zinc-600"
                >
                    <p>&copy; 2026 Entity App. جميع الحقوق محفوظة.</p>
                    <div class="flex items-center gap-4">
                        <Link href="/dashboard" class="transition hover:text-zinc-300">لوحة التحكم</Link>
                        <Link href="/search" class="transition hover:text-zinc-300">البحث الشامل</Link>
                        <button type="button" class="transition hover:text-zinc-300" @click="loadView('stats')">
                            قمرة القيادة
                        </button>
                    </div>
                </footer>
            </main>
        </div>
    </div>
</template>

<script setup lang="ts">
import { Head, Link, router, usePage } from '@inertiajs/vue3';
import { computed } from 'vue';

import {
    libraryViewKeys,
    parseCockpitQuery,
    peopleViewKeys,
    studioViewKeys,
    systemViewKeys,
    taxonomyViewKeys,
    useAdminCockpit,
    type CockpitFilters,
    type CockpitProps,
    type LibraryType,
    type PeopleType,
    type StudioType,
    type SystemType,
    type TaxonomyType,
    type ViewKey,
} from '../../composables/useAdminCockpit';
import AdminDashboardNavbar from './AdminDashboardNavbar.vue';
import AdminDashboardSidebar from './AdminDashboardSidebar.vue';
import CommandsView from './views/CommandsView.vue';
import LibraryView from './views/LibraryView.vue';
import OpsView from './views/OpsView.vue';
import PeopleView from './views/PeopleView.vue';
import StatsView from './views/StatsView.vue';
import StudioView from './views/StudioView.vue';
import SystemView from './views/SystemView.vue';
import TaxonomyView from './views/TaxonomyView.vue';

const props = defineProps<CockpitProps>();

const page = usePage();
const filters = computed<CockpitFilters>(() => parseCockpitQuery(page.url));
const flashStatus = computed<string | null>(() => {
    const status = (page.props as { status?: unknown }).status;

    return typeof status === 'string' && status.trim() ? status : null;
});

const {
    currentViewKey,
    currentGroupTitle,
    currentViewTitle,
    isSidebarCollapsed,
    isMobileNavOpen,
    collapsedGroups,
    allGroupsExpanded,
    allGroupsCollapsed,
    loadView,
    toggleSidebar,
    closeMobileNav,
    toggleGroup,
    expandAllGroups,
    collapseAllGroups,
    getLibraryAsset,
    getPeopleAsset,
    getStudioItems,
    getStudioAsset,
    getTaxonomyItems,
} = useAdminCockpit(props);

const isLibraryView = computed(() => (libraryViewKeys as readonly ViewKey[]).includes(currentViewKey.value));
const isPeopleView = computed(() => (peopleViewKeys as readonly ViewKey[]).includes(currentViewKey.value));
const isSystemView = computed(() => (systemViewKeys as readonly ViewKey[]).includes(currentViewKey.value));
const isStudioView = computed(() => (studioViewKeys as readonly ViewKey[]).includes(currentViewKey.value));
const isTaxonomyView = computed(() => (taxonomyViewKeys as readonly ViewKey[]).includes(currentViewKey.value));

const libraryType = computed(() => currentViewKey.value as LibraryType);
const peopleType = computed(() => currentViewKey.value as PeopleType);
const systemType = computed(() => currentViewKey.value as SystemType);
const studioType = computed(() => currentViewKey.value as StudioType);
const taxonomyType = computed(() => currentViewKey.value as TaxonomyType);

const libraryAsset = computed(() => getLibraryAsset(libraryType.value));
const peopleAsset = computed(() => getPeopleAsset(peopleType.value));
const studioItems = computed(() => getStudioItems(studioType.value));
const studioAsset = computed(() => getStudioAsset(studioType.value));
const taxonomyItems = computed(() => getTaxonomyItems(taxonomyType.value));

function handleSearch(term: string): void {
    if (typeof window === 'undefined') return;

    const [path, query = ''] = page.url.split('#')[0].split('?');
    const params = new URLSearchParams(query);
    const trimmed = term.trim();

    if (trimmed) params.set('search', trimmed);
    else params.delete('search');
    params.set('page', '1');

    const queryString = params.toString();
    const target = `${path}${queryString ? `?${queryString}` : ''}#${currentViewKey.value}`;

    router.get(target, {}, { preserveState: true, preserveScroll: true, replace: true });
}

function handleRefresh(): void {
    router.reload();
}
</script>
