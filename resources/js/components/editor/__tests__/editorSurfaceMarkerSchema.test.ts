// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vite-plus/test';

import EditorSurface from '../EditorSurface.vue';

describe('EditorSurface marker schema', () => {
    it('round-trips structural marker attributes through getHTML', async () => {
        const wrapper = mount(EditorSurface, {
            props: { modelValue: '<p>start</p>' },
            attachTo: document.body,
            global: { stubs: { DragHandleMenu: true } },
        });

        await vi.waitFor(() => {
            const exposed = (wrapper.vm as unknown as { editor?: unknown }).editor;

            if (!exposed) {
                throw new Error('editor not ready');
            }
        });

        const exposed = (wrapper.vm as unknown as { editor: { value?: unknown } }).editor;
        const editor = (exposed.value ?? exposed) as {
            commands: {
                insertMarkerNode: (
                    type: string,
                    title: string,
                    metadata: Record<string, unknown>,
                ) => void;
            };
            getHTML: () => string;
        };

        editor.commands.insertMarkerNode('chapter', 'عنوان', {
            level: 2,
            id: 'node-1',
            time: 12,
            contentHash: 'hash-1',
        });

        const html = editor.getHTML();

        expect(html).toContain('data-id="node-1"');
        expect(html).toContain('data-segment-link="true"');
        expect(html).toContain('data-start-time="12"');
        expect(html).toContain('data-content-hash="hash-1"');
        expect(html).toMatch(/<h2[^>]*structure-marker/);

        wrapper.unmount();
    });
});
