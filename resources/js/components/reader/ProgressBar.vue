<script setup lang="ts">
defineProps<{ progress: number }>();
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
        <div class="h-full bg-blue-500 transition-all duration-300" :style="{ width: `${progress}%` }" />
    </div>
</template>
