<!--
	The first-run walkthrough on Home and the course page (UX_FIX_PASS B2, Decisions log "UX pass
	Q9"): loads the current step from WalkthroughService and shows it in a WalkthroughCard; Next and
	Skip save straight away. Nothing shows once it is finished or skipped. `shown` tells the screen
	whether the card (and its Yuki) is on screen, so the screen keeps to one Yuki (DESIGN §9).
-->
<script lang="ts">
	import type { WalkthroughPlace, WalkthroughView } from '#lib/services/walkthrough-service.ts';
	import { logger } from '#lib/services/app.ts';
	import { prefs } from '#lib/services/preferences.svelte.ts';
	import WalkthroughCard from '../components/WalkthroughCard.svelte';
	import { walkthroughText } from './walkthrough-text.ts';

	let {
		place,
		shown = $bindable(false)
	}: {
		place: WalkthroughPlace;
		shown?: boolean;
	} = $props();

	let view = $state<WalkthroughView | null>(null);

	async function service() {
		return (await import('#lib/services/study-wiring.ts')).walkthroughService;
	}

	async function load(): Promise<void> {
		try {
			view = await (await service()).current(place);
		} catch (error: unknown) {
			logger.error('walkthrough', 'not loaded', { error: String(error) });
			view = null;
		}
		shown = view !== null;
	}

	$effect(() => {
		void load();
	});

	async function move(action: 'next' | 'skip'): Promise<void> {
		const walkthrough = await service();
		await (action === 'next' ? walkthrough.next() : walkthrough.skip());
		await load();
	}
</script>

{#if view}
	<div data-walkthrough={view.step}>
		<WalkthroughCard
			step={view.step}
			total={view.total}
			text={walkthroughText(view.step)}
			yuki={prefs.companion !== 'off'}
			onnext={() => void move('next')}
			onskip={() => void move('skip')}
		/>
	</div>
{/if}
