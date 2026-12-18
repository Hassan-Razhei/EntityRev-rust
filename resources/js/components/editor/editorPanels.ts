// ─── Editor panel bridge ──────────────────────────────────────────────────
// Shared open/close state for the heritage and export dialogs, so toolbar
// buttons and the editor surface never have to prop-drill through the page.

import { ref } from 'vue';

export type EditorPanelName = 'poetry' | 'quran' | 'export';

const activePanel = ref<EditorPanelName | null>(null);

export function useEditorPanels() {
    const open = (panel: EditorPanelName): void => {
        activePanel.value = panel;
    };

    const close = (): void => {
        activePanel.value = null;
    };

    return { activePanel, open, close };
}
