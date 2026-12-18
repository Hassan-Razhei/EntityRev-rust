import { effectScope, type EffectScope } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import { useEditorStore } from '../editorStore';
import { useEditorSave } from '../useEditorSave';

const NODE_ID = '11111111-1111-4111-8111-111111111111';

let scope: EffectScope;
let editorSave: ReturnType<typeof useEditorSave>;

const store = () => useEditorStore();

const loadNode = (nodeId = NODE_ID) =>
    store().loadDocument(
        { id: 'entity-1', slug: 'book-one', children: [{ id: nodeId }] },
        { id: nodeId, title: 'فصل', content: '<p>old</p>' },
    );

beforeEach(() => {
    vi.useFakeTimers();

    loadNode();
    store().isSaving = false;
    vi.spyOn(store(), 'save').mockResolvedValue(true);

    scope = effectScope();
    editorSave = scope.run(() => useEditorSave())!;
});

afterEach(() => {
    editorSave.stopAutoSave();
    store().loadDocument(null, null);
    scope.stop();
    vi.useRealTimers();
});

describe('useEditorSave save modes', () => {
    it('delegates manual saves as milestones', async () => {
        await expect(editorSave.save({ mode: 'milestone' })).resolves.toBe(true);

        expect(store().save).toHaveBeenCalledTimes(1);
        expect(store().save).toHaveBeenCalledWith({ mode: 'milestone' });
    });

    it('runs the auto-save interval as autosave when there are unsaved changes', () => {
        store().updateContent('<p>new</p>');

        editorSave.startAutoSave();
        vi.advanceTimersByTime(30_000);

        expect(store().save).toHaveBeenCalledTimes(1);
        expect(store().save).toHaveBeenCalledWith({ mode: 'autosave', silent: true });
    });

    it('does not auto-save while a save is already in progress', () => {
        store().updateContent('<p>new</p>');
        store().isSaving = true;

        editorSave.startAutoSave();
        vi.advanceTimersByTime(30_000);

        expect(store().save).not.toHaveBeenCalled();
    });

    it('does not auto-save before a document is loaded', () => {
        store().updateContent('<p>new</p>');
        store().currentContentNode = null;

        editorSave.startAutoSave();
        vi.advanceTimersByTime(30_000);

        expect(store().save).not.toHaveBeenCalled();

        loadNode();
        store().currentEntity = null;
        store().updateContent('<p>newer</p>');
        vi.advanceTimersByTime(30_000);

        expect(store().save).not.toHaveBeenCalled();
    });

    it('does not auto-save an ephemeral node', () => {
        loadNode('seg-1700000000000');
        store().updateContent('<p>local</p>');

        editorSave.startAutoSave();
        vi.advanceTimersByTime(30_000);

        expect(store().save).not.toHaveBeenCalled();
    });

    it('does not auto-save a node whose id is not a lockable UUID', () => {
        loadNode('chapter-one');
        store().updateContent('<p>new</p>');

        editorSave.startAutoSave();
        vi.advanceTimersByTime(30_000);

        expect(store().save).not.toHaveBeenCalled();
    });

    it('stops the auto-save interval', () => {
        store().updateContent('<p>new</p>');

        editorSave.startAutoSave();
        editorSave.stopAutoSave();
        vi.advanceTimersByTime(30_000);

        expect(store().save).not.toHaveBeenCalled();
    });

    it('flushes only when there are unsaved changes', async () => {
        await expect(editorSave.flush()).resolves.toBe(false);
        expect(store().save).not.toHaveBeenCalled();

        store().updateContent('<p>new</p>');

        await expect(editorSave.flush()).resolves.toBe(true);
        expect(store().save).toHaveBeenCalledWith({ mode: 'autosave', silent: true });
    });
});
