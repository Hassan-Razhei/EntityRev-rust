<template>
    <div class="min-h-screen bg-[#0a0a0a] text-[#EDEDEC] font-sans p-6" dir="rtl">
        <Head title="قمرة القيادة" />

        <div class="mx-auto max-w-4xl space-y-6">
            <div class="rounded-2xl border border-red-500/20 bg-red-500/5 p-8 backdrop-blur-xl">
                <p class="text-sm text-red-400">منطقة سيادية</p>
                <h1 class="mt-2 text-3xl font-bold">قمرة القيادة</h1>
                <p class="mt-2 text-gray-400">هذه الواجهة مخصصة لمدير النظام الشامل لإدارة المنظومة والصلاحيات.</p>
            </div>

            <div class="grid gap-4 sm:grid-cols-2">
                <Link
                    href="/dashboard"
                    class="rounded-2xl border border-white/10 bg-white/5 p-6 transition hover:border-white/20"
                >
                    <p class="text-lg font-semibold">لوحة التحكم</p>
                    <p class="mt-1 text-sm text-gray-400">العودة إلى الصفحة الرئيسية للمستخدم</p>
                </Link>

                <Link
                    href="/search"
                    class="rounded-2xl border border-white/10 bg-white/5 p-6 transition hover:border-white/20"
                >
                    <p class="text-lg font-semibold">البحث الشامل</p>
                    <p class="mt-1 text-sm text-gray-400">تصفح الفهارس والوسائط</p>
                </Link>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { Head, Link } from '@inertiajs/vue3';
</script>
