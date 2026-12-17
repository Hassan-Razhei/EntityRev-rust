<script setup lang="ts">
// ─── Player icons ─────────────────────────────────────────────────────────
// Inline SVG icon set for the player. Shapes are local data rendered through
// literal SVG elements, so no v-html is involved and no icon dependency is
// needed.

import { computed } from 'vue';

type IconTag = 'path' | 'circle' | 'rect' | 'line' | 'polyline' | 'polygon';

interface IconShape {
    tag: IconTag;
    attrs: Record<string, string | number>;
}

const path = (d: string, extra: Record<string, string | number> = {}): IconShape => ({
    tag: 'path',
    attrs: { d, ...extra },
});

const ICONS: Record<string, IconShape[]> = {
    pin: [
        path('M12 17v5'),
        path(
            'M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z',
        ),
    ],
    'pin-off': [
        path('M12 17v5'),
        path('M15 9.34V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H7.89'),
        path('m2 2 20 20'),
        path('M9 9v1.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h11'),
    ],
    minus: [path('M5 12h14')],
    plus: [path('M5 12h14'), path('M12 5v14')],
    square: [{ tag: 'rect', attrs: { width: 18, height: 18, x: 3, y: 3, rx: 2 } }],
    x: [path('M18 6 6 18'), path('m6 6 12 12')],
    'chevron-down': [path('m6 9 6 6 6-6')],
    'chevron-right': [path('m9 18 6-6-6-6')],
    maximize: [
        { tag: 'polyline', attrs: { points: '15 3 21 3 21 9' } },
        { tag: 'polyline', attrs: { points: '9 21 3 21 3 15' } },
        { tag: 'line', attrs: { x1: 21, x2: 14, y1: 3, y2: 10 } },
        { tag: 'line', attrs: { x1: 3, x2: 10, y1: 21, y2: 14 } },
    ],
    minimize: [
        { tag: 'polyline', attrs: { points: '4 14 10 14 10 20' } },
        { tag: 'polyline', attrs: { points: '20 10 14 10 14 4' } },
        { tag: 'line', attrs: { x1: 14, x2: 21, y1: 10, y2: 3 } },
        { tag: 'line', attrs: { x1: 3, x2: 10, y1: 21, y2: 14 } },
    ],
    stretch: [path('M4 12h16'), path('m8 8-4 4 4 4'), path('m16 8 4 4-4 4')],
    play: [{ tag: 'polygon', attrs: { points: '6 3 20 12 6 21 6 3', fill: 'currentColor', stroke: 'none' } }],
    pause: [
        { tag: 'rect', attrs: { x: 14, y: 4, width: 4, height: 16, rx: 1, fill: 'currentColor', stroke: 'none' } },
        { tag: 'rect', attrs: { x: 6, y: 4, width: 4, height: 16, rx: 1, fill: 'currentColor', stroke: 'none' } },
    ],
    'skip-back': [
        { tag: 'polygon', attrs: { points: '19 20 9 12 19 4 19 20' } },
        { tag: 'line', attrs: { x1: 5, x2: 5, y1: 19, y2: 5 } },
    ],
    'skip-forward': [
        { tag: 'polygon', attrs: { points: '5 4 15 12 5 20 5 4' } },
        { tag: 'line', attrs: { x1: 19, x2: 19, y1: 5, y2: 19 } },
    ],
    'volume-on': [
        { tag: 'polygon', attrs: { points: '11 5 6 9 2 9 2 15 6 15 11 19 11 5' } },
        path('M15.54 8.46a5 5 0 0 1 0 7.07'),
        path('M19.07 4.93a10 10 0 0 1 0 14.14'),
    ],
    'volume-off': [
        { tag: 'polygon', attrs: { points: '11 5 6 9 2 9 2 15 6 15 11 19 11 5' } },
        { tag: 'line', attrs: { x1: 22, x2: 16, y1: 9, y2: 15 } },
        { tag: 'line', attrs: { x1: 16, x2: 22, y1: 9, y2: 15 } },
    ],
    repeat: [
        path('m17 2 4 4-4 4'),
        path('M3 11v-1a4 4 0 0 1 4-4h14'),
        path('m7 22-4-4 4-4'),
        path('M21 13v1a4 4 0 0 1-4 4H3'),
    ],
    'panel-open': [
        { tag: 'rect', attrs: { width: 18, height: 18, x: 3, y: 3, rx: 2 } },
        path('M15 3v18'),
        path('m8 9 3 3-3 3'),
    ],
    'panel-close': [
        { tag: 'rect', attrs: { width: 18, height: 18, x: 3, y: 3, rx: 2 } },
        path('M15 3v18'),
        path('m10 15-3-3 3-3'),
    ],
    music: [
        path('M9 18V5l12-2v13'),
        { tag: 'circle', attrs: { cx: 6, cy: 18, r: 3 } },
        { tag: 'circle', attrs: { cx: 18, cy: 16, r: 3 } },
    ],
    check: [path('M20 6 9 17l-5-5')],
    edit: [path('M12 20h9'), path('M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z')],
    trash: [
        path('M3 6h18'),
        path('M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6'),
        path('M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2'),
        { tag: 'line', attrs: { x1: 10, x2: 10, y1: 11, y2: 17 } },
        { tag: 'line', attrs: { x1: 14, x2: 14, y1: 11, y2: 17 } },
    ],
    keyboard: [
        { tag: 'rect', attrs: { width: 20, height: 16, x: 2, y: 4, rx: 2 } },
        path('M6 8h.01'),
        path('M10 8h.01'),
        path('M14 8h.01'),
        path('M18 8h.01'),
        path('M8 12h.01'),
        path('M12 12h.01'),
        path('M16 12h.01'),
        path('M7 16h10'),
    ],
    rotate: [path('M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8'), path('M3 3v5h5')],
    info: [{ tag: 'circle', attrs: { cx: 12, cy: 12, r: 10 } }, path('M12 16v-4'), path('M12 8h.01')],
    monitor: [
        { tag: 'rect', attrs: { width: 20, height: 14, x: 2, y: 3, rx: 2 } },
        { tag: 'line', attrs: { x1: 8, x2: 16, y1: 21, y2: 21 } },
        { tag: 'line', attrs: { x1: 12, x2: 12, y1: 17, y2: 21 } },
    ],
    layers: [
        path(
            'm12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z',
        ),
        path('m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65'),
        path('m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65'),
    ],
};

const props = defineProps<{ name: string }>();

const shapes = computed<IconShape[]>(() => ICONS[props.name] ?? []);
</script>

<template>
    <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
    >
        <template v-for="(shape, index) in shapes" :key="index">
            <path v-if="shape.tag === 'path'" v-bind="shape.attrs" />
            <circle v-else-if="shape.tag === 'circle'" v-bind="shape.attrs" />
            <rect v-else-if="shape.tag === 'rect'" v-bind="shape.attrs" />
            <line v-else-if="shape.tag === 'line'" v-bind="shape.attrs" />
            <polyline v-else-if="shape.tag === 'polyline'" v-bind="shape.attrs" />
            <polygon v-else-if="shape.tag === 'polygon'" v-bind="shape.attrs" />
        </template>
    </svg>
</template>
