<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue';

const props = defineProps<{ html: string; fontSize: number }>();

const contentRoot = ref<HTMLElement | null>(null);

const applyImageAltFallback = (): void => {
    contentRoot.value?.querySelectorAll('img:not([alt])').forEach((image) => {
        image.setAttribute('alt', '');
    });
};

onMounted(() => nextTick(applyImageAltFallback));

watch(
    () => props.html,
    () => nextTick(applyImageAltFallback),
);

const contentStyle = computed(() => ({
    fontSize: `${props.fontSize}px`,
    lineHeight: '1.8',
}));
</script>

<template>
    <div class="mx-auto w-full max-w-4xl px-6 py-12 md:py-20">
        <article ref="contentRoot" class="reader-content max-w-none" :style="contentStyle" v-html="html" />

        <div v-if="!html" class="flex flex-col items-center justify-center py-20 opacity-20">
            <svg
                xmlns="http://www.w3.org/2000/svg"
                class="mb-4 h-20 w-20"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
            >
                <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="2"
                    d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"
                />
            </svg>
            <p class="text-xl font-bold">لا يوجد محتوى متوفر</p>
        </div>
    </div>
</template>

<style scoped>
.reader-content :deep(p) {
    margin-bottom: 1.5em;
    text-align: justify;
}

.reader-content :deep(h1),
.reader-content :deep(h2),
.reader-content :deep(h3) {
    margin-top: 2em;
    margin-bottom: 1em;
    font-weight: bold;
}

.reader-content :deep(img) {
    max-width: 100%;
    height: auto;
}

[dir='rtl'] .reader-content :deep(*) {
    text-align: right;
}
</style>
