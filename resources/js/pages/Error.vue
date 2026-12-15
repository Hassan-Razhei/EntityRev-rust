<template>
    <div class="min-h-screen flex items-center justify-center bg-[#0a0a0a] text-[#EDEDEC] font-sans" dir="rtl">
        <Head :title="`${error.status} · ${error.message}`" />

        <div class="text-center p-8">
            <p class="text-7xl font-bold bg-linear-to-r from-blue-400 to-purple-400 bg-clip-text text-transparent">
                {{ error.status }}
            </p>
            <p class="mt-4 text-xl text-gray-300">{{ error.message }}</p>
            <a href="/" class="inline-block mt-8 rounded-xl border border-white/10 bg-white/5 px-6 py-3 text-sm text-gray-200 hover:border-white/20">
                العودة إلى الصفحة الرئيسية
            </a>
        </div>
    </div>
</template>

<script setup lang="ts">
import { Head } from '@inertiajs/vue3';

defineProps<{
    error: {
        status: number;
        message: string;
    };
}>();
</script>
