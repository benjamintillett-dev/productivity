// Web Worker for accurate background timing
// Runs in separate thread, not subject to browser throttling

let timerId: ReturnType<typeof setTimeout> | null = null;
let remaining = 0;

self.onmessage = (e: MessageEvent<{ action: 'start' | 'stop' | 'cancel'; seconds?: number }>) => {
	const { action, seconds } = e.data;

	switch (action) {
		case 'start':
			if (timerId) clearTimeout(timerId);
			remaining = seconds ?? 0;
			tick();
			break;
		case 'stop':
			if (timerId) clearTimeout(timerId);
			timerId = null;
			break;
		case 'cancel':
			if (timerId) clearTimeout(timerId);
			timerId = null;
			remaining = 0;
			break;
	}
};

function tick() {
	if (remaining <= 0) {
		self.postMessage({ type: 'complete' });
		return;
	}

	remaining--;
	self.postMessage({ type: 'tick', remaining });
	timerId = setTimeout(tick, 1000);
}
