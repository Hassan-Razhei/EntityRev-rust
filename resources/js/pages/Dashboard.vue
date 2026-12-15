<template>
    <div class="min-h-screen bg-[#0a0a0a] text-[#EDEDEC] font-sans p-6" dir="rtl">
        <Head title="لوحة التحكم" />

        <div class="mx-auto max-w-3xl space-y-6">
            <div class="rounded-2xl border border-white/10 bg-white/5 p-8 backdrop-blur-xl">
                <p class="text-sm text-gray-400">مرحباً بك مجدداً</p>
                <h1 class="mt-2 text-3xl font-bold">{{ user?.name ?? 'زائر' }}</h1>

                <div v-if="user" class="mt-4 flex flex-wrap items-center gap-3 text-sm text-gray-400">
                    <span class="rounded-full border px-3 py-1 text-xs" :class="user.badge_color">
                        {{ user.role_label }}
                    </span>
                    <span>{{ user.email }}</span>
                </div>
            </div>

            <div class="grid gap-4 sm:grid-cols-3">
                <Link
                    href="/search"
                    class="rounded-2xl border border-white/10 bg-white/5 p-6 transition hover:border-white/20"
                >
                    <p class="text-lg font-semibold">البحث الشامل</p>
                    <p class="mt-1 text-sm text-gray-400">تصفح الفهارس والوسائط</p>
                </Link>

                <Link
                    href="/categories"
                    class="rounded-2xl border border-white/10 bg-white/5 p-6 transition hover:border-white/20"
                >
                    <p class="text-lg font-semibold">التصنيفات</p>
                    <p class="mt-1 text-sm text-gray-400">إدارة شجرة التصنيف</p>
                </Link>

                <Link
                    href="/manuscripts"
                    class="rounded-2xl border border-white/10 bg-white/5 p-6 transition hover:border-white/20"
                >
                    <p class="text-lg font-semibold">المخطوطات</p>
                    <p class="mt-1 text-sm text-gray-400">النسخ الخطية ووصفها</p>
                </Link>

                <Link
                    href="/audios"
                    class="rounded-2xl border border-white/10 bg-white/5 p-6 transition hover:border-white/20"
                >
                    <p class="text-lg font-semibold">الصوتيات</p>
                    <p class="mt-1 text-sm text-gray-400">التسجيلات الصوتية</p>
                </Link>

                <Link
                    href="/videos"
                    class="rounded-2xl border border-white/10 bg-white/5 p-6 transition hover:border-white/20"
                >
                    <p class="text-lg font-semibold">المرئيات</p>
                    <p class="mt-1 text-sm text-gray-400">التسجيلات المرئية</p>
                </Link>

                <Link
                    v-if="user?.can.system_commands"
                    href="/superadmin/dashboard"
                    class="rounded-2xl border border-white/10 bg-white/5 p-6 transition hover:border-white/20"
                >
                    <p class="text-lg font-semibold">قمرة القيادة</p>
                    <p class="mt-1 text-sm text-gray-400">إدارة المنظومة والصلاحيات</p>
                </Link>

                <button
                    type="button"
                    class="rounded-2xl border border-red-500/20 bg-red-500/5 p-6 text-right transition hover:border-red-500/40"
                    @click="logout"
                >
                    <p class="text-lg font-semibold text-red-400">تسجيل الخروج</p>
                    <p class="mt-1 text-sm text-gray-400">إنهاء الجلسة الحالية</p>
                </button>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { Head, Link, router, usePage } from '@inertiajs/vue3';
import { computed } from 'vue';

interface SharedProps {
    [key: string]: unknown;
    auth: {
        user: {
            name: string;
            email: string;
            role_label: string;
            badge_color: string;
            can: { system_commands: boolean };
        } | null;
    };
}

const page = usePage<SharedProps>();
const user = computed(() => page.props.auth.user);

const logout = () => router.post('/logout');
</script>
