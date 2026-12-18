// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import { useEditorPanels } from '../../editorPanels';
import EditorToolbar from '../EditorToolbar.vue';

const groupStubs = {
    FormattingGroup: true,
    HistoryGroup: true,
    StructureGroup: true,
    ListGroup: true,
    TextAlignGroup: true,
    BlockGroup: true,
    InsertGroup: true,
    HeritageGroup: true,
    ScientificGroup: true,
    ToolbarDivider: true,
};

describe('EditorToolbar document surface', () => {
    const panels = useEditorPanels();

    beforeEach(() => {
        panels.close();
    });

    it('renders the export control and opens the export panel', async () => {
        const wrapper = mount(EditorToolbar, {
            global: { stubs: groupStubs },
        });

        const exportButton = wrapper.find('button[title="تصدير المستند"]');

        expect(exportButton.exists()).toBe(true);

        await exportButton.trigger('click');

        expect(panels.activePanel.value).toBe('export');
    });

    it('renders the toolbar with its accessible label', () => {
        const wrapper = mount(EditorToolbar, {
            global: { stubs: groupStubs },
        });

        expect(wrapper.find('[role="toolbar"]').attributes('aria-label')).toBe('شريط أدوات المحرر');
        expect(wrapper.find('[role="toolbar"]').attributes('dir')).toBe('rtl');
    });
});
