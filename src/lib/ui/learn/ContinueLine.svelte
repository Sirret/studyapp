<!--
	Continue line (UX_FIX_PASS B8; Decisions log "UX pass 2d-2 Learn"): the small line at the top of
	a Learn step the door opened by itself, e.g. "Continue: Normalisation, section 2". Its words come
	from `learn-nav.ts continueLine`.
-->
<script lang="ts">
	let { text }: { text: string } = $props();
</script>

<p class="continue" data-learn-continue>{text}</p>

<style>
	.continue {
		margin: 0;
		color: var(--text-soft);
		font-size: var(--type-small-size);
		line-height: var(--type-small-leading);
	}
</style>
