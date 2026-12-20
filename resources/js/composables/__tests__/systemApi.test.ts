import { describe, expect, it } from 'vite-plus/test';

import * as systemApi from '../systemApi';
import * as useHttp from '../useHttp';

describe('systemApi', () => {
    it('re-exports the shared HTTP helpers unchanged', () => {
        expect(systemApi.csrfToken).toBe(useHttp.csrfToken);
        expect(systemApi.failureMessage).toBe(useHttp.failureMessage);
        expect(systemApi.request).toBe(useHttp.request);
    });

    it('exposes the whitelisted command output contract', () => {
        const output: systemApi.CommandOutput = {
            command: 'php artisan about',
            label: 'حالة النظام',
            output: 'ok',
        };

        expect(output).toEqual({
            command: 'php artisan about',
            label: 'حالة النظام',
            output: 'ok',
        });
    });
});
