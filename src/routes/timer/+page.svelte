<script lang="ts">
	import { browser } from '$app/environment';
	import { onMount } from 'svelte';

	type TimerStatus = 'idle' | 'running' | 'paused' | 'completed';

	// Input state
	let minutes = $state(5);
	let seconds = $state(0);

	// Timer state
	let remaining = $state(0);
	let status = $state<TimerStatus>('idle');

	// Refs (not reactive, managed imperatively)
	let worker: Worker | null = null;
	let audioCtx: AudioContext | null = null;
	let soundBuffer: AudioBuffer | null = null;

	// Derived display values
	let displayMinutes = $derived(Math.floor(remaining / 60));
	let displaySeconds = $derived(remaining % 60);
	let displayTime = $derived(
		`${displayMinutes.toString().padStart(2, '0')}:${displaySeconds.toString().padStart(2, '0')}`
	);

	// Button state
	let canStart = $derived(status === 'idle' && (minutes > 0 || seconds > 0));
	let canResume = $derived(status === 'paused');

	onMount(() => {
		if (!browser) return;

		worker = new Worker(new URL('./timer-worker.ts', import.meta.url), { type: 'module' });
		worker.onmessage = (e) => {
			if (e.data.type === 'tick') {
				remaining = e.data.remaining;
			} else if (e.data.type === 'complete') {
				status = 'completed';
				playSound();
			}
		};

		return () => {
			worker?.terminate();
			audioCtx?.close();
		};
	});

	async function initAudio() {
		if (audioCtx) return;
		try {
			audioCtx = new AudioContext();
			const response = await fetch('/sounds/timer-complete.mp3');
			if (!response.ok) {
				console.warn('Could not load timer sound');
				return;
			}
			const arrayBuffer = await response.arrayBuffer();
			soundBuffer = await audioCtx.decodeAudioData(arrayBuffer);
		} catch (err) {
			console.warn('Audio initialization failed:', err);
		}
	}

	async function playSound() {
		if (!audioCtx || !soundBuffer) return;
		try {
			if (audioCtx.state === 'suspended') {
				await audioCtx.resume();
			}
			const source = audioCtx.createBufferSource();
			source.buffer = soundBuffer;
			source.connect(audioCtx.destination);
			source.start(0);
		} catch (err) {
			console.warn('Could not play sound:', err);
		}
	}

	async function start() {
		await initAudio();
		const totalSeconds = minutes * 60 + seconds;
		remaining = totalSeconds;
		status = 'running';
		worker?.postMessage({ action: 'start', seconds: totalSeconds });
	}

	function stop() {
		status = 'paused';
		worker?.postMessage({ action: 'stop' });
	}

	function resume() {
		status = 'running';
		worker?.postMessage({ action: 'start', seconds: remaining });
	}

	function cancel() {
		status = 'idle';
		remaining = 0;
		worker?.postMessage({ action: 'cancel' });
	}

	function reset() {
		status = 'idle';
		remaining = 0;
	}

	function clampMinutes(value: number): number {
		return Math.max(0, Math.min(99, Math.floor(value) || 0));
	}

	function clampSeconds(value: number): number {
		return Math.max(0, Math.min(59, Math.floor(value) || 0));
	}
</script>

<svelte:head>
	<title>Timer</title>
	<meta name="description" content="Simple countdown timer" />
</svelte:head>

<div class="timer-page">
	<h1>Timer</h1>

	{#if status === 'idle'}
		<div class="input-section">
			<div class="time-inputs">
				<label class="time-input">
					<input
						type="number"
						min="0"
						max="99"
						bind:value={minutes}
						onblur={() => (minutes = clampMinutes(minutes))}
						aria-label="Minutes"
					/>
					<span>min</span>
				</label>
				<span class="separator">:</span>
				<label class="time-input">
					<input
						type="number"
						min="0"
						max="59"
						bind:value={seconds}
						onblur={() => (seconds = clampSeconds(seconds))}
						aria-label="Seconds"
					/>
					<span>sec</span>
				</label>
			</div>
			<button class="btn primary" onclick={start} disabled={!canStart}> Start </button>
		</div>
	{:else if status === 'completed'}
		<div class="completed-section">
			<div class="display completed" role="status" aria-live="polite">Time's up!</div>
			<button class="btn primary" onclick={reset}> Reset </button>
		</div>
	{:else}
		<div class="running-section">
			<div
				class="display"
				class:paused={status === 'paused'}
				role="timer"
				aria-live="polite"
				aria-atomic="true"
			>
				{displayTime}
			</div>
			<div class="controls">
				{#if status === 'running'}
					<button class="btn secondary" onclick={stop}> Pause </button>
				{:else}
					<button class="btn primary" onclick={resume} disabled={!canResume}> Resume </button>
				{/if}
				<button class="btn danger" onclick={cancel}> Cancel </button>
			</div>
		</div>
	{/if}
</div>

<style>
	.timer-page {
		display: flex;
		flex-direction: column;
		align-items: center;
		padding: 2rem;
		min-height: calc(100vh - 6rem);
	}

	h1 {
		margin-bottom: 2rem;
	}

	.input-section,
	.running-section,
	.completed-section {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 2rem;
	}

	.time-inputs {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}

	.time-input {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.25rem;
	}

	.time-input input {
		width: 5rem;
		height: 4rem;
		font-size: 2.5rem;
		text-align: center;
		border: 2px solid var(--color-bg-1);
		border-radius: 0.5rem;
		background: white;
		font-variant-numeric: tabular-nums;
	}

	.time-input input:focus {
		outline: none;
		border-color: var(--color-theme-1);
	}

	.time-input span {
		font-size: 0.875rem;
		color: var(--color-text);
		text-transform: uppercase;
		letter-spacing: 0.05em;
	}

	.separator {
		font-size: 3rem;
		font-weight: bold;
		color: var(--color-text);
		padding-bottom: 1.5rem;
	}

	.display {
		font-size: 5rem;
		font-weight: bold;
		font-variant-numeric: tabular-nums;
		color: var(--color-theme-1);
		padding: 1rem 2rem;
		background: white;
		border-radius: 1rem;
		box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
	}

	.display.paused {
		opacity: 0.6;
	}

	.display.completed {
		font-size: 3rem;
		animation: pulse 1s ease-in-out infinite;
	}

	@keyframes pulse {
		0%,
		100% {
			transform: scale(1);
		}
		50% {
			transform: scale(1.05);
		}
	}

	.controls {
		display: flex;
		gap: 1rem;
	}

	.btn {
		padding: 0.75rem 2rem;
		font-size: 1.125rem;
		font-weight: 600;
		border: none;
		border-radius: 0.5rem;
		cursor: pointer;
		transition: all 0.2s ease;
	}

	.btn:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}

	.btn.primary {
		background: var(--color-theme-1);
		color: white;
	}

	.btn.primary:hover:not(:disabled) {
		background: #e63600;
	}

	.btn.secondary {
		background: var(--color-theme-2);
		color: white;
	}

	.btn.secondary:hover:not(:disabled) {
		background: #365f8a;
	}

	.btn.danger {
		background: #dc3545;
		color: white;
	}

	.btn.danger:hover:not(:disabled) {
		background: #c82333;
	}

	/* Hide number input spinners */
	input[type='number']::-webkit-outer-spin-button,
	input[type='number']::-webkit-inner-spin-button {
		-webkit-appearance: none;
		margin: 0;
	}

	input[type='number'] {
		-moz-appearance: textfield;
		appearance: textfield;
	}

	@media (max-width: 480px) {
		.display {
			font-size: 3.5rem;
		}

		.time-input input {
			width: 4rem;
			height: 3.5rem;
			font-size: 2rem;
		}

		.separator {
			font-size: 2.5rem;
		}
	}
</style>
