<template>
    <section class="space-y-5">
        <header class="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-6">
            <p class="text-xs font-bold text-emerald-300">النظام / الأوامر</p>
            <h2 class="mt-1 text-2xl font-black text-white">وحدة الأوامر</h2>
            <p class="mt-1 text-sm text-zinc-400">
                اختر أمراً معتمداً وشغّله لمتابعة مخرجاته الحقيقية أو أخطائه في وحدة تحكم واحدة.
            </p>
        </header>

        <section class="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
            <h3 class="text-sm font-black text-white">الأوامر المتاحة</h3>
            <p class="mt-0.5 text-[11px] font-bold text-zinc-500">القائمة ثابتة في الخادم؛ لا يمكن إرسال أمر خارجها.</p>

            <div class="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                <button
                    v-for="definition in commands"
                    :key="definition.command"
                    type="button"
                    class="rounded-xl border p-4 text-right transition"
                    :class="
                        selected === definition.command
                            ? 'border-emerald-500/40 bg-emerald-500/10 text-white'
                            : 'border-white/10 bg-white/[0.02] text-zinc-300 hover:border-white/25 hover:text-white'
                    "
                    :disabled="running"
                    @click="selected = definition.command"
                >
                    <span class="flex items-center justify-between gap-2">
                        <span class="text-xs font-black">{{ definition.label }}</span>
                        <span
                            v-if="definition.destructive"
                            class="rounded-full border border-red-500/25 bg-red-500/10 px-2 py-0.5 text-[9px] font-extrabold text-red-300"
                        >
                            معدّل للبيانات
                        </span>
                    </span>
                    <code class="mt-1 block text-[10px] font-bold text-emerald-300" dir="ltr">
                        {{ definition.command }}
                    </code>
                    <span class="mt-1 block text-[11px] leading-relaxed font-medium text-zinc-500">
                        {{ definition.description }}
                    </span>
                </button>
            </div>

            <div class="mt-4 flex flex-wrap items-center gap-3">
                <button
                    type="button"
                    class="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-5 py-2.5 text-xs font-black text-emerald-300 transition hover:border-emerald-400/60 hover:bg-emerald-500/20 disabled:cursor-not-allowed disabled:opacity-50"
                    :disabled="running"
                    @click="run"
                >
                    {{ running ? 'جارٍ التنفيذ…' : 'تشغيل الأمر' }}
                </button>
                <span class="text-[11px] font-bold text-zinc-500" dir="ltr">{{ selected }}</span>
                <span v-if="running" class="text-[11px] font-bold text-amber-300">يرجى الانتظار حتى تكتمل العملية…</span>
            </div>
        </section>

        <section class="overflow-hidden rounded-2xl border border-white/10 bg-black/40">
            <header class="flex items-center justify-between gap-2 border-b border-white/10 px-5 py-3">
                <h3 class="text-xs font-black text-white">وحدة التحكم</h3>
                <button
                    v-if="entries.length > 0"
                    type="button"
                    class="text-[10px] font-bold text-zinc-500 transition hover:text-white"
                    @click="entries = []"
                >
                    مسح السجل
                </button>
            </header>

            <div v-if="entries.length === 0" class="px-5 py-12 text-center text-xs font-bold text-zinc-500">
                لم يتم تشغيل أي أمر بعد. اختر أمراً من الأعلى واضغط «تشغيل الأمر».
            </div>

            <ol v-else class="max-h-[420px] divide-y divide-white/5 overflow-auto">
                <li v-for="entry in entries" :key="entry.id" class="px-5 py-4">
                    <p class="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                        <span class="text-emerald-300" dir="ltr">$ {{ entry.command }}</span>
                        <span class="text-zinc-600">— {{ entry.label }}</span>
                        <span
                            v-if="entry.error"
                            class="rounded-full border border-red-500/25 bg-red-500/10 px-2 py-0.5 text-[9px] text-red-300"
                        >
                            فشل
                        </span>
                        <span
                            v-else
                            class="rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[9px] text-emerald-300"
                        >
                            نجح
                        </span>
                    </p>
                    <pre
                        v-if="entry.output !== null"
                        class="mt-2 overflow-auto rounded-xl bg-black/50 p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap text-emerald-200"
                        dir="auto"
                        >{{ entry.output }}</pre>
                    <p
                        v-else
                        class="mt-2 rounded-xl border border-red-500/20 bg-red-500/5 p-3 text-xs font-bold text-red-300"
                    >
                        {{ entry.error }}
                    </p>
                </li>
            </ol>
        </section>
    </section>
</template>

<script setup lang="ts">
import { ref } from 'vue';

interface CommandDefinition {
    command: string;
    label: string;
    description: string;
    destructive: boolean;
}

interface CommandOutput {
    command: string;
    label: string;
    output: string;
}

interface LogEntry {
    id: number;
    command: string;
    label: string;
    output: string | null;
    error: string | null;
}

const commands: CommandDefinition[] = [
    {
        command: 'cache:clear',
        label: 'تفريغ ذاكرة التخزين المؤقت',
        description: 'تفريغ مخزن التخزين المؤقت الافتراضي للتطبيق.',
        destructive: false,
    },
    {
        command: 'migrate:status',
        label: 'حالة الترحيلات',
        description: 'عرض الترحيلات المنفذة والمعلّقة مع رقم الدفعة.',
        destructive: false,
    },
    {
        command: 'route:list',
        label: 'قائمة المسارات',
        description: 'عرض كل مسارات التطبيق ودوال المعالجة المرتبطة بها.',
        destructive: false,
    },
    {
        command: 'db:seed',
        label: 'بذر قاعدة البيانات',
        description: 'تشغيل بذور قاعدة البيانات الافتراضية. عملية معدّلة للبيانات.',
        destructive: true,
    },
    {
        command: 'inspire',
        label: 'اقتباس ملهم',
        description: 'طباعة اقتباس تحفيزي من مخزن الاقتباسات.',
        destructive: false,
    },
];

const selected = ref(commands[0].command);
const running = ref(false);
const entries = ref<LogEntry[]>([]);
let nextId = 1;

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

async function run(): Promise<void> {
    if (running.value) return;

    const definition = commands.find((candidate) => candidate.command === selected.value);
    if (!definition) return;

    if (
        definition.destructive &&
        !window.confirm(`سيتم تنفيذ «${definition.label}» وقد تُكتب بيانات في قاعدة البيانات. هل تريد المتابعة؟`)
    ) {
        return;
    }

    running.value = true;

    try {
        const result = await request<CommandOutput>('/api/system/run-command', 'POST', {
            command: definition.command,
        });
        entries.value = [
            { id: nextId++, command: result.command, label: result.label, output: result.output, error: null },
            ...entries.value,
        ];
    } catch (reason) {
        entries.value = [
            {
                id: nextId++,
                command: definition.command,
                label: definition.label,
                output: null,
                error: failureMessage(reason),
            },
            ...entries.value,
        ];
    } finally {
        running.value = false;
    }
}
</script>
