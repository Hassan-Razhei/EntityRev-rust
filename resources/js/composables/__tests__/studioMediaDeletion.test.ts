import { describe, expect, it, vi } from 'vite-plus/test';

import { STUDIO_MEDIA_DELETED_PROPS, reloadAfterMediaDeletion } from '../studioMediaDeletion';

describe('Studio media deletion reload', () => {
    it('reloads the studio props without navigating away', () => {
        const router = {
            reload: vi.fn(),
            visit: vi.fn(),
        };

        reloadAfterMediaDeletion(router);

        expect(router.reload).toHaveBeenCalledTimes(1);
        expect(router.reload).toHaveBeenCalledWith({
            only: [...STUDIO_MEDIA_DELETED_PROPS],
        });
        expect(router.visit).not.toHaveBeenCalled();
    });

    it('refreshes the active node identity along with the content', () => {
        expect(STUDIO_MEDIA_DELETED_PROPS).toEqual(
            expect.arrayContaining(['entity', 'nodes', 'content_node', 'editor_content', 'active_child_id']),
        );
    });
});
