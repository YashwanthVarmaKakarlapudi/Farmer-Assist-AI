class MicrophoneCapture extends AudioWorkletProcessor {
    constructor() {
        super();
        this.remaining = sampleRate;
        this.sum = 0;
        this.pcm = new DataView(new ArrayBuffer(640));
        this.offset = 0;
        this.peak = 0;
        this.sqSum = 0;
        this.frameSamples = 0;
    }

    process(inputs) {
        const samples = inputs[0][0];
        if (!samples) return true;

        // Average the source samples over each 16 kHz output sample interval.
        for (const sample of samples) {
            const weight = Math.min(this.remaining, 16000);
            this.sum += sample * weight;
            this.remaining -= weight;
            this.peak = Math.max(this.peak, Math.abs(sample));
            this.sqSum += sample * sample;
            this.frameSamples += 1;
            if (this.remaining > 0) continue;

            const scaled = Math.max(-1, Math.min(1, this.sum / sampleRate));
            this.pcm.setInt16(this.offset, scaled * (scaled < 0 ? 32768 : 32767), true);
            this.offset += 2;
            const leftover = 16000 - weight;
            this.remaining = sampleRate - leftover;
            this.sum = sample * leftover;

            if (this.offset === this.pcm.byteLength) {
                const audio = this.pcm.buffer;
                const rms = this.frameSamples > 0 ? Math.sqrt(this.sqSum / this.frameSamples) : 0;
                this.port.postMessage({audio, peak: this.peak, rms}, [audio]);
                this.pcm = new DataView(new ArrayBuffer(640));
                this.offset = 0;
                this.peak = 0;
                this.sqSum = 0;
                this.frameSamples = 0;
            }
        }
        return true;
    }
}

registerProcessor("microphone-capture", MicrophoneCapture);
