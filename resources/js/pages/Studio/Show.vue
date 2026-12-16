<template>
    <AppLayout :title="title">
        <div class="mx-auto max-w-7xl space-y-6">
            <div class="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <nav class="flex items-center gap-2 text-xs font-bold text-gray-500">
                        <span>الاستوديو</span>
                        <span>/</span>
                        <span class="text-emerald-400">{{ entity.title }}</span>
                    </nav>
                    <div class="mt-2 flex flex-wrap items-center gap-3">
                        <h1 class="text-3xl font-black text-white">{{ entity.title }}</h1>
                        <span
                            class="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1 text-xs font-bold text-emerald-400"
                        >
                            {{ entity.label }}
                        </span>
                        <span class="text-xs text-gray-500" dir="ltr">{{ entity.slug }}</span>
                    </div>
                </div>

                <div class="flex flex-wrap items-center gap-2 text-xs font-bold">
                    <Link
                        :href="entityUrl"
                        class="rounded-xl border border-white/10 px-4 py-2.5 text-gray-300 transition hover:border-white/30"
                    >
                        صفحة الكيان
                    </Link>
                    <Link
                        :href="`/studio/${entity.entity_type}/${entity.slug}`"
                        class="rounded-xl border border-emerald-500/20 px-4 py-2.5 text-emerald-400 transition hover:border-emerald-500/50"
                    >
                        العرض الكامل
                    </Link>
                </div>
            </div>

            <div
                class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-5 py-3 text-sm"
                :class="lockClasses"
            >
                <div class="flex items-center gap-3">
                    <span class="flex h-2.5 w-2.5 rounded-full" :class="lockDot"></span>
                    <span class="font-bold">{{ lockLabel }}</span>
                    <span v-if="lockExpiresAt" class="text-xs text-gray-500" dir="ltr">
                        حتى {{ new Date(lockExpiresAt).toLocaleTimeString('ar') }}
                    </span>
                </div>
                <button
                    type="button"
                    class="text-xs font-bold text-gray-400 transition hover:text-white"
                    @click="acquireLock"
                >
                    إعادة حجز القفل
                </button>
            </div>

            <div
                v-if="message"
                class="rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-5 py-3 text-sm text-emerald-300"
            >
                {{ message }}
            </div>
            <div v-if="error" class="rounded-xl border border-red-500/20 bg-red-500/5 px-5 py-3 text-sm text-red-300">
                {{ error }}
            </div>

            <div class="grid gap-6 lg:grid-cols-[300px_1fr]">
                <aside class="space-y-4">
                    <section class="rounded-2xl border border-white/10 bg-white/5 p-4">
                        <h2 class="mb-3 flex items-center justify-between text-sm font-black text-white">
                            <span>شجرة المحتوى</span>
                            <span class="text-xs font-bold text-gray-500">{{ nodes.length }} عقدة</span>
                        </h2>

                        <p v-if="nodes.length === 0" class="text-xs text-gray-500">لا توجد عقد بعد.</p>

                        <ul class="space-y-1">
                            <li v-for="node in nodes" :key="node.id">
                                <Link
                                    :href="`/studio/${entity.entity_type}/${entity.slug}/${node.id}`"
                                    class="flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs transition"
                                    :class="
                                        node.id === activeChildId
                                            ? 'bg-emerald-500/10 text-emerald-400'
                                            : 'text-gray-400 hover:bg-white/5 hover:text-white'
                                    "
                                    :style="{ paddingInlineStart: `${0.75 + Math.min(node.depth, 4) * 0.6}rem` }"
                                >
                                    <span class="truncate font-bold">{{ node.title }}</span>
                                    <span class="shrink-0 text-[10px] text-gray-600">{{ node.node_type_label }}</span>
                                </Link>
                            </li>
                        </ul>
                    </section>

                    <section class="rounded-2xl border border-white/10 bg-white/5 p-4">
                        <h2 class="mb-3 text-sm font-black text-white">إضافة عقدة</h2>

                        <form class="space-y-3" @submit.prevent="addNode">
                            <select v-model="newNodeType" class="studio-field">
                                <option v-for="kind in node_types" :key="kind.value" :value="kind.value">
                                    {{ kind.label }}
                                </option>
                            </select>
                            <input v-model="newNodeTitle" class="studio-field" placeholder="عنوان العقدة" required />
                            <select v-model="newNodeParent" class="studio-field">
                                <option value="">بلا أب (جذر)</option>
                                <option v-for="node in nodes" :key="node.id" :value="node.id">{{ node.title }}</option>
                            </select>
                            <input
                                v-if="entity.is_media"
                                v-model="newNodeTime"
                                class="studio-field"
                                type="number"
                                min="0"
                                step="0.1"
                                placeholder="وقت البداية بالثواني"
                            />
                            <button
                                type="submit"
                                :disabled="busy"
                                class="w-full rounded-xl border border-emerald-500/20 py-2 text-xs font-bold text-emerald-400 transition hover:border-emerald-500/50 disabled:opacity-50"
                            >
                                إضافة
                            </button>
                        </form>
                    </section>

                    <section v-if="entity.is_media" class="rounded-2xl border border-white/10 bg-white/5 p-4">
                        <h2 class="mb-3 text-sm font-black text-white">مقطع جديد</h2>

                        <form class="space-y-3" @submit.prevent="addSegment">
                            <input v-model="newSegmentTitle" class="studio-field" placeholder="عنوان المقطع" required />
                            <div class="grid grid-cols-2 gap-2">
                                <input
                                    v-model="newSegmentStart"
                                    class="studio-field"
                                    type="number"
                                    min="0"
                                    step="0.1"
                                    placeholder="البداية"
                                />
                                <input
                                    v-model="newSegmentEnd"
                                    class="studio-field"
                                    type="number"
                                    min="0"
                                    step="0.1"
                                    placeholder="النهاية"
                                />
                            </div>
                            <button
                                type="submit"
                                :disabled="busy"
                                class="w-full rounded-xl border border-sky-500/20 py-2 text-xs font-bold text-sky-400 transition hover:border-sky-500/50 disabled:opacity-50"
                            >
                                إنشاء المقطع
                            </button>
                        </form>
                    </section>
                </aside>

                <main class="space-y-6">
                    <section class="rounded-2xl border border-white/10 bg-white/5 p-6">
                        <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
                            <h2 class="text-lg font-black text-white">
                                {{ is_full_view ? 'محرر العرض الكامل' : 'محرر العقدة' }}
                            </h2>
                            <div class="flex items-center gap-2 text-xs font-bold">
                                <select v-model="saveMode" class="studio-field w-auto">
                                    <option value="autosave">حفظ تلقائي</option>
                                    <option value="milestone">نقطة حفظ كبرى</option>
                                </select>
                                <button
                                    type="button"
                                    :disabled="busy || !canSave"
                                    class="rounded-xl border border-emerald-500/20 px-5 py-2.5 text-emerald-400 transition hover:border-emerald-500/50 disabled:opacity-40"
                                    @click="save"
                                >
                                    {{ busy ? 'جارٍ الحفظ…' : 'حفظ' }}
                                </button>
                            </div>
                        </div>

                        <div v-if="!is_full_view && content_node" class="mb-4 space-y-3">
                            <input v-model="nodeTitle" class="studio-field" placeholder="عنوان العقدة" />
                            <div class="flex flex-wrap items-center gap-3 text-xs text-gray-500">
                                <span>{{ content_node.node_type }}</span>
                                <span>·</span>
                                <span>{{ content_node.word_count }} كلمة</span>
                                <span>·</span>
                                <span>{{ content_node.char_count }} حرف</span>
                                <span>·</span>
                                <span dir="ltr">{{ content_node.content_hash ?? 'بلا بصمة' }}</span>
                            </div>
                        </div>

                        <textarea v-model="html" class="studio-code" rows="18" dir="auto" />

                        <input v-model="summary" class="studio-field mt-3" placeholder="ملخص التغيير (اختياري)" />

                        <div
                            v-if="entity.is_media && content_node"
                            class="mt-4 grid gap-3 rounded-xl border border-white/5 bg-black/20 p-4 sm:grid-cols-4"
                        >
                            <input v-model="editSegmentTitle" class="studio-field" placeholder="عنوان المقطع" />
                            <input
                                v-model="editSegmentStart"
                                class="studio-field"
                                type="number"
                                min="0"
                                step="0.1"
                                placeholder="البداية"
                            />
                            <input
                                v-model="editSegmentEnd"
                                class="studio-field"
                                type="number"
                                min="0"
                                step="0.1"
                                placeholder="النهاية"
                            />
                            <div class="flex gap-2">
                                <button
                                    type="button"
                                    :disabled="busy"
                                    class="flex-1 rounded-xl border border-amber-500/20 text-xs font-bold text-amber-400 transition hover:border-amber-500/50 disabled:opacity-50"
                                    @click="updateSegment"
                                >
                                    تحديث
                                </button>
                                <button
                                    type="button"
                                    :disabled="busy"
                                    class="flex-1 rounded-xl border border-red-500/20 text-xs font-bold text-red-400 transition hover:border-red-500/50 disabled:opacity-50"
                                    @click="deleteSegment"
                                >
                                    حذف
                                </button>
                            </div>
                        </div>
                    </section>

                    <section
                        v-if="!is_full_view && content_node"
                        class="rounded-2xl border border-white/10 bg-white/5 p-6"
                    >
                        <div class="mb-4 flex items-center justify-between">
                            <h2 class="text-lg font-black text-white">النسخ</h2>
                            <span class="text-xs font-bold text-gray-500">{{ content_versions_count }} إصدار</span>
                        </div>

                        <p v-if="content_versions.length === 0" class="text-sm text-gray-500">
                            لا توجد نسخ محفوظة بعد. استخدم «نقطة حفظ كبرى» لإنشاء أول إصدار.
                        </p>

                        <ul class="space-y-2">
                            <li
                                v-for="version in content_versions"
                                :key="version.version_number"
                                class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/5 bg-black/20 px-4 py-3 text-xs"
                            >
                                <div class="min-w-0">
                                    <p class="font-black text-white">الإصدار {{ version.version_number }}</p>
                                    <p class="truncate text-gray-500">
                                        {{ version.change_summary ?? 'بلا ملخص' }} · {{ version.word_count }} كلمة
                                    </p>
                                </div>
                                <div class="flex items-center gap-2 font-bold">
                                    <button
                                        type="button"
                                        class="text-sky-400 transition hover:text-sky-300"
                                        @click="previewVersion(version.version_number)"
                                    >
                                        معاينة
                                    </button>
                                    <button
                                        type="button"
                                        class="text-amber-400 transition hover:text-amber-300"
                                        @click="restoreVersion(version.version_number)"
                                    >
                                        استرجاع
                                    </button>
                                </div>
                            </li>
                        </ul>
                    </section>
                </main>
            </div>
        </div>
    </AppLayout>
</template>

<script setup lang="ts">
import { Link, router } from '@inertiajs/vue3';
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';

import AppLayout from '../../layouts/AppLayout.vue';

interface Entity {
    id: string;
    entity_type: string;
    title: string;
    slug: string;
    label: string;
    is_media: boolean;
    duration_ms: number | null;
}

interface NodeSummary {
    id: string;
    parent_id: string | null;
    title: string;
    slug: string;
    node_type: string;
    node_type_label: string;
    order: number;
    depth: number;
    is_leaf: boolean;
    start_ms: number | null;
    end_ms: number | null;
    content_hash: string | null;
}

interface ContentNode {
    id: string;
    title: string;
    slug: string;
    node_type: string;
    content_html: string | null;
    plain_text: string | null;
    content_hash: string | null;
    order: number;
    start_ms: number | null;
    end_ms: number | null;
    word_count: number;
    char_count: number;
    transcription_status: string;
}

interface VersionSummary {
    version_number: number;
    created_at: string;
    change_summary: string | null;
    title: string;
    word_count: number;
    char_count: number;
    content_hash: string;
}

interface NodeTypeOption {
    value: string;
    label: string;
}

const props = defineProps<{
    entity: Entity;
    nodes: NodeSummary[];
    content_node: ContentNode | null;
    editor_content: string;
    full_content: string;
    is_full_view: boolean;
    active_child_id: string | null;
    content_versions: VersionSummary[];
    content_versions_count: number;
    node_types: NodeTypeOption[];
    title: string;
}>();

const html = ref(props.editor_content);
const nodeTitle = ref(props.content_node?.title ?? '');
const summary = ref('');
const saveMode = ref<'autosave' | 'milestone'>('autosave');
const message = ref('');
const error = ref('');
const busy = ref(false);

const newNodeType = ref(props.node_types[0]?.value ?? 'chapter');
const newNodeTitle = ref('');
const newNodeParent = ref('');
const newNodeTime = ref('');

const newSegmentTitle = ref('');
const newSegmentStart = ref('');
const newSegmentEnd = ref('');

const editSegmentTitle = ref(props.content_node?.title ?? '');
const editSegmentStart = ref(props.content_node?.start_ms != null ? String(props.content_node.start_ms / 1000) : '');
const editSegmentEnd = ref(props.content_node?.end_ms != null ? String(props.content_node.end_ms / 1000) : '');

interface LockTarget {
    kind: 'node' | 'document';
    nodeId?: string;
    entityType?: string;
    entityId?: string;
}

interface LockLease extends LockTarget {
    token: string;
    expiresAt: string | null;
}

const lock = ref<LockLease | null>(null);
const lockState = ref<'idle' | 'acquiring' | 'held' | 'conflict' | 'lost'>('idle');
const heartbeatInterval = ref(30);
const lockExpiresAt = computed(() => lock.value?.expiresAt ?? null);

let heartbeatTimer: ReturnType<typeof setInterval> | undefined;
let lockGeneration = 0;

const activeChildId = computed(() => props.active_child_id);
const entityUrl = computed(() => {
    const segment: Record<string, string> = {
        book: 'books',
        manuscript: 'manuscripts',
        audio: 'audios',
        video: 'videos',
    };

    return `/${segment[props.entity.entity_type] ?? 'dashboard'}/${props.entity.id}`;
});

const lockLabel = computed(() => {
    switch (lockState.value) {
        case 'held':
            return 'القفل محجوز لك';
        case 'conflict':
            return 'العقدة محجوزة لمستخدم آخر';
        case 'lost':
            return 'انتهت صلاحية القفل';
        case 'idle':
            return 'لا يوجد قفل نشط';
        default:
            return 'جارٍ حجز القفل…';
    }
});
const lockClasses = computed(() => {
    if (lockState.value === 'held') return 'border-emerald-500/20 bg-emerald-500/5 text-emerald-300';
    if (lockState.value === 'idle') return 'border-white/10 bg-white/5 text-gray-400';

    return 'border-amber-500/20 bg-amber-500/5 text-amber-300';
});
const lockDot = computed(() => {
    if (lockState.value === 'held') return 'bg-emerald-400';
    if (lockState.value === 'idle') return 'bg-gray-500 animate-pulse';

    return 'bg-amber-400';
});

watch(
    () => props.editor_content,
    (value) => {
        html.value = value;
    },
);
watch(
    () => props.content_node,
    (node) => {
        nodeTitle.value = node?.title ?? '';
        editSegmentTitle.value = node?.title ?? '';
        editSegmentStart.value = node?.start_ms != null ? String(node.start_ms / 1000) : '';
        editSegmentEnd.value = node?.end_ms != null ? String(node.end_ms / 1000) : '';
    },
);

const csrfToken = () =>
    decodeURIComponent(
        document.cookie
            .split('; ')
            .find((cookie) => cookie.startsWith('XSRF-TOKEN='))
            ?.split('=')
            .slice(1)
            .join('=') ?? '',
    );

async function request(url: string, method: string, body?: unknown, keepalive = false): Promise<any> {
    const response = await fetch(url, {
        method,
        headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
            'X-XSRF-TOKEN': csrfToken(),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        keepalive,
    });
    const data = response.status === 204 ? null : await response.json().catch(() => null);

    if (!response.ok) {
        const failure: any = data ?? { message: 'تعذر إكمال الطلب.' };
        failure.status = response.status;

        throw failure;
    }

    return data;
}

function failureMessage(reason: any): string {
    if (reason?.errors) {
        return Object.values(reason.errors).flat().join(' ');
    }

    return reason?.message ?? 'تعذر إكمال الطلب.';
}

/** The lock this screen needs right now: the focused node, or the whole document. */
function lockTarget(): LockTarget | null {
    if (props.is_full_view) {
        return { kind: 'document', entityType: props.entity.entity_type, entityId: props.entity.id };
    }

    return activeChildId.value ? { kind: 'node', nodeId: activeChildId.value } : null;
}

/** Changes whenever the editor moves to another node or switches between views. */
const lockTargetKey = computed(() => {
    const target = lockTarget();

    if (!target) return '';
    if (target.kind === 'document') return `document:${target.entityType}:${target.entityId}`;

    return `node:${target.nodeId}`;
});

const nodeLockToken = computed(() =>
    lock.value?.kind === 'node' && lock.value.nodeId === activeChildId.value ? lock.value.token : null,
);
const documentLockToken = computed(() => (lock.value?.kind === 'document' ? lock.value.token : null));
const canSave = computed(() =>
    props.is_full_view ? lockState.value === 'held' && !!documentLockToken.value : lockState.value === 'held' && !!nodeLockToken.value,
);

function leaseUrl(lease: LockTarget): string {
    return lease.kind === 'document'
        ? `/api/document-locks/${lease.entityType}/${lease.entityId}`
        : `/api/studio/locks/${lease.nodeId}`;
}

function stopHeartbeat() {
    if (heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = undefined;
    }
}

function startHeartbeat(seconds: number) {
    stopHeartbeat();
    heartbeatInterval.value = seconds > 0 ? seconds : 30;
    heartbeatTimer = setInterval(() => void heartbeat(), heartbeatInterval.value * 1000);
}

async function releaseLease(target: LockTarget, token: string, keepalive = false) {
    try {
        await request(leaseUrl(target), 'DELETE', { lock_token: token }, keepalive);
    } catch {
        // The lease expires on its own; nothing else to do.
    }
}

async function releaseLock(keepalive = false) {
    const lease = lock.value;

    lockGeneration += 1;
    lock.value = null;
    lockState.value = 'idle';
    stopHeartbeat();

    if (lease) {
        await releaseLease(lease, lease.token, keepalive);
    }
}

async function acquireLock() {
    const generation = ++lockGeneration;
    const previous = lock.value;

    lock.value = null;
    stopHeartbeat();

    if (previous) {
        await releaseLease(previous, previous.token);
        if (generation !== lockGeneration) return;
    }

    const target = lockTarget();
    if (!target) {
        lockState.value = 'idle';

        return;
    }

    lockState.value = 'acquiring';

    try {
        const data =
            target.kind === 'document'
                ? await request('/api/document-locks', 'POST', {
                      entity_type: target.entityType,
                      entity_id: target.entityId,
                  })
                : await request('/api/studio/locks', 'POST', { node_id: target.nodeId });

        if (generation !== lockGeneration) {
            // The editor moved on while the request was in flight; hand the lease back.
            await releaseLease(target, data.lock_token);

            return;
        }

        lock.value = { ...target, token: data.lock_token, expiresAt: data.expires_at ?? null };
        lockState.value = 'held';
        error.value = '';
        startHeartbeat(Number(data.heartbeat_interval) || 30);
    } catch (reason: any) {
        if (generation !== lockGeneration) return;

        lockState.value = 'conflict';
        error.value = failureMessage(reason);
    }
}

async function heartbeat() {
    const lease = lock.value;
    if (!lease) return;

    const generation = lockGeneration;

    try {
        const data = await request(`${leaseUrl(lease)}/heartbeat`, 'POST', { lock_token: lease.token });

        if (generation !== lockGeneration || lock.value !== lease) return;

        lease.token = data?.lock_token ?? lease.token;
        lease.expiresAt = data?.expires_at ?? lease.expiresAt;
        lockState.value = 'held';

        const next = Number(data?.heartbeat_interval);
        if (next > 0 && next !== heartbeatInterval.value) {
            startHeartbeat(next);
        }
    } catch (reason: any) {
        if (generation !== lockGeneration || lock.value !== lease) return;

        lock.value = null;
        lockState.value = reason?.status === 423 ? 'conflict' : 'lost';
        error.value = failureMessage(reason);
        stopHeartbeat();
    }
}

watch(lockTargetKey, (key, previous) => {
    if (key !== previous) {
        void acquireLock();
    }
});

async function save() {
    busy.value = true;
    message.value = '';
    error.value = '';

    try {
        const base = `/studio/${props.entity.entity_type}/${props.entity.slug}`;
        const body = {
            content: { html: html.value },
            title: props.is_full_view ? undefined : nodeTitle.value,
            summary: summary.value || undefined,
            save_mode: saveMode.value,
            lock_token: props.is_full_view ? undefined : nodeLockToken.value,
            document_lock_token: props.is_full_view ? documentLockToken.value : undefined,
            base_content_hashes: props.is_full_view
                ? Object.fromEntries(props.nodes.map((node) => [node.id, node.content_hash]))
                : undefined,
        };
        const data = props.is_full_view
            ? await request(`${base}/save`, 'POST', body)
            : await request(`${base}/${activeChildId.value}/save`, 'POST', body);

        message.value = data?.message ?? 'تم الحفظ.';
        router.reload();
    } catch (reason: any) {
        error.value = failureMessage(reason);
    } finally {
        busy.value = false;
    }
}

async function addNode() {
    busy.value = true;
    message.value = '';
    error.value = '';

    try {
        await request(`/studio/${props.entity.entity_type}/${props.entity.slug}/nodes`, 'POST', {
            type: newNodeType.value,
            title: newNodeTitle.value,
            parent_id: newNodeParent.value || undefined,
            time: newNodeTime.value === '' ? undefined : Number(newNodeTime.value),
        });
        newNodeTitle.value = '';
        newNodeTime.value = '';
        message.value = 'تمت إضافة العقدة.';
        router.reload();
    } catch (reason: any) {
        error.value = failureMessage(reason);
    } finally {
        busy.value = false;
    }
}

async function addSegment() {
    busy.value = true;
    message.value = '';
    error.value = '';

    try {
        await request('/api/segments', 'POST', {
            entity_id: props.entity.id,
            entity_type: props.entity.entity_type,
            title: newSegmentTitle.value,
            start_time: Number(newSegmentStart.value || 0),
            end_time: newSegmentEnd.value === '' ? undefined : Number(newSegmentEnd.value),
        });
        message.value = 'تم إنشاء المقطع.';
        router.reload();
    } catch (reason: any) {
        error.value = failureMessage(reason);
    } finally {
        busy.value = false;
    }
}

async function updateSegment() {
    if (!props.content_node) return;
    busy.value = true;
    message.value = '';
    error.value = '';

    try {
        await request(`/api/segments/${props.content_node.id}`, 'PUT', {
            entity_id: props.entity.id,
            entity_type: props.entity.entity_type,
            title: editSegmentTitle.value,
            start_time: editSegmentStart.value === '' ? undefined : Number(editSegmentStart.value),
            end_time: editSegmentEnd.value === '' ? undefined : Number(editSegmentEnd.value),
        });
        message.value = 'تم تحديث المقطع.';
        router.reload();
    } catch (reason: any) {
        error.value = failureMessage(reason);
    } finally {
        busy.value = false;
    }
}

async function deleteSegment() {
    if (!props.content_node) return;
    busy.value = true;
    message.value = '';
    error.value = '';

    try {
        await request(`/api/segments/${props.content_node.id}`, 'DELETE', {
            entity_id: props.entity.id,
            entity_type: props.entity.entity_type,
        });
        message.value = 'تم حذف المقطع.';
        router.reload();
    } catch (reason: any) {
        error.value = failureMessage(reason);
    } finally {
        busy.value = false;
    }
}

async function previewVersion(versionNumber: number) {
    if (!props.content_node) return;

    try {
        const data = await request(
            `/studio/${props.entity.entity_type}/${props.entity.slug}/${props.content_node.id}/versions/${versionNumber}`,
            'GET',
        );
        html.value = data.content_html ?? '';
        message.value = `معاينة الإصدار ${versionNumber} (لم تُحفظ بعد).`;
    } catch (reason: any) {
        error.value = failureMessage(reason);
    }
}

async function restoreVersion(versionNumber: number) {
    if (!props.content_node) return;
    busy.value = true;
    message.value = '';
    error.value = '';

    try {
        await request(
            `/studio/${props.entity.entity_type}/${props.entity.slug}/${props.content_node.id}/versions/${versionNumber}/restore`,
            'POST',
            { lock_token: nodeLockToken.value },
        );
        message.value = `تم استرجاع الإصدار ${versionNumber}.`;
        router.reload();
    } catch (reason: any) {
        error.value = failureMessage(reason);
    } finally {
        busy.value = false;
    }
}

onMounted(() => {
    void acquireLock();
});

onBeforeUnmount(() => {
    stopHeartbeat();
    void releaseLock(true);
});
</script>

<style scoped>
.studio-field {
    width: 100%;
    border-radius: 0.75rem;
    border: 1px solid rgb(255 255 255 / 0.1);
    background: rgb(0 0 0 / 0.25);
    padding: 0.6rem 0.85rem;
    font-size: 0.8rem;
    color: #ededec;
    outline: none;
}

.studio-field:focus {
    border-color: rgb(16 185 129 / 0.5);
}

.studio-code {
    width: 100%;
    border-radius: 0.75rem;
    border: 1px solid rgb(255 255 255 / 0.1);
    background: rgb(0 0 0 / 0.35);
    padding: 1rem;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 0.8rem;
    line-height: 1.7;
    color: #d1d5db;
    outline: none;
}

.studio-code:focus {
    border-color: rgb(16 185 129 / 0.5);
}
</style>
