<script setup lang="ts">
// ─── Drag handle menu ────────────────────────────────────────────────────
// Floating handle that follows the hovered block and offers the block-level
// actions the reference menu implied: convert, reorder, duplicate, delete.

import type { Editor } from '@tiptap/core';
import type { Level } from '@tiptap/extension-heading';
import { Fragment, type Node as ProseMirrorNode } from '@tiptap/pm/model';
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';

const props = defineProps<{ editor: Editor }>();

interface Anchor {
    pos: number;
    top: number;
    left: number;
}

const BLOCK_SELECTOR = 'p, h1, h2, h3, h4, h5, h6, pre';

const anchor = ref<Anchor | null>(null);
const isOpen = ref(false);

let hideTimer: ReturnType<typeof setTimeout> | null = null;

const cancelHide = (): void => {
    if (hideTimer) {
        clearTimeout(hideTimer);
        hideTimer = null;
    }
};

const block = computed<ProseMirrorNode | null>(() =>
    anchor.value ? props.editor.state.doc.nodeAt(anchor.value.pos) : null,
);

const isTextBlock = computed<boolean>(() => {
    const name = block.value?.type.name;

    return name === 'paragraph' || name === 'heading';
});

/** Start position of the block element, independent of nesting depth. */
function blockStart(element: HTMLElement): number | null {
    try {
        const raw = props.editor.view.posAtDOM(element, 0);
        const $pos = props.editor.state.doc.resolve(raw);

        return $pos.depth > 0 ? $pos.before($pos.depth) : null;
    } catch {
        return null;
    }
}

function blockFrom(target: EventTarget | null): HTMLElement | null {
    if (!(target instanceof HTMLElement)) {
        return null;
    }

    const element = target.closest(BLOCK_SELECTOR);

    if (!(element instanceof HTMLElement) || !props.editor.view.dom.contains(element)) {
        return null;
    }

    return element;
}

function onPointerMove(event: PointerEvent): void {
    cancelHide();

    if (isOpen.value) {
        return;
    }

    const element = blockFrom(event.target);

    if (!element) {
        anchor.value = null;

        return;
    }

    const pos = blockStart(element);

    if (pos === null || anchor.value?.pos === pos) {
        return;
    }

    const rect = element.getBoundingClientRect();
    anchor.value = {
        pos,
        top: Math.max(4, rect.top),
        left: Math.max(4, rect.left - 34),
    };
}

function onPointerLeave(): void {
    if (isOpen.value) {
        return;
    }

    // The handle sits outside the editable DOM, so leaving the editor while
    // moving towards it must not hide it immediately.
    cancelHide();
    hideTimer = setTimeout(() => {
        hideTimer = null;
        anchor.value = null;
    }, 150);
}

function onScroll(): void {
    if (!isOpen.value) {
        anchor.value = null;
    }
}

function hide(): void {
    isOpen.value = false;
    anchor.value = null;
}

function toggleMenu(): void {
    isOpen.value = !isOpen.value;
}

function selectRange(): boolean {
    if (!anchor.value) {
        return false;
    }

    return props.editor
        .chain()
        .focus()
        .setTextSelection(anchor.value.pos + 1)
        .run();
}

function convertToParagraph(): void {
    if (!isTextBlock.value) {
        return;
    }

    selectRange();
    props.editor.chain().focus().setParagraph().run();
    hide();
}

function convertToHeading(level: Level): void {
    if (!isTextBlock.value) {
        return;
    }

    selectRange();
    props.editor.chain().focus().toggleHeading({ level }).run();
    hide();
}

function duplicateBlock(): void {
    if (!anchor.value) {
        return;
    }

    const { state, view } = props.editor;
    const node = state.doc.nodeAt(anchor.value.pos);

    if (!node) {
        return;
    }

    view.dispatch(state.tr.insert(anchor.value.pos + node.nodeSize, node.copy(node.content)));
    hide();
}

function deleteBlock(): void {
    if (!anchor.value) {
        return;
    }

    const { state, view } = props.editor;
    const node = state.doc.nodeAt(anchor.value.pos);

    if (!node) {
        return;
    }

    view.dispatch(state.tr.delete(anchor.value.pos, anchor.value.pos + node.nodeSize));
    hide();
}

function moveBlock(direction: -1 | 1): void {
    if (!anchor.value) {
        return;
    }

    const { state, view } = props.editor;
    const pos = anchor.value.pos;
    const $pos = state.doc.resolve(pos);
    const parent = $pos.parent;
    const index = $pos.index();
    const node = parent.child(index);
    const targetIndex = index + direction;

    if (targetIndex < 0 || targetIndex >= parent.childCount) {
        return;
    }

    const target = parent.child(targetIndex);

    if (direction === -1) {
        const from = pos - target.nodeSize;
        view.dispatch(state.tr.replaceWith(from, pos + node.nodeSize, Fragment.fromArray([node, target])));
        anchor.value = { ...anchor.value, pos: from };
    } else {
        const to = pos + node.nodeSize + target.nodeSize;
        view.dispatch(state.tr.replaceWith(pos, to, Fragment.fromArray([target, node])));
        anchor.value = { ...anchor.value, pos: pos + target.nodeSize };
    }
}

let attachedDom: HTMLElement | null = null;

const editorDom = (): HTMLElement | null => {
    if (!props.editor || props.editor.isDestroyed) {
        return null;
    }

    try {
        return props.editor.view.dom;
    } catch {
        return null;
    }
};

onMounted(() => {
    attachedDom = editorDom();

    if (attachedDom) {
        attachedDom.addEventListener('pointermove', onPointerMove);
        attachedDom.addEventListener('pointerleave', onPointerLeave);
    }

    window.addEventListener('scroll', onScroll, true);
});

onBeforeUnmount(() => {
    cancelHide();

    if (attachedDom) {
        attachedDom.removeEventListener('pointermove', onPointerMove);
        attachedDom.removeEventListener('pointerleave', onPointerLeave);
        attachedDom = null;
    }

    window.removeEventListener('scroll', onScroll, true);
});
</script>

<template>
    <Teleport to="body">
        <div
            v-if="anchor"
            class="fixed z-40"
            :style="{ top: `${anchor.top}px`, left: `${anchor.left}px` }"
            dir="rtl"
            @pointerenter="cancelHide"
        >
            <button
                type="button"
                class="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-xs text-gray-500 transition hover:bg-white/10 hover:text-gray-200"
                title="أدوات الكتلة"
                aria-label="أدوات الكتلة"
                @mousedown.prevent
                @click="toggleMenu"
            >
                ⋮⋮
            </button>

            <div
                v-if="isOpen"
                class="absolute top-0 left-full ml-1 flex w-36 flex-col gap-0.5 rounded-lg border border-gray-800 bg-[#1b1b1b] p-1 shadow-2xl"
                role="menu"
                aria-label="أدوات الكتلة"
            >
                <button
                    v-if="isTextBlock"
                    type="button"
                    role="menuitem"
                    class="rounded-md px-2 py-1 text-right text-xs text-gray-300 transition hover:bg-white/10 hover:text-white"
                    @click="convertToParagraph"
                >
                    فقرة عادية
                </button>
                <button
                    v-if="isTextBlock"
                    type="button"
                    role="menuitem"
                    class="rounded-md px-2 py-1 text-right text-xs text-gray-300 transition hover:bg-white/10 hover:text-white"
                    @click="convertToHeading(1)"
                >
                    عنوان ١
                </button>
                <button
                    v-if="isTextBlock"
                    type="button"
                    role="menuitem"
                    class="rounded-md px-2 py-1 text-right text-xs text-gray-300 transition hover:bg-white/10 hover:text-white"
                    @click="convertToHeading(2)"
                >
                    عنوان ٢
                </button>

                <div class="my-0.5 h-px bg-gray-800" />

                <button
                    type="button"
                    role="menuitem"
                    class="rounded-md px-2 py-1 text-right text-xs text-gray-300 transition hover:bg-white/10 hover:text-white"
                    @click="moveBlock(-1)"
                >
                    تحريك لأعلى ▲
                </button>
                <button
                    type="button"
                    role="menuitem"
                    class="rounded-md px-2 py-1 text-right text-xs text-gray-300 transition hover:bg-white/10 hover:text-white"
                    @click="moveBlock(1)"
                >
                    تحريك لأسفل ▼
                </button>
                <button
                    type="button"
                    role="menuitem"
                    class="rounded-md px-2 py-1 text-right text-xs text-gray-300 transition hover:bg-white/10 hover:text-white"
                    @click="duplicateBlock"
                >
                    تكرار
                </button>
                <button
                    type="button"
                    role="menuitem"
                    class="rounded-md px-2 py-1 text-right text-xs text-red-400 transition hover:bg-red-500/10"
                    @click="deleteBlock"
                >
                    حذف
                </button>
            </div>
        </div>

        <div v-if="isOpen" class="fixed inset-0 z-30" aria-hidden="true" @click="hide"></div>
    </Teleport>
</template>
