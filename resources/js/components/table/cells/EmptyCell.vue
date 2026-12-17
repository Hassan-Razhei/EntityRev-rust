<script setup lang="ts">
import type { CellProps, CellRow } from '../cellRegistry';

defineProps<CellProps<CellRow>>();
</script>

<template>
    <span class="text-zinc-600" aria-hidden="true">—</span>
</template>
