<template>
    <div class="min-h-screen bg-[#0a0a0a] text-[#EDEDEC] font-sans" dir="rtl">
        <Head :title="title" />

        <header class="sticky top-0 z-20 border-b border-white/10 bg-[#0a0a0a]/80 backdrop-blur-xl">
            <div class="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-4">
                <div class="flex items-center gap-6">
                    <Link href="/dashboard" class="text-xl font-black tracking-tight">
                        Entity<span class="text-emerald-400">Rev</span>
                    </Link>
                    <nav class="flex flex-wrap items-center gap-1 text-sm">
                        <Link
                            v-for="item in navigation"
                            :key="item.href"
                            :href="item.href"
                            class="rounded-lg px-3 py-2 text-gray-400 transition hover:bg-white/5 hover:text-white"
                        >
                            {{ item.label }}
                        </Link>
                    </nav>
                </div>

                <Link
                    href="/logout"
                    method="post"
                    as="button"
                    class="rounded-lg border border-red-500/20 bg-red-500/5 px-4 py-2 text-xs font-bold text-red-400 transition hover:border-red-500/40"
                >
                    تسجيل الخروج
                </Link>
            </div>
        </header>

        <main class="mx-auto max-w-6xl px-6 py-8">
            <div
                v-if="status"
                class="mb-6 rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-5 py-3 text-sm text-emerald-300"
            >
                {{ status }}
            </div>
            <slot />
        </main>
    </div>
</template>

<script setup lang="ts">
import { Head, Link, usePage } from '@inertiajs/vue3';
import { computed } from 'vue';

defineProps<{ title: string }>();

interface SharedAuth {
    user?: {
        role?: string;
        can?: {
            access_studio?: boolean;
            curate_metadata?: boolean;
            publish?: boolean;
            system_commands?: boolean;
            manage_backups?: boolean;
            view_audit_logs?: boolean;
            view_restricted?: boolean;
            soft_delete?: boolean;
            force_delete?: boolean;
        };
    } | null;
}

const page = usePage<{ status?: string | null; auth?: SharedAuth }>();
const status = computed(() => page.props.status);

const navigation = computed(() => {
    const items = [
        { href: '/dashboard', label: 'لوحة التحكم' },
        { href: '/categories', label: 'التصنيفات' },
        { href: '/authors', label: 'المؤلفون' },
        { href: '/publishers', label: 'دور النشر' },
        { href: '/topics', label: 'الموضوعات' },
        { href: '/series', label: 'السلاسل' },
        { href: '/collections', label: 'المجموعات' },
        { href: '/tags', label: 'الوسوم' },
        { href: '/languages', label: 'اللغات' },
        { href: '/shelves', label: 'الرفوف' },
        { href: '/bookers', label: 'المساهمون' },
        { href: '/books', label: 'الكتب' },
        { href: '/manuscripts', label: 'المخطوطات' },
        { href: '/audios', label: 'الصوتيات' },
        { href: '/videos', label: 'المرئيات' },
        { href: '/comments', label: 'التعليقات' },
        { href: '/notes', label: 'الملاحظات' },
    ];

    if (page.props.auth?.user?.role === 'super_admin') {
        items.unshift({ href: '/superadmin/dashboard', label: 'قمرة القيادة' });
    }

    if (page.props.auth?.user?.can?.access_studio) {
        items.splice(1, 0, { href: '/studio/resume', label: 'الاستوديو' });
    }

    if (page.props.auth?.user?.can?.view_audit_logs) {
        items.push({ href: '/activities', label: 'النشاطات' });
        items.push({ href: '/deletions', label: 'المحذوفات' });
    }

    items.push({ href: '/search', label: 'البحث الشامل' });

    return items;
});
</script>
