// ─── Frontend ownership map ────────────────────────────────────────────────
// Single source of truth for the frontend architecture test. Every non-test
// `.ts`/`.vue` module below `resources/js` has exactly one owner domain.
//
// The import category is derived from the module's physical home:
//   pages/<feature>       -> page:<owner>
//   components/<feature>  -> component:<owner>
//   composables/*         -> composable:<owner>
//   layouts/*, shared, app.ts -> layouts, shared, entry
//
// Keep this map in sync when adding or moving a module; the architecture test
// fails on unclassified modules and on stale entries.

export type Domain = 'studio' | 'editor' | 'player' | 'reader' | 'table' | 'manuscripter' | 'cockpit' | 'resources';

export type ModuleOwner = Domain | 'layouts' | 'shared' | 'entry';

export type ModuleCategory =
    | `page:${Domain}`
    | `component:${Domain}`
    | `composable:${Domain}`
    | 'layouts'
    | 'shared'
    | 'entry';

export const MODULE_OWNERSHIP: Readonly<Record<string, ModuleOwner>> = {
    // entry
    'app.ts': 'entry',

    // layouts
    'layouts/AppLayout.vue': 'layouts',
    'layouts/AppNavbar.vue': 'layouts',
    'layouts/AppSidebar.vue': 'layouts',
    'layouts/GlobalSearch.vue': 'layouts',
    'layouts/ThemeToggle.vue': 'layouts',
    'layouts/UserMenu.vue': 'layouts',
    'layouts/navigation.ts': 'layouts',

    // shared
    'components/shared/FileUploadField.vue': 'shared',
    'components/shared/IndexPagination.vue': 'shared',
    'components/shared/IndexTable.vue': 'shared',
    'composables/confirmDialog.ts': 'shared',
    'composables/keyboard.ts': 'shared',
    'composables/mediaAutoplay.ts': 'shared',
    'composables/mediaContracts.ts': 'shared',
    'composables/rafCoalesce.ts': 'shared',
    'composables/resourceIndex.ts': 'shared',
    'composables/resourceUpload.ts': 'shared',
    'composables/store.ts': 'shared',
    'composables/useBulkSelection.ts': 'shared',
    'composables/useHttp.ts': 'shared',
    'ownershipMap.ts': 'shared',

    // studio
    'composables/documentLock.ts': 'studio',
    'composables/studioApi.ts': 'studio',
    'composables/studioContracts.ts': 'studio',
    'composables/studioLock.ts': 'studio',
    'composables/studioMediaDeletion.ts': 'studio',
    'composables/studioNavigation.ts': 'studio',
    'composables/useStudioContentProcess.ts': 'studio',
    'composables/useVersionHistory.ts': 'studio',
    'composables/useVersionSummaries.ts': 'studio',
    'pages/Studio/DocumentLockStatus.vue': 'studio',
    'pages/Studio/EditorPane.vue': 'studio',
    'pages/Studio/FullViewSegments.vue': 'studio',
    'pages/Studio/ReferencePane.vue': 'studio',
    'pages/Studio/Show.vue': 'studio',
    'pages/Studio/SplitPane.vue': 'studio',
    'pages/Studio/StudioAddButton.vue': 'studio',
    'pages/Studio/StudioLayout.vue': 'studio',
    'pages/Studio/StudioLockStatus.vue': 'studio',
    'pages/Studio/VersionHistoryPanel.vue': 'studio',

    // editor
    'components/editor/EditorModal.vue': 'editor',
    'components/editor/EditorSurface.vue': 'editor',
    'components/editor/commands/CommandExtension.ts': 'editor',
    'components/editor/commands/CommandList.vue': 'editor',
    'components/editor/commands/SuggestionUtils.ts': 'editor',
    'components/editor/commands/commandMenu.ts': 'editor',
    'components/editor/drag/DragAndDropExtension.ts': 'editor',
    'components/editor/drag/DragHandleExtension.ts': 'editor',
    'components/editor/drag/DragHandleMenu.vue': 'editor',
    'components/editor/drag/uploadFile.ts': 'editor',
    'components/editor/editorCommands.ts': 'editor',
    'components/editor/editorPanels.ts': 'editor',
    'components/editor/export/ExportModal.vue': 'editor',
    'components/editor/export/exportContent.ts': 'editor',
    'components/editor/export/exportFormats.ts': 'editor',
    'components/editor/footnotes/FootnoteEditor.vue': 'editor',
    'components/editor/footnotes/FootnoteExtension.ts': 'editor',
    'components/editor/footnotes/FootnoteModal.vue': 'editor',
    'components/editor/footnotes/footnoteBodies.ts': 'editor',
    'components/editor/footnotes/footnoteJson.ts': 'editor',
    'components/editor/footnotes/footnoteStore.ts': 'editor',
    'components/editor/footnotes/footnoteTypes.ts': 'editor',
    'components/editor/fullView/splitFullView.ts': 'editor',
    'components/editor/heritage/PoetryExtension.ts': 'editor',
    'components/editor/heritage/PoetryModal.vue': 'editor',
    'components/editor/heritage/PoetryNodeView.vue': 'editor',
    'components/editor/heritage/QuranExtension.ts': 'editor',
    'components/editor/heritage/QuranicVerseModal.vue': 'editor',
    'components/editor/heritage/QuranicVerseView.vue': 'editor',
    'components/editor/menus/EditorBubbleMenu.vue': 'editor',
    'components/editor/menus/EditorFloatingMenu.vue': 'editor',
    'components/editor/nodes/FileComponent.vue': 'editor',
    'components/editor/nodes/FileNode.ts': 'editor',
    'components/editor/segmentLink.ts': 'editor',
    'components/editor/structureExtensions.ts': 'editor',
    'components/editor/toolbar/EditorToolbar.vue': 'editor',
    'components/editor/toolbar/ToolbarButton.vue': 'editor',
    'components/editor/toolbar/ToolbarDivider.vue': 'editor',
    'components/editor/toolbar/groups/BlockGroup.vue': 'editor',
    'components/editor/toolbar/groups/DocumentGroup.vue': 'editor',
    'components/editor/toolbar/groups/FormattingGroup.vue': 'editor',
    'components/editor/toolbar/groups/HeritageGroup.vue': 'editor',
    'components/editor/toolbar/groups/HistoryGroup.vue': 'editor',
    'components/editor/toolbar/groups/InsertGroup.vue': 'editor',
    'components/editor/toolbar/groups/ListGroup.vue': 'editor',
    'components/editor/toolbar/groups/ScientificGroup.vue': 'editor',
    'components/editor/toolbar/groups/StructureGroup.vue': 'editor',
    'components/editor/toolbar/groups/TextAlignGroup.vue': 'editor',
    'components/editor/toolbar/toolbarItems.ts': 'editor',
    'composables/editorStore.ts': 'editor',
    'composables/useEditorSave.ts': 'editor',

    // player
    'components/player/MediaPlayer.vue': 'player',
    'components/player/PlayerControls.vue': 'player',
    'components/player/PlayerHeader.vue': 'player',
    'components/player/PlayerIcon.vue': 'player',
    'components/player/PlayerMenu.vue': 'player',
    'components/player/PlayerPlaylist.vue': 'player',
    'components/player/ResizeHandles.vue': 'player',
    'components/player/VideoScreen.vue': 'player',
    'composables/mediaStore.ts': 'player',
    'composables/playerShortcuts.ts': 'player',
    'composables/playerRecordings.ts': 'player',
    'composables/playerSource.ts': 'player',
    'composables/useMedia.ts': 'player',
    'pages/Audios/Create.vue': 'player',
    'pages/Audios/Edit.vue': 'player',
    'pages/Audios/Index.vue': 'player',
    'pages/Audios/Show.vue': 'player',
    'pages/Videos/Create.vue': 'player',
    'pages/Videos/Edit.vue': 'player',
    'pages/Videos/Index.vue': 'player',
    'pages/Videos/Show.vue': 'player',

    // reader
    'components/reader/ContentView.vue': 'reader',
    'components/reader/MediaSync.vue': 'reader',
    'components/reader/ProgressBar.vue': 'reader',
    'components/reader/ReadingControls.vue': 'reader',
    'components/reader/SearchPanel.vue': 'reader',
    'components/reader/TableOfContents.vue': 'reader',
    'composables/mediaSyncBounds.ts': 'reader',
    'composables/readerContract.ts': 'reader',
    'composables/readerSearch.ts': 'reader',
    'composables/readerShortcuts.ts': 'reader',
    'composables/readerStore.ts': 'reader',
    'composables/readerTheme.ts': 'reader',
    'pages/Reader/Show.vue': 'reader',

    // table
    'components/table/AssetCards.vue': 'table',
    'components/table/AssetTable.vue': 'table',
    'components/table/AttachTaxonomyModal.vue': 'table',
    'components/table/BulkActions.vue': 'table',
    'components/table/ColumnPicker.vue': 'table',
    'components/table/DataTable.vue': 'table',
    'components/table/FilterSelect.vue': 'table',
    'components/table/SortSelect.vue': 'table',
    'components/table/StatusFilter.vue': 'table',
    'components/table/TableBody.vue': 'table',
    'components/table/TableCell.vue': 'table',
    'components/table/TableEmptyState.vue': 'table',
    'components/table/TableHead.vue': 'table',
    'components/table/TableHeaderCell.vue': 'table',
    'components/table/TableLoadingState.vue': 'table',
    'components/table/TablePagination.vue': 'table',
    'components/table/TableRow.vue': 'table',
    'components/table/TableShell.vue': 'table',
    'components/table/TableToolbar.vue': 'table',
    'components/table/cellRegistry.ts': 'table',
    'components/table/tableLocalRows.ts': 'table',
    'components/table/cells/ActionsMenu.vue': 'table',
    'components/table/cells/DateCell.vue': 'table',
    'components/table/cells/EmptyCell.vue': 'table',
    'components/table/cells/EntityLink.vue': 'table',
    'components/table/cells/StatusBadge.vue': 'table',
    'components/table/cells/ThumbnailCell.vue': 'table',
    'composables/tableContracts.ts': 'table',
    'composables/useRowSelection.ts': 'table',
    'composables/useTableQuery.ts': 'table',

    // manuscripter
    'components/manuscripter/CompareView.vue': 'manuscripter',
    'components/manuscripter/DefaultView.vue': 'manuscripter',
    'components/manuscripter/GridView.vue': 'manuscripter',
    'components/manuscripter/ManuscriptClient.vue': 'manuscripter',
    'components/manuscripter/ManuscriptFooter.vue': 'manuscripter',
    'components/manuscripter/ManuscriptHeader.vue': 'manuscripter',
    'components/manuscripter/SingleView.vue': 'manuscripter',
    'composables/manuscriptStore.ts': 'manuscripter',
    'composables/useManuscript.ts': 'manuscripter',
    'pages/Manuscripts/Create.vue': 'manuscripter',
    'pages/Manuscripts/Edit.vue': 'manuscripter',
    'pages/Manuscripts/Index.vue': 'manuscripter',
    'pages/Manuscripts/Show.vue': 'manuscripter',
    'pages/Manuscripts/Viewer.vue': 'manuscripter',

    // cockpit
    'composables/systemApi.ts': 'cockpit',
    'composables/useAdminCockpit.ts': 'cockpit',
    'pages/AdminDashboard/AdminDashboardNavbar.vue': 'cockpit',
    'pages/AdminDashboard/AdminDashboardSidebar.vue': 'cockpit',
    'pages/AdminDashboard/Index.vue': 'cockpit',
    'pages/AdminDashboard/assets/dbColumns.ts': 'cockpit',
    'pages/AdminDashboard/assets/library.ts': 'cockpit',
    'pages/AdminDashboard/assets/people.ts': 'cockpit',
    'pages/AdminDashboard/assets/studio.ts': 'cockpit',
    'pages/AdminDashboard/assets/system.ts': 'cockpit',
    'pages/AdminDashboard/assets/taxonomy.ts': 'cockpit',
    'pages/AdminDashboard/views/CommandsView.vue': 'cockpit',
    'pages/AdminDashboard/views/LibraryView.vue': 'cockpit',
    'pages/AdminDashboard/views/OpsView.vue': 'cockpit',
    'pages/AdminDashboard/views/PeopleView.vue': 'cockpit',
    'pages/AdminDashboard/views/StatsView.vue': 'cockpit',
    'pages/AdminDashboard/views/StudioView.vue': 'cockpit',
    'pages/AdminDashboard/views/SystemView.vue': 'cockpit',
    'pages/AdminDashboard/views/TaxonomyView.vue': 'cockpit',

    // resources — generic Inertia CRUD, auth, search, dashboard and error pages
    'components/resources/AttachEntityModal.vue': 'resources',
    'pages/Activities/Index.vue': 'resources',
    'pages/Activities/Show.vue': 'resources',
    'pages/Auth/Login.vue': 'resources',
    'pages/Auth/Register.vue': 'resources',
    'pages/Authors/Create.vue': 'resources',
    'pages/Authors/Edit.vue': 'resources',
    'pages/Authors/Index.vue': 'resources',
    'pages/Authors/Show.vue': 'resources',
    'pages/Bookers/Create.vue': 'resources',
    'pages/Bookers/Edit.vue': 'resources',
    'pages/Bookers/Index.vue': 'resources',
    'pages/Bookers/Show.vue': 'resources',
    'pages/Books/Create.vue': 'resources',
    'pages/Books/Edit.vue': 'resources',
    'pages/Books/Index.vue': 'resources',
    'pages/Books/Show.vue': 'resources',
    'pages/Categories/Create.vue': 'resources',
    'pages/Categories/Edit.vue': 'resources',
    'pages/Categories/Index.vue': 'resources',
    'pages/Categories/Show.vue': 'resources',
    'pages/Collections/Create.vue': 'resources',
    'pages/Collections/Edit.vue': 'resources',
    'pages/Collections/Index.vue': 'resources',
    'pages/Collections/Show.vue': 'resources',
    'pages/Comments/Create.vue': 'resources',
    'pages/Comments/Edit.vue': 'resources',
    'pages/Comments/Index.vue': 'resources',
    'pages/Comments/Show.vue': 'resources',
    'pages/Dashboard.vue': 'resources',
    'pages/Deletions/Index.vue': 'resources',
    'pages/Deletions/Show.vue': 'resources',
    'pages/Error.vue': 'resources',
    'pages/Languages/Create.vue': 'resources',
    'pages/Languages/Edit.vue': 'resources',
    'pages/Languages/Index.vue': 'resources',
    'pages/Languages/Show.vue': 'resources',
    'pages/Notes/Create.vue': 'resources',
    'pages/Notes/Edit.vue': 'resources',
    'pages/Notes/Index.vue': 'resources',
    'pages/Notes/Show.vue': 'resources',
    'pages/Publishers/Create.vue': 'resources',
    'pages/Publishers/Edit.vue': 'resources',
    'pages/Publishers/Index.vue': 'resources',
    'pages/Publishers/Show.vue': 'resources',
    'pages/Search/Index.vue': 'resources',
    'pages/Series/Create.vue': 'resources',
    'pages/Series/Edit.vue': 'resources',
    'pages/Series/Index.vue': 'resources',
    'pages/Series/Show.vue': 'resources',
    'pages/Shelves/Create.vue': 'resources',
    'pages/Shelves/Edit.vue': 'resources',
    'pages/Shelves/Index.vue': 'resources',
    'pages/Shelves/Show.vue': 'resources',
    'pages/Tags/Create.vue': 'resources',
    'pages/Tags/Edit.vue': 'resources',
    'pages/Tags/Index.vue': 'resources',
    'pages/Tags/Show.vue': 'resources',
    'pages/Topics/Create.vue': 'resources',
    'pages/Topics/Edit.vue': 'resources',
    'pages/Topics/Index.vue': 'resources',
    'pages/Topics/Show.vue': 'resources',
};

export function moduleCategory(file: string): ModuleCategory | null {
    const owner = MODULE_OWNERSHIP[file];

    if (!owner) {
        return null;
    }

    if (owner === 'layouts' || owner === 'shared' || owner === 'entry') {
        return owner;
    }

    if (file.startsWith('pages/')) {
        return `page:${owner}`;
    }

    if (file.startsWith('components/')) {
        return `component:${owner}`;
    }

    if (file.startsWith('composables/')) {
        return `composable:${owner}`;
    }

    throw new Error(`Module ${file} has owner ${owner} outside pages/, components/ and composables/`);
}

// Allowed relative-import directions enforced by `__tests__/architecture.test.ts`.
// A page may compose its own domain's pages (page-local subcomponents),
// components and composables plus shared utilities. Components may import their
// own domain's components/composables plus shared. Composables may import their
// own domain's composables plus shared. `shared` and `layouts` never reach into
// a feature domain; `component -> page` and cross-domain `page -> page` are
// forbidden. Page imports of `layouts` are deliberately not exempt yet — those
// baseline edges live in the architecture allowlist until the shell is shared.
export const ALLOWED_IMPORT_DIRECTIONS = [
    'page:<domain> -> page:<domain> | component:<domain> | composable:<domain> | shared',
    'component:<domain> -> component:<domain> | composable:<domain> | shared',
    'composable:<domain> -> composable:<domain> | shared',
    'layouts -> layouts',
    'shared -> shared',
    'entry -> entry',
] as const;

export function isAllowedImportDirection(from: ModuleCategory, to: ModuleCategory): boolean {
    if (from === 'shared') {
        return to === 'shared';
    }

    if (from === 'layouts') {
        return to === 'layouts';
    }

    if (from === 'entry') {
        return to === 'entry';
    }

    if (to === 'shared') {
        return true;
    }

    if (from === to) {
        return true;
    }

    const [fromLayer, fromDomain] = from.split(':');
    const [toLayer, toDomain] = to.split(':');

    if (fromDomain !== toDomain) {
        return false;
    }

    if (fromLayer === 'page') {
        return toLayer === 'component' || toLayer === 'composable';
    }

    if (fromLayer === 'component') {
        return toLayer === 'composable';
    }

    return false;
}

export interface NamingPattern {
    readonly name: string;
    readonly pattern: RegExp;
    readonly description: string;
}

// Module naming rules. Existing files outside these patterns are frozen in
// LEGACY_NAMING_EXCEPTIONS with a reason instead of being renamed in bulk.
export const NAMING_PATTERNS: readonly NamingPattern[] = [
    {
        name: 'use<Capability>.ts',
        pattern: /^use[A-Z][A-Za-z0-9]*\.ts$/,
        description: 'Composable module named after the capability it exposes.',
    },
    {
        name: '<domain>Store.ts',
        pattern: /^[a-z][A-Za-z0-9]*Store\.ts$/,
        description: 'Store module prefixed by its domain.',
    },
    {
        name: '<domain>Api.ts',
        pattern: /^[a-z][A-Za-z0-9]*Api\.ts$/,
        description: 'API client module prefixed by its domain.',
    },
    {
        name: '<domain>Contracts.ts',
        pattern: /^[a-z][A-Za-z0-9]*Contracts\.ts$/,
        description: 'Contract/type module prefixed by its domain.',
    },
    {
        name: '<domain>Lock.ts',
        pattern: /^[a-z][A-Za-z0-9]*Lock\.ts$/,
        description: 'Lock module prefixed by its domain.',
    },
    {
        name: '<domain><Thing>.ts',
        pattern: /^[a-z][A-Za-z0-9]*[A-Z][A-Za-z0-9]*\.ts$/,
        description: 'Domain-prefixed TypeScript module with a PascalCase capability suffix.',
    },
    {
        name: 'PascalCase.vue',
        pattern: /^[A-Z][A-Za-z0-9]*\.vue$/,
        description: 'Vue single-file component.',
    },
];

export const LEGACY_NAMING_EXCEPTIONS: Readonly<Record<string, string>> = {
    'app.ts': 'Application entry path fixed by vite.config.ts (laravel input) and the Inertia bootstrap.',
    'components/editor/commands/CommandExtension.ts':
        'Tiptap extension module named for its exported class; PascalCase TypeScript name kept as legacy to avoid churn.',
    'components/editor/commands/SuggestionUtils.ts':
        'Legacy PascalCase helper module in editor commands; name kept to avoid churn.',
    'components/editor/drag/DragAndDropExtension.ts':
        'Tiptap extension module named for its exported class; PascalCase TypeScript name kept as legacy to avoid churn.',
    'components/editor/drag/DragHandleExtension.ts':
        'Tiptap extension module named for its exported class; PascalCase TypeScript name kept as legacy to avoid churn.',
    'components/editor/footnotes/FootnoteExtension.ts':
        'Tiptap extension module named for its exported class; PascalCase TypeScript name kept as legacy to avoid churn.',
    'components/editor/heritage/PoetryExtension.ts':
        'Tiptap extension module named for its exported class; PascalCase TypeScript name kept as legacy to avoid churn.',
    'components/editor/heritage/QuranExtension.ts':
        'Tiptap extension module named for its exported class; PascalCase TypeScript name kept as legacy to avoid churn.',
    'components/editor/nodes/FileNode.ts':
        'Tiptap node module named for its exported class; PascalCase TypeScript name kept as legacy to avoid churn.',
    'composables/keyboard.ts':
        'Single-word shared keyboard utility predating the naming rules; imported widely, kept as legacy.',
    'composables/store.ts':
        'Single-word shared store helper predating the naming rules; imported widely, kept as legacy.',
    'layouts/navigation.ts': 'Single-word layout navigation utility predating the naming rules; kept as legacy.',
    'pages/AdminDashboard/assets/library.ts':
        'Cockpit asset descriptor table keyed by its resource folder; legacy lowercase name kept.',
    'pages/AdminDashboard/assets/people.ts':
        'Cockpit asset descriptor table keyed by its resource folder; legacy lowercase name kept.',
    'pages/AdminDashboard/assets/studio.ts':
        'Cockpit asset descriptor table keyed by its resource folder; legacy lowercase name kept.',
    'pages/AdminDashboard/assets/system.ts':
        'Cockpit asset descriptor table keyed by its resource folder; legacy lowercase name kept.',
    'pages/AdminDashboard/assets/taxonomy.ts':
        'Cockpit asset descriptor table keyed by its resource folder; legacy lowercase name kept.',
};
