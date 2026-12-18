// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import { useEditorStore } from '../../../../../composables/editorStore';
import { useEditorPanels } from '../../../editorPanels';
import BlockGroup from '../BlockGroup.vue';
import FormattingGroup from '../FormattingGroup.vue';
import HeritageGroup from '../HeritageGroup.vue';
import StructureGroup from '../StructureGroup.vue';
import TextAlignGroup from '../TextAlignGroup.vue';
import ToolbarButton from '../../ToolbarButton.vue';

interface ChainCall {
    method: string;
    args: unknown[];
}

const makeEditor = (active = false) => {
    const calls: ChainCall[] = [];
    const chain: Record<string, unknown> = new Proxy(
        {},
        {
            get: (_target, property: string) => {
                if (property === 'run') {
                    return () => true;
                }

                return (...args: unknown[]) => {
                    calls.push({ method: property, args });

                    return chain;
                };
            },
        },
    );

    return {
        calls,
        editor: {
            on: vi.fn(),
            off: vi.fn(),
            isActive: vi.fn(() => active),
            chain: () => chain,
        },
    };
};

const methods = (calls: ChainCall[]) => calls.map((call) => call.method);

describe('Editor toolbar groups', () => {
    const store = useEditorStore();
    const panels = useEditorPanels();

    beforeEach(() => {
        store.setEditor(null);
        store.revision = 0;
        panels.close();
    });

    afterEach(() => {
        store.setEditor(null);
        panels.close();
    });

    it('wires formatting buttons to their commands', async () => {
        const { editor, calls } = makeEditor(true);
        store.setEditor(editor as never);

        const wrapper = mount(FormattingGroup);

        for (const button of wrapper.findAllComponents(ToolbarButton)) {
            await button.trigger('click');
        }

        expect(methods(calls)).toEqual(
            expect.arrayContaining(['toggleBold', 'toggleItalic', 'toggleStrike', 'toggleCode']),
        );
        expect(methods(calls)).toEqual(expect.arrayContaining(['unsetAllMarks', 'clearNodes']));
        expect(wrapper.findAllComponents(ToolbarButton)[0].props('active')).toBe(true);
    });

    it('wires block commands', async () => {
        const { editor, calls } = makeEditor();
        store.setEditor(editor as never);

        const wrapper = mount(BlockGroup);

        for (const button of wrapper.findAllComponents(ToolbarButton)) {
            await button.trigger('click');
        }

        expect(methods(calls)).toEqual(
            expect.arrayContaining(['toggleBlockquote', 'toggleCodeBlock', 'setHorizontalRule']),
        );
    });

    it('wires every alignment command', async () => {
        const { editor, calls } = makeEditor();
        store.setEditor(editor as never);

        const wrapper = mount(TextAlignGroup);

        for (const button of wrapper.findAllComponents(ToolbarButton)) {
            await button.trigger('click');
        }

        const alignments = calls
            .filter((call) => call.method === 'setTextAlign')
            .map((call) => call.args[0]);

        expect(alignments).toEqual(['right', 'center', 'left', 'justify']);
        expect(editor.isActive).toHaveBeenCalledWith('paragraph', { textAlign: 'right' });
        expect(editor.isActive).toHaveBeenCalledWith('heading', { textAlign: 'right' });
    });

    it('opens the structure menu and wires paragraph and heading commands', async () => {
        const { editor, calls } = makeEditor();
        store.setEditor(editor as never);

        const wrapper = mount(StructureGroup, { attachTo: document.body });

        await wrapper.findComponent(ToolbarButton).trigger('click');

        const items = wrapper.findAll('[role="menuitem"]');

        await items[0].trigger('click');
        expect(methods(calls)).toContain('setParagraph');

        await wrapper.findComponent(ToolbarButton).trigger('click');
        await wrapper.findAll('[role="menuitem"]')[2].trigger('click');

        expect(calls).toContainEqual({ method: 'toggleHeading', args: [{ level: 2 }] });

        wrapper.unmount();
    });

    it('opens the heritage panels instead of dispatching commands', async () => {
        const { editor } = makeEditor();
        store.setEditor(editor as never);

        const wrapper = mount(HeritageGroup);
        const buttons = wrapper.findAllComponents(ToolbarButton);

        await buttons[0].trigger('click');
        expect(panels.activePanel.value).toBe('poetry');

        await buttons[1].trigger('click');
        expect(panels.activePanel.value).toBe('quran');
    });
});
