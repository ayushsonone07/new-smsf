/**
 * Checks whether an ArrayBuffer is already WAVE Microsoft PCM, 16-bit, mono, 8000 Hz.
 */
export function isWavPcm8kMono16Bit(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < 44) return false
  const view = new DataView(buffer)
  const str = (offset: number, len: number) =>
    String.fromCharCode(...new Uint8Array(buffer, offset, len))

  if (str(0, 4) !== 'RIFF' || str(8, 4) !== 'WAVE') return false

  let pos = 12
  while (pos + 8 <= buffer.byteLength) {
    const chunkId = str(pos, 4)
    const chunkSize = view.getUint32(pos + 4, true)
    const dataStart = pos + 8
    if (chunkId === 'fmt ' && dataStart + 16 <= buffer.byteLength) {
      const audioFormat = view.getUint16(dataStart, true)
      const channels = view.getUint16(dataStart + 2, true)
      const sampleRate = view.getUint32(dataStart + 4, true)
      const bitsPerSample = view.getUint16(dataStart + 14, true)
      return audioFormat === 1 && channels === 1 && sampleRate === 8000 && bitsPerSample === 16
    }
    const paddedSize = chunkSize % 2 === 1 ? chunkSize + 1 : chunkSize
    pos = dataStart + paddedSize
  }
  return false
}

function sanitizeWavFilename(name: string): string {
  const base = name.replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '')
  return `${base || 'prompt'}.wav`
}

function encodePcm16Mono8kWav(samples: Float32Array, sampleRate = 8000): ArrayBuffer {
  const dataByteLength = samples.length * 2
  const buffer = new ArrayBuffer(44 + dataByteLength)
  const view = new DataView(buffer)

  const writeAscii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) {
      view.setUint8(offset + i, text.charCodeAt(i))
    }
  }

  writeAscii(0, 'RIFF')
  view.setUint32(4, 36 + dataByteLength, true)
  writeAscii(8, 'WAVE')
  writeAscii(12, 'fmt ')
  view.setUint32(16, 16, true) // PCM chunk size
  view.setUint16(20, 1, true) // Microsoft PCM
  view.setUint16(22, 1, true) // Mono
  view.setUint32(24, sampleRate, true) // 8000 Hz
  view.setUint32(28, sampleRate * 2, true) // Byte rate = 8000 * 1 * 16/8
  view.setUint16(32, 2, true) // Block align = 1 * 16/8
  view.setUint16(34, 16, true) // 16-bit
  writeAscii(36, 'data')
  view.setUint32(40, dataByteLength, true)

  let offset = 44
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]))
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true)
    offset += 2
  }

  return buffer
}

/**
 * Ensures any uploaded audio file (.wav, .mp3, ElevenLabs exports, etc.) matches
 * Airtel's strict requirement: WAVE audio, Microsoft PCM, 16-bit, mono, 8000 Hz.
 * If already compliant, returns a sanitized-name File without re-encoding.
 */
export async function prepareAirtelWavFile(
  file: File,
): Promise<{ file: File; converted: boolean }> {
  const safeName = sanitizeWavFilename(file.name)
  const rawBuffer = await file.arrayBuffer()

  if (file.name.toLowerCase().endsWith('.wav') && isWavPcm8kMono16Bit(rawBuffer)) {
    const outFile =
      file.name === safeName ? file : new File([rawBuffer], safeName, { type: 'audio/wav' })
    return { file: outFile, converted: false }
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AudioCtx) {
    throw new Error('Browser AudioContext is unavailable to convert audio to 8000 Hz PCM .wav.')
  }

  const audioCtx = new AudioCtx()
  try {
    const decoded = await audioCtx.decodeAudioData(rawBuffer.slice(0))
    const targetSampleRate = 8000
    const targetLength = Math.max(1, Math.ceil(decoded.duration * targetSampleRate))
    const offlineCtx = new OfflineAudioContext(1, targetLength, targetSampleRate)

    const source = offlineCtx.createBufferSource()
    source.buffer = decoded
    source.connect(offlineCtx.destination)
    source.start(0)

    const rendered = await offlineCtx.startRendering()
    const wavBuffer = encodePcm16Mono8kWav(rendered.getChannelData(0), targetSampleRate)
    const wavFile = new File([wavBuffer], safeName, { type: 'audio/wav' })
    return { file: wavFile, converted: true }
  } finally {
    await audioCtx.close().catch(() => {})
  }
}

