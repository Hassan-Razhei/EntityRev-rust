<template>
    <div
        dir="rtl"
        class="app-surface relative flex min-h-screen items-center justify-center overflow-hidden bg-gray-50 p-6 font-sans text-gray-900 dark:bg-[#0a0a0a] dark:text-[#EDEDEC]"
    >
        <Head :title="`${error.status} · ${error.message}`" />

        <div
            class="pointer-events-none absolute -top-40 -right-40 h-96 w-96 rounded-full bg-emerald-600/15 blur-[130px]"
        />
        <div
            class="pointer-events-none absolute -bottom-40 -left-40 h-96 w-96 rounded-full bg-teal-500/10 blur-[130px]"
        />

        <main
            class="relative w-full max-w-xl rounded-3xl border border-emerald-500/20 bg-zinc-900/80 p-8 text-center shadow-2xl shadow-emerald-950/40 backdrop-blur-2xl md:p-10"
        >
            <div
                class="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-2xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
            >
                <svg class="h-10 w-10" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        stroke-width="1.75"
                        d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
                    />
                </svg>
            </div>

            <div
                class="mb-3 inline-flex items-center gap-2 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1 text-xs font-semibold tracking-wider text-emerald-300 uppercase"
            >
                <span>رمز الاستجابة</span>
                <span class="h-1 w-1 rounded-full bg-emerald-400" aria-hidden="true" />
                <span class="font-mono font-bold text-emerald-200" dir="ltr">{{ error.status }}</span>
            </div>

            <h1 class="text-3xl font-extrabold tracking-tight text-white md:text-4xl">{{ heading }}</h1>

            <div
                class="mt-5 rounded-2xl border border-emerald-500/25 bg-emerald-50 p-4 text-right text-sm leading-relaxed text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100/90"
            >
                <div class="flex items-start gap-3">
                    <svg
                        class="mt-0.5 h-5 w-5 shrink-0 text-emerald-400"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                    >
                        <path
                            stroke-linecap="round"
                            stroke-linejoin="round"
                            stroke-width="2"
                            d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                        />
                    </svg>
                    <p>{{ error.message }}</p>
                </div>
            </div>

            <div
                v-if="user"
                class="mt-6 flex items-center justify-between gap-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-right"
                data-test="error-identity"
            >
                <div class="flex min-w-0 items-center gap-3">
                    <div
                        class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-sm font-bold text-emerald-300"
                    >
                        {{ userInitial }}
                    </div>
                    <div class="min-w-0">
                        <div class="truncate text-sm font-semibold text-white">{{ user.name }}</div>
                        <div v-if="user.email" class="truncate font-mono text-xs text-zinc-400" dir="ltr">
                            {{ user.email }}
                        </div>
                    </div>
                </div>

                <span
                    class="shrink-0 rounded-full border px-3 py-1 text-xs font-semibold"
                    :class="roleClass"
                    data-test="error-role"
                >
                    {{ roleLabel }}
                </span>
            </div>

            <div class="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <Link
                    :href="homeHref"
                    class="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-medium text-white shadow-lg shadow-emerald-950/40 transition hover:bg-emerald-500 sm:w-auto"
                >
                    {{ homeLabel }}
                </Link>

                <Link
                    v-if="user"
                    href="/logout"
                    method="post"
                    as="button"
                    class="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-6 py-3 text-sm font-medium text-slate-300 transition hover:bg-white/10 hover:text-white sm:w-auto"
                >
                    تسجيل الخروج
                </Link>
            </div>

            <footer class="mt-8 border-t border-white/5 pt-6 text-xs text-zinc-500">
                منظومة الأرشيف الرقمي الموحد · الإدارة الأمنية وحوكمة الصلاحيات
            </footer>
        </main>
    </div>
</template>

<script setup lang="ts">
import { Head, Link, usePage } from '@inertiajs/vue3';
import { computed } from 'vue';

interface ErrorUser {
    name?: string;
    email?: string;
    role?: string;
    role_label?: string;
}

interface ErrorPageProps {
    [key: string]: unknown;
    auth?: {
        user?: ErrorUser | null;
    } | null;
}

const props = defineProps<{
    error: {
        status: number;
        message: string;
    };
}>();

const page = usePage<ErrorPageProps>();
const user = computed<ErrorUser | null>(() => page.props?.auth?.user ?? null);

const heading = computed(() => {
    switch (props.error.status) {
        case 403:
            return 'تصريح الوصول غير كافٍ';
        case 404:
            return 'الصفحة غير موجودة';
        case 419:
            return 'انتهت صلاحية الجلسة';
        case 500:
            return 'حدث خطأ في الخادم';
        default:
            return 'تعذر إكمال الطلب';
    }
});

const userInitial = computed(() => user.value?.name?.trim().charAt(0) || '؟');
const roleLabel = computed(() => user.value?.role_label || user.value?.role || 'مستخدم');
const roleClass = computed(() =>
    user.value?.role === 'super_admin'
        ? 'border-red-500/20 bg-red-500/10 text-red-300'
        : 'border-emerald-500/20 bg-emerald-500/10 text-emerald-300',
);

const homeHref = computed(() => {
    if (!user.value) return '/login';

    return user.value.role === 'super_admin' ? '/superadmin/dashboard' : '/dashboard';
});

const homeLabel = computed(() => (user.value ? 'العودة إلى لوحة التحكم' : 'تسجيل الدخول'));
</script>
