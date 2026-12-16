<template>
    <section class="space-y-5">
        <header class="rounded-2xl border border-amber-500/20 bg-amber-500/5 p-6">
            <p class="text-xs font-bold text-amber-300">النظام / العمليات</p>
            <h2 class="mt-1 text-2xl font-black text-white">العمليات والصيانة</h2>
            <p class="mt-1 text-sm text-zinc-400">
                مستعرض ملفات التخزين المحمي وأوامر الصيانة الآمنة مع مخرجاتها الفعلية.
            </p>
        </header>

        <section class="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
            <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                    <h3 class="text-sm font-black text-white">أوامر الصيانة السريعة</h3>
                    <p class="mt-0.5 text-[11px] font-bold text-zinc-500">
                        تُنفَّذ داخل التطبيق عبر قائمة أوامر معتمدة فقط.
                    </p>
                </div>
                <button
                    type="button"
                    class="rounded-xl border border-white/10 px-3 py-2 text-[11px] font-bold text-zinc-300 transition hover:border-white/25 hover:text-white"
                    @click="emit('navigate', 'commands')"
                >
                    وحدة الأوامر الكاملة ←
                </button>
            </div>

            <div class="mt-4 flex flex-wrap gap-2">
                <button
                    v-for="shortcut in shortcuts"
                    :key="shortcut.command"
                    type="button"
                    class="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-2.5 text-xs font-bold text-zinc-300 transition hover:border-amber-500/30 hover:bg-amber-500/10 hover:text-amber-200 disabled:cursor-not-allowed disabled:opacity-50"
                    :disabled="runningCommand !== null"
                    @click="runShortcut(shortcut.command)"
                >
                    <span aria-hidden="true">{{ shortcut.icon }}</span>
                    {{ shortcut.label }}
                    <span v-if="runningCommand === shortcut.command" class="text-amber-300">…</span>
                </button>
            </div>

            <div class="mt-4">
                <div
                    v-if="runningCommand"
                    class="rounded-xl border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-xs font-bold text-amber-300"
                >
                    جارٍ تنفيذ الأمر {{ runningCommand }}…
                </div>
                <div
                    v-else-if="commandError"
                    class="rounded-xl border border-red-500/20 bg-red-500/5 px-4 py-3 text-xs font-bold text-red-300"
                >
                    {{ commandError }}
                </div>
                <div v-else-if="commandOutput" class="space-y-2">
                    <p class="text-[11px] font-bold text-zinc-500">
                        مخرجات <span class="text-zinc-300" dir="ltr">{{ commandOutput.command }}</span>
                        <span class="text-zinc-600">— {{ commandOutput.label }}</span>
                    </p>
                    <pre
                        class="max-h-72 overflow-auto rounded-xl border border-white/10 bg-black/50 p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap text-emerald-300"
                        dir="auto"
                        >{{ commandOutput.output }}</pre>
                </div>
                <p
                    v-else
                    class="rounded-xl border border-dashed border-white/10 px-4 py-6 text-center text-xs font-bold text-zinc-500"
                >
                    لم يتم تشغيل أي أمر بعد.
                </p>
            </div>
        </section>

        <section class="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
            <header class="flex flex-wrap items-center justify-between gap-3 border-b border-white/5 px-5 py-4">
                <div class="min-w-0">
                    <h3 class="text-sm font-black text-white">مستعرض ملفات التخزين</h3>
                    <p class="mt-0.5 truncate text-[11px] font-bold text-zinc-500" dir="ltr">
                        {{ listing?.root ?? '' }}
                    </p>
                </div>
                <button
                    type="button"
                    class="rounded-lg border border-white/10 px-3 py-1.5 text-[11px] font-bold text-zinc-300 transition hover:border-white/25 hover:text-white disabled:opacity-50"
                    :disabled="filesLoading"
                    @click="loadDirectory(currentPath)"
                >
                    تحديث
                </button>
            </header>

            <div
                class="flex flex-wrap items-center gap-1.5 border-b border-white/5 px-5 py-3 text-[11px] font-bold"
                dir="rtl"
            >
                <button type="button" class="text-amber-300 transition hover:text-amber-200" @click="loadDirectory('')">
                    التخزين
                </button>
                <template v-for="crumb in breadcrumbs" :key="crumb.path">
                    <span class="text-zinc-600">/</span>
                    <button
                        type="button"
                        class="text-zinc-300 transition hover:text-white"
                        @click="loadDirectory(crumb.path)"
                    >
                        {{ crumb.label }}
                    </button>
                </template>
            </div>

            <div v-if="filesLoading" class="px-5 py-12 text-center text-xs font-bold text-zinc-400">
                جارٍ تحميل الملفات…
            </div>
            <div v-else-if="filesError" class="px-5 py-12 text-center text-xs font-bold text-red-300">
                {{ filesError }}
            </div>
            <ul v-else class="divide-y divide-white/5">
                <li v-if="listing && listing.parent !== null">
                    <button
                        type="button"
                        class="flex w-full items-center gap-3 px-5 py-3 text-right text-xs font-bold text-zinc-400 transition hover:bg-white/[0.04] hover:text-white"
                        @click="loadDirectory(listing.parent)"
                    >
                        <span aria-hidden="true">↩</span>
                        المجلد الأعلى
                    </button>
                </li>
                <li v-for="item in listing?.items ?? []" :key="item.path">
                    <button
                        v-if="item.kind === 'directory'"
                        type="button"
                        class="flex w-full items-center gap-3 px-5 py-3 text-right text-xs font-bold text-zinc-200 transition hover:bg-white/[0.04] hover:text-white"
                        @click="loadDirectory(item.path)"
                    >
                        <span class="text-amber-300" aria-hidden="true">📁</span>
                        <span class="min-w-0 flex-1 truncate" dir="auto">{{ item.name }}</span>
                        <span class="text-[10px] font-bold text-zinc-600">مجلد</span>
                    </button>
                    <div v-else class="flex items-center gap-3 px-5 py-3 text-xs font-bold text-zinc-400">
                        <span class="text-sky-300" aria-hidden="true">📄</span>
                        <span class="min-w-0 flex-1 truncate" dir="auto">{{ item.name }}</span>
                        <span class="text-[10px] font-bold text-zinc-600">{{ formatSize(item.size) }}</span>
                    </div>
                </li>
                <li
                    v-if="listing && listing.items.length === 0"
                    class="px-5 py-12 text-center text-xs font-bold text-zinc-500"
                >
                    المجلد فارغ.
                </li>
            </ul>
        </section>
    </section>
</template>

<script setup lang="ts">
import { onMounted, ref, computed } from 'vue';

import type { ViewKey } from '../../../composables/useAdminCockpit';

interface DirectoryEntry {
    name: string;
    path: string;
    kind: 'directory' | 'file';
    size: number | null;
}

interface DirectoryListing {
    root: string;
    path: string;
    parent: string | null;
    items: DirectoryEntry[];
}

interface CommandOutput {
    command: string;
    label: string;
    output: string;
}

const emit = defineEmits<{
    navigate: [viewKey: ViewKey];
}>();

const shortcuts = [
    { command: 'cache:clear', label: 'تفريغ الكاش', icon: '⚡' },
    { command: 'migrate:status', label: 'حالة الترحيلات', icon: '🗄️' },
    { command: 'route:list', label: 'قائمة المسارات', icon: '🧭' },
    { command: 'inspire', label: 'اقتباس ملهم', icon: '✨' },
] as const;

const listing = ref<DirectoryListing | null>(null);
const currentPath = ref('');
const filesLoading = ref(false);
const filesError = ref('');

const commandOutput = ref<CommandOutput | null>(null);
const commandError = ref('');
const runningCommand = ref<string | null>(null);

const breadcrumbs = computed(() =>
    (listing.value?.path ?? '')
        .split('/')
        .filter((segment) => segment.length > 0)
        .map((label, index, segments) => ({
            label,
            path: segments.slice(0, index + 1).join('/'),
        })),
);

const csrfToken = (): string =>
    decodeURIComponent(
        document.cookie
            .split('; ')
            .find((cookie) => cookie.startsWith('XSRF-TOKEN='))
            ?.split('=')
            .slice(1)
            .join('=') ?? '',
    );

async function request<T>(url: string, method: string, body?: unknown): Promise<T> {
    const response = await fetch(url, {
        method,
        headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
            'X-XSRF-TOKEN': csrfToken(),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = response.status === 204 ? null : await response.json().catch(() => null);

    if (!response.ok) {
        throw data ?? { message: 'تعذر إكمال الطلب.' };
    }

    return data as T;
}

function failureMessage(reason: unknown): string {
    if (reason && typeof reason === 'object') {
        const errors = (reason as { errors?: Record<string, string[]> }).errors;
        if (errors) return Object.values(errors).flat().join(' ');
        const message = (reason as { message?: string }).message;
        if (message) return message;
    }

    return 'تعذر إكمال الطلب.';
}

async function loadDirectory(path: string): Promise<void> {
    filesLoading.value = true;
    filesError.value = '';

    try {
        const data = await request<DirectoryListing>('/api/system/list-files', 'POST', { path });
        listing.value = data;
        currentPath.value = data.path;
    } catch (reason) {
        filesError.value = failureMessage(reason);
    } finally {
        filesLoading.value = false;
    }
}

async function runShortcut(command: string): Promise<void> {
    if (runningCommand.value !== null) return;

    runningCommand.value = command;
    commandError.value = '';
    commandOutput.value = null;

    try {
        commandOutput.value = await request<CommandOutput>('/api/system/run-command', 'POST', { command });
    } catch (reason) {
        commandError.value = failureMessage(reason);
    } finally {
        runningCommand.value = null;
    }
}

function formatSize(size: number | null): string {
    if (size === null) return '';
    if (size < 1024) return `${size} بايت`;

    const units = ['ك.ب', 'م.ب', 'ج.ب'];
    let value = size / 1024;
    let unit = 0;
    while (value >= 1024 && unit < units.length - 1) {
        value /= 1024;
        unit += 1;
    }

    return `${value.toFixed(1)} ${units[unit]}`;
}

onMounted(() => {
    void loadDirectory('');
});
</script>
