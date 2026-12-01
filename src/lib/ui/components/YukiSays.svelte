<!--
	YukiSays (DESIGN §7, §9): Yuki on the left, the speech bubble on the right with its tail pointing
	at Yuki, never stacked above or below. `children` go under the bubble (a note, actions). With
	`yuki={false}` (the companion setting is off) only the bubble shows, without a tail; Yuki's
	words stay because they carry information. It is the screen's one Yuki (§9): the Sidebar hides
	its own Yuki while a screen shows this.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import SpeechBubble from './SpeechBubble.svelte';
	import Yuki from './yuki/Yuki.svelte';
	import type { YukiState } from './yuki/yuki.ts';

	let {
		text,
		state = 'idle',
		size = 96,
		still = false,
		yuki = true,
		children
	}: {
		text: string;
		state?: YukiState;
		size?: number;
		still?: boolean;
		yuki?: boolean;
		children?: Snippet;
	} = $props();
</script>

<div class="says" data-yuki-says>
	{#if yuki}<Yuki {state} {size} {still} />{/if}
	<div class="talk">
		<SpeechBubble {text} tail={yuki ? 'left' : 'none'} />
		{#if children}{@render children()}{/if}
	</div>
</div>

<style>
	.says {
		display: flex;
		align-items: center;
		gap: var(--gap-md);
		min-width: 0;
	}

	.says > :global(.yuki) {
		flex: 0 0 auto;
	}

	.talk {
		flex: 1 1 auto;
		display: grid;
		gap: var(--gap-sm);
		min-width: 0;
	}
</style>
