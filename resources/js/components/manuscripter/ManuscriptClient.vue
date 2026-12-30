<script setup lang="ts">
import { onMounted, onUnmounted, watch } from 'vue';

import { useManuscriptStore, type ManuscriptVersionData } from '../../composables/manuscriptStore';
import CompareView from './CompareView.vue';
import DefaultView from './DefaultView.vue';
import GridView from './GridView.vue';
import ManuscriptFooter from './ManuscriptFooter.vue';
import ManuscriptHeader from './ManuscriptHeader.vue';
import SingleView from './SingleView.vue';

const props = withDefaults(
    defineProps<{
        manuscript: ManuscriptVersionData;
        siblings?: ManuscriptVersionData[];
        activeChildId?: string | null;
        backHref?: string | null;
    }>(),
    {
        siblings: () => [],
        activeChildId: null,
        backHref: null,
    },
);

const emit = defineEmits<{ navigate: [pageId: string] }>();
const store = useManuscriptStore();

let scrollTimer: ReturnType<typeof setTimeout> | null = null;

const setResource = (): void => {
    store.setResource(props.manuscript, props.siblings, props.activeChildId);
};

const updateWindowWidth = (): void => {
    store.windowWidth = window.innerWidth;
};

onMounted(() => {
    setResource();
    updateWindowWidth();
    window.addEventListener('resize', updateWindowWidth);
});

// Re-initialize when the parent switches entity: state never leaks between manuscripts.
watch(
    () => props.manuscript?.id,
    () => setResource(),
);

watch(
    () => props.activeChildId,
    (newId) => {
        if (!newId) {
            return;
        }

        const version = store.allVersions[0];

        if (!version) {
            return;
        }

        const pages = version.pages ?? [];
        const index = pages.findIndex((page) => (page._id || page.id) === newId || page.slug === newId);

        if (index !== -1) {
            if (store.isCompareMode) {
                // Compare mode keeps a shot per copy: only update the main copy's shot.
                store.setVersionShot(version.id, index + 1);
            } else {
                store.shotNumber = index + 1;
            }
        }
    },
);

// Shot changes navigate to the page's content-node id, not its slug.
// Only the main manuscript has route-addressable nodes: sibling copies stay
// local to the viewer instead of moving the studio editor to a main node.
watch(
    () => store.shotNumber,
    (newShot) => {
        const main = store.allVersions[0];
        const viewingMain = main !== undefined && store.displayedVersions.some((version) => version.id === main.id);

        if (!viewingMain) {
            return;
        }

        const page = main.pages[newShot - 1];
        const pageId = page?._id || page?.id;

        // Shot 1 on first load is the default visual state, not a route change.
        if (!props.activeChildId && newShot === 1) {
            return;
        }

        if (pageId && pageId !== props.activeChildId) {
            emit('navigate', pageId);
        }
    },
);

watch(
    () => store.viewMode,
    (newMode) => {
        if (newMode !== 'list') {
            return;
        }

        if (scrollTimer) {
            clearTimeout(scrollTimer);
        }

        scrollTimer = setTimeout(() => {
            document
                .getElementById(`shot-${store.shotNumber}`)
                ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 100);
    },
);

onUnmounted(() => {
    window.removeEventListener('resize', updateWindowWidth);

    if (scrollTimer) {
        clearTimeout(scrollTimer);
        scrollTimer = null;
    }
});
</script>

<template>
    <div class="relative flex h-full w-full flex-col overflow-hidden bg-stone-900 font-sans text-gray-800" dir="rtl">
        <!-- The content layer -->
        <main class="relative z-0 flex-1 overflow-hidden bg-[#0c0c0c]">
            <DefaultView v-if="store.viewMode === 'default'" />
            <GridView v-else-if="store.viewMode === 'grid'" />

            <div v-else-if="store.viewMode === 'list'" class="h-full w-full">
                <CompareView v-if="store.isCompareMode" />
                <SingleView v-else />
            </div>
        </main>

        <!-- Overlays -->
        <ManuscriptHeader :back-href="backHref" />
        <ManuscriptFooter />
    </div>
</template>
