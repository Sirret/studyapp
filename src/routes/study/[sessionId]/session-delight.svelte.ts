import { STREAK_FOR_FLURRY } from '#lib/config/defaults.ts';
import { prefs } from '#lib/services/preferences.svelte.ts';
import type { YukiState } from '#lib/ui/components/yuki/yuki.ts';
import { effectOn, hapticTick } from '#lib/ui/delight/delight.ts';
import { answerSound, playSound } from '#lib/ui/delight/sound.ts';

/**
 * The study screen's reactions to a first-attempt answer (DESIGN §8): the sound, Yuki's state,
 * the snow burst, a flurry every `STREAK_FOR_FLURRY` right answers in a row, and the haptic tick,
 * each as the companion level allows.
 */
export class SessionDelight {
	yuki: { state: YukiState; key: number } = $state({ state: 'idle', key: 0 });
	burst = $state(0);
	flurry = $state(0);
	private streak = 0;

	react(correct: boolean, becameReady: boolean): void {
		const level = prefs.companion;
		playSound(answerSound(correct, becameReady), 'session', prefs.sounds);
		if (!correct) {
			this.streak = 0;
			this.yuki = { state: 'thinking', key: this.yuki.key + 1 };
			return;
		}
		this.streak += 1;
		this.yuki = { state: 'happy', key: this.yuki.key + 1 };
		if (effectOn('snowBurst', level)) this.burst += 1;
		if (this.streak % STREAK_FOR_FLURRY === 0 && effectOn('snowFlurry', level)) this.flurry += 1;
		hapticTick(prefs.haptics && effectOn('haptic', level));
	}
}
