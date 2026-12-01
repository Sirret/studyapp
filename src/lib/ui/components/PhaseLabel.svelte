<!--
	Phase label (DESIGN §5, §13): the current session phase as a Literata sentence-case caption
	(13 px). The `new` phase reads "First time", never a "NEW" label.
-->
<script lang="ts">
	import type { SessionPhase } from '#lib/db/schemas/session.ts';

	let { phase }: { phase: SessionPhase } = $props();

	const LABEL: Record<SessionPhase, string> = {
		warmup: 'Warm-up',
		new: 'First time',
		recall: 'Recall',
		discrimination: 'Compare',
		cleanup: 'Cleanup'
	};
</script>

<span class="phase">{LABEL[phase]}</span>

<style>
	.phase {
		color: var(--text-soft);
		font-family: var(--font-body);
		font-size: var(--type-caption-size);
		line-height: var(--type-caption-leading);
		font-weight: var(--type-caption-weight);
	}
</style>
