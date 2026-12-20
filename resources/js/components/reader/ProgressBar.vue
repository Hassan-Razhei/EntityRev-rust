<script setup lang="ts">
import { computed } from 'vue';

import { useTheme } from '../../composables/readerTheme';

const props = defineProps<{ progress: number }>();

const { currentThemeClasses } = useTheme();

const accentClass = computed(() => currentThemeClasses.value.accent.replace('text-', 'bg-'));
const width = computed(() => `${props.progress}%`);
</script>

<template>
    <div
        class="group relative h-1 w-full cursor-pointer bg-black/5 transition-all hover:h-2 dark:bg-white/5"
        role="progressbar"
        aria-label="تقدم القراءة"
        aria-valuemin="0"
        aria-valuemax="100"
        :aria-valuenow="Math.round(progress)"
    >
        <div :class="['h-full transition-all duration-300', accentClass]" :style="{ width }" />
    </div>
</template>
