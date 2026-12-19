import { describe, expect, it } from 'vite-plus/test';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';

import {
    LEGACY_NAMING_EXCEPTIONS,
    MODULE_OWNERSHIP,
    NAMING_PATTERNS,
    isAllowedImportDirection,
    moduleCategory,
    type ModuleCategory,
} from '../ownershipMap';

const SOURCE_ROOT = resolve(process.cwd(), 'resources/js');

const walk = (dir: string): string[] =>
    readdirSync(dir).flatMap((entry) => {
        const path = join(dir, entry);

        return statSync(path).isDirectory() ? walk(path) : [path];
    });

const toPosix = (path: string) => relative(SOURCE_ROOT, path).split(sep).join('/');

const allModules = walk(SOURCE_ROOT)
    .filter((path) => /\.(ts|vue)$/.test(path))
    .map(toPosix)
    .sort();

const isTestModule = (file: string) => file.split('/').includes('__tests__');
const sourceFiles = allModules.filter((file) => !isTestModule(file));
const testFiles = allModules.filter((file) => isTestModule(file) && file.endsWith('.test.ts'));

interface ModuleEdge {
    readonly from: string;
    readonly to: string;
}

interface ImportViolation extends ModuleEdge {
    readonly edge: string;
}

interface ArchitectureAllowlistEntry extends ModuleEdge {
    readonly edge: string;
}

// ─── Ratchet allowlist ─────────────────────────────────────────────────────
// These are the existing cross-domain imports captured when the ownership map
// was introduced. New violations are forbidden: fix them instead of adding an
// entry. As domains are cleaned up, delete the matching entry here and keep
// the baseline count in sync (it may only shrink).
const ARCHITECTURE_ALLOWLIST: readonly ArchitectureAllowlistEntry[] = [
    // page:resources -> layouts (58)
    { from: 'pages/Activities/Index.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Activities/Show.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Authors/Create.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Authors/Edit.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Authors/Index.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Authors/Show.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Bookers/Create.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Bookers/Edit.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Bookers/Index.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Bookers/Show.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Books/Create.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Books/Edit.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Books/Index.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Books/Show.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Categories/Create.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Categories/Edit.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Categories/Index.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Categories/Show.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Collections/Create.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Collections/Edit.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Collections/Index.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Collections/Show.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Comments/Create.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Comments/Edit.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Comments/Index.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Comments/Show.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Dashboard.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Deletions/Index.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Deletions/Show.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Languages/Create.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Languages/Edit.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Languages/Index.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Languages/Show.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Notes/Create.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Notes/Edit.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Notes/Index.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Notes/Show.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Publishers/Create.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Publishers/Edit.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Publishers/Index.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Publishers/Show.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Search/Index.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Series/Create.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Series/Edit.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Series/Index.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Series/Show.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Shelves/Create.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Shelves/Edit.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Shelves/Index.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Shelves/Show.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Tags/Create.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Tags/Edit.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Tags/Index.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Tags/Show.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Topics/Create.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Topics/Edit.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Topics/Index.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },
    { from: 'pages/Topics/Show.vue', to: 'layouts/AppLayout.vue', edge: 'page:resources -> layouts' },

    // page:cockpit -> composable:table (8)
    { from: 'pages/AdminDashboard/assets/library.ts', to: 'composables/tableContracts.ts', edge: 'page:cockpit -> composable:table' },
    { from: 'pages/AdminDashboard/assets/people.ts', to: 'composables/tableContracts.ts', edge: 'page:cockpit -> composable:table' },
    { from: 'pages/AdminDashboard/assets/studio.ts', to: 'composables/tableContracts.ts', edge: 'page:cockpit -> composable:table' },
    { from: 'pages/AdminDashboard/assets/system.ts', to: 'composables/tableContracts.ts', edge: 'page:cockpit -> composable:table' },
    { from: 'pages/AdminDashboard/assets/taxonomy.ts', to: 'composables/tableContracts.ts', edge: 'page:cockpit -> composable:table' },
    { from: 'pages/AdminDashboard/views/LibraryView.vue', to: 'composables/tableContracts.ts', edge: 'page:cockpit -> composable:table' },
    { from: 'pages/AdminDashboard/views/PeopleView.vue', to: 'composables/tableContracts.ts', edge: 'page:cockpit -> composable:table' },
    { from: 'pages/AdminDashboard/views/TaxonomyView.vue', to: 'composables/tableContracts.ts', edge: 'page:cockpit -> composable:table' },

    // page:player -> layouts (8)
    { from: 'pages/Audios/Create.vue', to: 'layouts/AppLayout.vue', edge: 'page:player -> layouts' },
    { from: 'pages/Audios/Edit.vue', to: 'layouts/AppLayout.vue', edge: 'page:player -> layouts' },
    { from: 'pages/Audios/Index.vue', to: 'layouts/AppLayout.vue', edge: 'page:player -> layouts' },
    { from: 'pages/Audios/Show.vue', to: 'layouts/AppLayout.vue', edge: 'page:player -> layouts' },
    { from: 'pages/Videos/Create.vue', to: 'layouts/AppLayout.vue', edge: 'page:player -> layouts' },
    { from: 'pages/Videos/Edit.vue', to: 'layouts/AppLayout.vue', edge: 'page:player -> layouts' },
    { from: 'pages/Videos/Index.vue', to: 'layouts/AppLayout.vue', edge: 'page:player -> layouts' },
    { from: 'pages/Videos/Show.vue', to: 'layouts/AppLayout.vue', edge: 'page:player -> layouts' },

    // page:cockpit -> component:table (6)
    { from: 'pages/AdminDashboard/views/LibraryView.vue', to: 'components/table/AssetTable.vue', edge: 'page:cockpit -> component:table' },
    { from: 'pages/AdminDashboard/views/PeopleView.vue', to: 'components/table/AssetTable.vue', edge: 'page:cockpit -> component:table' },
    { from: 'pages/AdminDashboard/views/StudioView.vue', to: 'components/table/AssetTable.vue', edge: 'page:cockpit -> component:table' },
    { from: 'pages/AdminDashboard/views/SystemView.vue', to: 'components/table/AssetTable.vue', edge: 'page:cockpit -> component:table' },
    { from: 'pages/AdminDashboard/views/SystemView.vue', to: 'components/table/cellRegistry.ts', edge: 'page:cockpit -> component:table' },
    { from: 'pages/AdminDashboard/views/TaxonomyView.vue', to: 'components/table/AssetTable.vue', edge: 'page:cockpit -> component:table' },

    // page:studio -> component:editor (5)
    { from: 'pages/Studio/EditorPane.vue', to: 'components/editor/drag/DragAndDropExtension.ts', edge: 'page:studio -> component:editor' },
    { from: 'pages/Studio/EditorPane.vue', to: 'components/editor/EditorSurface.vue', edge: 'page:studio -> component:editor' },
    { from: 'pages/Studio/EditorPane.vue', to: 'components/editor/footnotes/FootnoteEditor.vue', edge: 'page:studio -> component:editor' },
    { from: 'pages/Studio/EditorPane.vue', to: 'components/editor/toolbar/EditorToolbar.vue', edge: 'page:studio -> component:editor' },
    { from: 'pages/Studio/FullViewSegments.vue', to: 'components/editor/fullView/splitFullView.ts', edge: 'page:studio -> component:editor' },

    // component:table -> composable:cockpit (4)
    { from: 'components/table/AssetTable.vue', to: 'composables/useAdminCockpit.ts', edge: 'component:table -> composable:cockpit' },
    { from: 'components/table/cells/StatusBadge.vue', to: 'composables/useAdminCockpit.ts', edge: 'component:table -> composable:cockpit' },
    { from: 'components/table/StatusFilter.vue', to: 'composables/useAdminCockpit.ts', edge: 'component:table -> composable:cockpit' },
    { from: 'components/table/TablePagination.vue', to: 'composables/useAdminCockpit.ts', edge: 'component:table -> composable:cockpit' },

    // composable:editor -> composable:studio (4)
    { from: 'composables/editorStore.ts', to: 'composables/studioApi.ts', edge: 'composable:editor -> composable:studio' },
    { from: 'composables/editorStore.ts', to: 'composables/studioContracts.ts', edge: 'composable:editor -> composable:studio' },
    { from: 'composables/editorStore.ts', to: 'composables/studioLock.ts', edge: 'composable:editor -> composable:studio' },
    { from: 'composables/useEditorSave.ts', to: 'composables/studioLock.ts', edge: 'composable:editor -> composable:studio' },

    // page:manuscripter -> layouts (4)
    { from: 'pages/Manuscripts/Create.vue', to: 'layouts/AppLayout.vue', edge: 'page:manuscripter -> layouts' },
    { from: 'pages/Manuscripts/Edit.vue', to: 'layouts/AppLayout.vue', edge: 'page:manuscripter -> layouts' },
    { from: 'pages/Manuscripts/Index.vue', to: 'layouts/AppLayout.vue', edge: 'page:manuscripter -> layouts' },
    { from: 'pages/Manuscripts/Show.vue', to: 'layouts/AppLayout.vue', edge: 'page:manuscripter -> layouts' },

    // page:studio -> composable:editor (4)
    { from: 'pages/Studio/EditorPane.vue', to: 'composables/editorStore.ts', edge: 'page:studio -> composable:editor' },
    { from: 'pages/Studio/FullViewSegments.vue', to: 'composables/editorStore.ts', edge: 'page:studio -> composable:editor' },
    { from: 'pages/Studio/StudioLayout.vue', to: 'composables/editorStore.ts', edge: 'page:studio -> composable:editor' },
    { from: 'pages/Studio/StudioLayout.vue', to: 'composables/useEditorSave.ts', edge: 'page:studio -> composable:editor' },

    // page:studio -> composable:player (4)
    { from: 'pages/Studio/EditorPane.vue', to: 'composables/mediaStore.ts', edge: 'page:studio -> composable:player' },
    { from: 'pages/Studio/EditorPane.vue', to: 'composables/playerSource.ts', edge: 'page:studio -> composable:player' },
    { from: 'pages/Studio/StudioAddButton.vue', to: 'composables/mediaStore.ts', edge: 'page:studio -> composable:player' },
    { from: 'pages/Studio/StudioLayout.vue', to: 'composables/mediaStore.ts', edge: 'page:studio -> composable:player' },

    // composable:editor -> component:editor (3)
    { from: 'composables/editorStore.ts', to: 'components/editor/editorCommands.ts', edge: 'composable:editor -> component:editor' },
    { from: 'composables/editorStore.ts', to: 'components/editor/footnotes/footnoteJson.ts', edge: 'composable:editor -> component:editor' },
    { from: 'composables/editorStore.ts', to: 'components/editor/fullView/splitFullView.ts', edge: 'composable:editor -> component:editor' },

    // page:studio -> composable:manuscripter (3)
    { from: 'pages/Studio/ReferencePane.vue', to: 'composables/manuscriptStore.ts', edge: 'page:studio -> composable:manuscripter' },
    { from: 'pages/Studio/Show.vue', to: 'composables/manuscriptStore.ts', edge: 'page:studio -> composable:manuscripter' },
    { from: 'pages/Studio/StudioLayout.vue', to: 'composables/manuscriptStore.ts', edge: 'page:studio -> composable:manuscripter' },

    // page:reader -> composable:player (2)
    { from: 'pages/Reader/Show.vue', to: 'composables/mediaStore.ts', edge: 'page:reader -> composable:player' },
    { from: 'pages/Reader/Show.vue', to: 'composables/playerSource.ts', edge: 'page:reader -> composable:player' },

    // component:editor -> composable:player (1)
    { from: 'components/editor/EditorSurface.vue', to: 'composables/mediaStore.ts', edge: 'component:editor -> composable:player' },

    // component:editor -> composable:studio (1)
    { from: 'components/editor/drag/uploadFile.ts', to: 'composables/studioApi.ts', edge: 'component:editor -> composable:studio' },

    // component:reader -> composable:studio (1)
    { from: 'components/reader/SearchPanel.vue', to: 'composables/studioApi.ts', edge: 'component:reader -> composable:studio' },

    // composable:reader -> composable:studio (1)
    { from: 'composables/readerStore.ts', to: 'composables/studioApi.ts', edge: 'composable:reader -> composable:studio' },

    // composable:studio -> composable:editor (1)
    { from: 'composables/useStudioContentProcess.ts', to: 'composables/editorStore.ts', edge: 'composable:studio -> composable:editor' },

    // composable:studio -> composable:player (1)
    { from: 'composables/useStudioContentProcess.ts', to: 'composables/mediaStore.ts', edge: 'composable:studio -> composable:player' },

    // composable:table -> composable:cockpit (1)
    { from: 'composables/tableContracts.ts', to: 'composables/useAdminCockpit.ts', edge: 'composable:table -> composable:cockpit' },

    // page:cockpit -> layouts (1)
    { from: 'pages/AdminDashboard/AdminDashboardNavbar.vue', to: 'layouts/ThemeToggle.vue', edge: 'page:cockpit -> layouts' },

    // page:reader -> component:player (1)
    { from: 'pages/Reader/Show.vue', to: 'components/player/MediaPlayer.vue', edge: 'page:reader -> component:player' },

    // page:studio -> component:manuscripter (1)
    { from: 'pages/Studio/ReferencePane.vue', to: 'components/manuscripter/ManuscriptClient.vue', edge: 'page:studio -> component:manuscripter' },

    // page:studio -> component:player (1)
    { from: 'pages/Studio/EditorPane.vue', to: 'components/player/MediaPlayer.vue', edge: 'page:studio -> component:player' },
];

// Recorded violation count when the ratchet was introduced. Never raise it;
// remove entries from ARCHITECTURE_ALLOWLIST as the domain coupling is fixed.
const ALLOWLIST_BASELINE_COUNT = 124;

// Tests whose subject name does not match the file beside `__tests__` (or
// that cover several subjects) map explicitly to repository-relative modules.
const TEST_SUBJECT_OVERRIDES: Readonly<Record<string, readonly string[]>> = {
    '__tests__/architecture.test.ts': ['ownershipMap.ts'],
    'components/editor/__tests__/editorSurfaceMarkerSchema.test.ts': ['components/editor/EditorSurface.vue'],
    'components/editor/__tests__/heritageCommands.test.ts': ['composables/editorStore.ts'],
    'components/editor/heritage/__tests__/heritageNodeViews.test.ts': [
        'components/editor/heritage/PoetryNodeView.vue',
        'components/editor/heritage/QuranicVerseView.vue',
    ],
    'components/editor/toolbar/__tests__/editorToolbar.test.ts': ['components/editor/toolbar/EditorToolbar.vue'],
    'components/editor/toolbar/groups/__tests__/toolbarGroups.test.ts': [
        'components/editor/toolbar/groups/BlockGroup.vue',
        'components/editor/toolbar/groups/FormattingGroup.vue',
        'components/editor/toolbar/groups/HeritageGroup.vue',
        'components/editor/toolbar/groups/StructureGroup.vue',
        'components/editor/toolbar/groups/TextAlignGroup.vue',
    ],
    'composables/__tests__/saveLifecycle.test.ts': ['composables/editorStore.ts'],
    'layouts/__tests__/AppShellPages.test.ts': ['pages/Dashboard.vue', 'pages/Search/Index.vue'],
    'pages/AdminDashboard/__tests__/AdminDashboardShell.test.ts': [
        'pages/AdminDashboard/Index.vue',
        'pages/AdminDashboard/AdminDashboardNavbar.vue',
        'pages/AdminDashboard/AdminDashboardSidebar.vue',
    ],
    'pages/Studio/__tests__/EditorPanePlayer.test.ts': ['pages/Studio/EditorPane.vue'],
    'pages/Studio/__tests__/deletedForwarding.test.ts': ['pages/Studio/EditorPane.vue', 'pages/Studio/ReferencePane.vue'],
};

const moduleExists = (path: string): boolean => {
    try {
        return statSync(path).isFile();
    } catch {
        return false;
    }
};

const parseRelativeImports = (file: string): string[] => {
    const source = readFileSync(join(SOURCE_ROOT, file), 'utf8');
    const specifiers = new Set<string>();
    const patterns = [
        /(?:^|[\s;])(?:import|export)\s+(?:type\s+)?(?:[^'"]*?\s+from\s+)?['"](\.\.?\/[^'"]+)['"]/gm,
        /\bimport\s*\(\s*['"](\.\.?\/[^'"]+)['"]\s*\)/g,
    ];

    for (const pattern of patterns) {
        for (const match of source.matchAll(pattern)) {
            const specifier = match[1];

            if (specifier && !/\.(css|json)$/.test(specifier)) {
                specifiers.add(specifier);
            }
        }
    }

    return [...specifiers].sort();
};

const resolveRelativeImport = (from: string, specifier: string): string | null => {
    const base = resolve(dirname(join(SOURCE_ROOT, from)), specifier);
    const candidates = [base, `${base}.ts`, `${base}.vue`, join(base, 'index.ts'), join(base, 'index.vue')];

    for (const candidate of candidates) {
        if (moduleExists(candidate)) {
            return toPosix(candidate);
        }
    }

    return null;
};

const parsedImports = sourceFiles.flatMap((from) =>
    parseRelativeImports(from).map((specifier) => ({
        from,
        specifier,
        to: resolveRelativeImport(from, specifier),
    })),
);

const uniqueEdges = new Map<string, ModuleEdge>();

for (const { from, to } of parsedImports) {
    if (to && !uniqueEdges.has(`${from} -> ${to}`)) {
        uniqueEdges.set(`${from} -> ${to}`, { from, to });
    }
}

const categoryOf = (file: string): ModuleCategory => {
    const category = moduleCategory(file);

    if (!category) {
        throw new Error(`Unclassified module in ownership map: ${file}`);
    }

    return category;
};

const importViolations: ImportViolation[] = [...uniqueEdges.values()]
    .map(({ from, to }) => {
        const fromCategory = categoryOf(from);
        const toCategory = categoryOf(to);

        return {
            from,
            to,
            edge: `${fromCategory} -> ${toCategory}`,
            allowed: isAllowedImportDirection(fromCategory, toCategory),
        };
    })
    .filter(({ allowed }) => !allowed)
    .map(({ from, to, edge }) => ({ from, to, edge }))
    .sort(
        (left, right) =>
            left.edge.localeCompare(right.edge) ||
            left.from.localeCompare(right.from) ||
            left.to.localeCompare(right.to),
    );

const entryKey = ({ from, to, edge }: ArchitectureAllowlistEntry): string => `${edge} | ${from} -> ${to}`;

const matchesNamingPattern = (file: string): boolean =>
    NAMING_PATTERNS.some(({ pattern }) => pattern.test(basename(file)));

const nearbyTestSubjects = (testFile: string): string[] => {
    const directory = dirname(dirname(testFile));
    const stem = basename(testFile).replace(/\.test\.ts$/, '');

    return [`${stem}.ts`, `${stem}.vue`]
        .map((name) => (directory === '.' ? name : `${directory}/${name}`))
        .filter((subject) => sourceFiles.includes(subject));
};

describe('frontend architecture', () => {
    it('classifies every non-test module in the ownership map', () => {
        const unclassified = sourceFiles.filter((file) => !(file in MODULE_OWNERSHIP));
        const staleEntries = Object.keys(MODULE_OWNERSHIP)
            .filter((file) => !sourceFiles.includes(file))
            .sort();

        expect(
            unclassified,
            `Unclassified modules (add an owner in resources/js/ownershipMap.ts):\n${unclassified.join('\n')}`,
        ).toEqual([]);
        expect(staleEntries, 'Stale ownership map entries for missing files').toEqual([]);
    });

    it('resolves every relative import between source modules', () => {
        const unresolved = parsedImports
            .filter(({ to }) => to === null)
            .map(({ from, specifier }) => `${from}: ${specifier}`)
            .sort();

        expect(unresolved, 'Relative imports that do not resolve to a .ts/.vue module').toEqual([]);
    });

    it('matches the reviewed import-direction allowlist and forbids new violations', () => {
        const allowlistKeys = ARCHITECTURE_ALLOWLIST.map(entryKey);
        const duplicateAllowlistEntries = allowlistKeys.filter((key, index) => allowlistKeys.indexOf(key) !== index);
        const allowedKeys = new Set(allowlistKeys);
        const violationKeys = new Set(importViolations.map(entryKey));
        const unexpectedViolations = importViolations
            .filter((violation) => !allowedKeys.has(entryKey(violation)))
            .map((violation) => `${entryKey(violation)}`);
        const staleAllowlistEntries = ARCHITECTURE_ALLOWLIST.filter((entry) => !violationKeys.has(entryKey(entry))).map(
            entryKey,
        );

        expect(duplicateAllowlistEntries, 'Duplicate allowlist entries').toEqual([]);
        expect(
            unexpectedViolations,
            'New cross-domain imports must use an allowed direction instead of the allowlist',
        ).toEqual([]);
        expect(
            staleAllowlistEntries,
            'Fixed violations must be removed from ARCHITECTURE_ALLOWLIST (and the baseline lowered when ready)',
        ).toEqual([]);
    });

    it('does not grow the allowlist beyond the recorded baseline', () => {
        expect(ARCHITECTURE_ALLOWLIST.length).toBeLessThanOrEqual(ALLOWLIST_BASELINE_COUNT);
    });

    it('enforces module naming patterns and documented legacy exceptions', () => {
        const invalidNames = sourceFiles
            .filter((file) => !matchesNamingPattern(file) && !(file in LEGACY_NAMING_EXCEPTIONS))
            .sort();
        const missingReasons = Object.entries(LEGACY_NAMING_EXCEPTIONS)
            .filter(([, reason]) => reason.trim().length === 0)
            .map(([file]) => file);
        const staleExceptions = Object.keys(LEGACY_NAMING_EXCEPTIONS)
            .filter((file) => !sourceFiles.includes(file) || matchesNamingPattern(file))
            .sort();

        expect(
            invalidNames,
            `Modules outside the declared naming patterns:\n${invalidNames.join('\n')}`,
        ).toEqual([]);
        expect(missingReasons, 'Legacy naming exceptions must include a reason').toEqual([]);
        expect(staleExceptions, 'Naming exceptions for missing or now-valid module names').toEqual([]);
    });

    it('mirrors every test file to a nearby or explicitly mapped subject', () => {
        const mirrorProblems: string[] = [];

        for (const testFile of testFiles) {
            const override = TEST_SUBJECT_OVERRIDES[testFile];
            const subjects = override ?? nearbyTestSubjects(testFile);

            if (subjects.length === 0) {
                mirrorProblems.push(`${testFile}: no nearby subject; map it in TEST_SUBJECT_OVERRIDES`);
            }

            for (const subject of subjects) {
                if (isTestModule(subject) || !sourceFiles.includes(subject)) {
                    mirrorProblems.push(`${testFile}: mapped subject is not a source module: ${subject}`);
                }
            }
        }

        const staleOverrides = Object.keys(TEST_SUBJECT_OVERRIDES)
            .filter((testFile) => !testFiles.includes(testFile))
            .sort();

        expect(mirrorProblems.sort(), 'Test files without a matching subject module').toEqual([]);
        expect(staleOverrides, 'TEST_SUBJECT_OVERRIDES entries for missing test files').toEqual([]);
    });

    it('forbids implicit axios and route globals', () => {
        const violations: string[] = [];

        for (const file of sourceFiles) {
            const source = readFileSync(join(SOURCE_ROOT, file), 'utf8');

            if (/\bwindow\.axios\b/.test(source)) {
                violations.push(`${file}: uses the window.axios global`);
            } else if (/\baxios\./.test(source) && !/\bfrom\s+['"]axios['"]/.test(source)) {
                violations.push(`${file}: uses axios without importing it from 'axios'`);
            }

            if (/\broute\(/.test(source) && !/\bfrom\s+['"]ziggy-js['"]/.test(source)) {
                violations.push(`${file}: uses route() without importing it from 'ziggy-js'`);
            }
        }

        expect(violations.sort()).toEqual([]);
    });
});
