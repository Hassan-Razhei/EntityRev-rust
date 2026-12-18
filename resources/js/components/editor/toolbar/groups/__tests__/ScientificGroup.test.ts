// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import { useEditorStore } from '../../../../../composables/editorStore';
import ScientificGroup from '../ScientificGroup.vue';
import ToolbarButton from '../../ToolbarButton.vue';

const NODE_ID = '11111111-1111-4111-8111-111111111111';

const makeEditor = () => {
    const inserts: unknown[] = [];
    const chain: Record<string, unknown> = {
        focus: () => chain,
        insertFootnote: (attributes: unknown) => {
            inserts.push(attributes);

            return chain;
        },
        run: () => true,
    };

    const editor = {
        on: vi.fn(),
        off: vi.fn(),
        isActive: vi.fn(() => true),
        chain: () => chain,
    };

    return { editor, inserts };
};

describe('ScientificGroup', () => {
    const store = useEditorStore();

    beforeEach(() => {
        store.setEditor(null);
        store.revision = 0;
    });

    afterEach(() => {
        store.setEditor(null);
    });

    it('passes the active toolbar prop and forwards the footnote type', async () => {
        const { editor, inserts } = makeEditor();
        store.setEditor(editor as never);

        const wrapper = mount(ScientificGroup);
        const button = wrapper.findComponent(ToolbarButton);

        expect(button.props('active')).toBe(true);
        expect(editor.isActive).toHaveBeenCalledWith('scientificFootnote', {});

        await button.trigger('click');

        expect(inserts).toEqual([{ type: 'comment' }]);
    });

    it('marks the button inactive when the footnote mark is not selected', () => {
        const { editor } = makeEditor();
        editor.isActive.mockReturnValue(false);
        store.setEditor(editor as never);

        const wrapper = mount(ScientificGroup);

        expect(wrapper.findComponent(ToolbarButton).props('active')).toBe(false);
    });

    it('reports an inactive button without a live editor', () => {
        const wrapper = mount(ScientificGroup);

        expect(wrapper.findComponent(ToolbarButton).props('active')).toBe(false);
    });
});
