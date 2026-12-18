import { describe, expect, it } from 'vite-plus/test';

import { CustomHeading, CustomParagraph } from '../structureExtensions';

const element = (tagName: string, attributes: Record<string, string> = {}) =>
    ({
        tagName,
        getAttribute: (name: string) => attributes[name] ?? null,
    }) as unknown as HTMLElement;

const headingAttributes = () =>
    (CustomHeading.config.addAttributes as () => Record<string, any>).call({ parent: () => ({}) });

const paragraphAttributes = () =>
    (CustomParagraph.config.addAttributes as () => Record<string, any>).call({ parent: () => ({}) });

describe('structure marker schema', () => {
    it('round-trips every marker attribute through parse and render', () => {
        const attributes = headingAttributes();
        const names = ['class', 'data-id', 'data-type', 'data-segment-link', 'data-start-time', 'data-content-hash'];

        for (const name of names) {
            const attribute = attributes[name];

            expect(attribute.parseHTML(element('h2', { [name]: 'value-1' }))).toBe('value-1');
            expect(attribute.renderHTML({ [name]: 'value-1' })).toEqual({ [name]: 'value-1' });
            expect(attribute.renderHTML({ [name]: null })).toEqual({});
        }
    });

    it('does not mirror folio and page attributes', () => {
        const attributes = headingAttributes();

        expect(attributes).not.toHaveProperty('data-folio');
        expect(attributes).not.toHaveProperty('data-page');
    });

    it('parses heading markers with their level and attributes', () => {
        const rule = (CustomHeading.config.parseHTML as () => any[])()[0];
        const attrs = rule.getAttrs(
            element('h3', {
                'data-id': 'node-1',
                'data-segment-link': 'true',
                'data-start-time': '12',
                'data-content-hash': 'hash-1',
            }),
        );

        expect(attrs).toEqual({
            level: 3,
            class: null,
            'data-id': 'node-1',
            'data-type': null,
            'data-segment-link': 'true',
            'data-start-time': '12',
            'data-content-hash': 'hash-1',
        });
    });

    it('parses paragraph markers', () => {
        const rule = (CustomParagraph.config.parseHTML as () => any[])()[0];
        const attrs = rule.getAttrs(
            element('p', {
                class: 'structure-marker-text',
                'data-id': 'p-1',
                'data-type': 'section',
            }),
        );

        expect(attrs).toMatchObject({
            class: 'structure-marker-text',
            'data-id': 'p-1',
            'data-type': 'section',
        });
        expect(paragraphAttributes()).toHaveProperty('data-id');
    });
});
