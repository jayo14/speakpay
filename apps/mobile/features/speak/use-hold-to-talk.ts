import { useAudioRecorder, type AudioDataEvent } from '@siteed/audio-studio'
import { applyLiveSttMessage, LIVE_STT_SAMPLE_RATE, liveSttChunk, liveSttUrl, type LiveWords, type SttTokenResponse } from '@speakpay/shared'
import { Buffer } from 'buffer'
import { requestRecordingPermissionsAsync } from 'expo-audio'
import { useCallback, useRef, useState } from 'react'
import { apiPost } from '@/features/api/api-client'

const MIN_MS = 700
const MAX_MS = 15_000

type Live = { ws: WebSocket | null; queue: string[]; closed: boolean }

/** RMS of a base64 chunk of 16-bit little-endian PCM, mapped to 0..1 for the mic animation. */
function levelOf(b64: string): number {
  const buf = Buffer.from(b64, 'base64')
  const n = Math.floor(buf.length / 2)
  if (!n) return 0
  let sum = 0
  for (let i = 0; i < n; i++) {
    const v = buf.readInt16LE(i * 2) / 32768
    sum += v * v
  }
  return Math.min(1, Math.sqrt(sum / n) * 4)
}

/**
 * Mic recorder for Speak. One microphone session does two jobs:
 *  - saves a 16 kHz WAV that is sent to /api/voice-command (the transcript that counts), and
 *  - streams the same audio to ElevenLabs Scribe v2 Realtime for the live words preview
 *    (single-use token from POST /api/stt-token; display only).
 * `start()` begins; `stop()` sends; `stop(true)` throws the recording away.
 */
export function useHoldToTalk(onRecorded: (uri: string) => void, opts: { vaultPda: string; owner: string; liveWords: boolean; languageCode: string }) {
  const recorder = useAudioRecorder()
  const [recording, setRecording] = useState(false)
  const [hint, setHint] = useState<string | null>(null)
  const [level, setLevel] = useState(0)
  const [words, setWords] = useState<LiveWords>({ firm: '', guess: '' })
  const startedAt = useRef(0)
  const starting = useRef(false)
  const active = useRef(false)
  const pendingStop = useRef<null | { cancel: boolean }>(null)
  const maxTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const live = useRef<Live | null>(null)

  const closeLive = useCallback(() => {
    const l = live.current
    live.current = null
    if (!l) return
    l.closed = true
    try {
      l.ws?.close()
    } catch {
      // already closed
    }
  }, [])

  const openLive = useCallback(async () => {
    const l: Live = { ws: null, queue: [], closed: false }
    live.current = l
    try {
      const { token } = await apiPost<SttTokenResponse>('/api/stt-token', { vault_pda: opts.vaultPda, owner_pubkey: opts.owner })
      if (l.closed) return
      const ws = new WebSocket(liveSttUrl(token, opts.languageCode))
      l.ws = ws
      ws.onopen = () => {
        for (const m of l.queue.splice(0)) ws.send(m)
      }
      ws.onmessage = (e) => {
        if (!l.closed && typeof e.data === 'string') setWords((w) => applyLiveSttMessage(w, e.data as string))
      }
    } catch {
      // Preview only: recording and payment carry on without it.
    }
  }, [opts.vaultPda, opts.owner, opts.languageCode])

  const onChunk = useCallback(async (e: AudioDataEvent) => {
    if (typeof e.data !== 'string' || !e.data) return
    setLevel(levelOf(e.data))
    const l = live.current
    if (!l || l.closed) return
    const msg = liveSttChunk(e.data)
    if (l.ws?.readyState === WebSocket.OPEN) l.ws.send(msg)
    else if (l.queue.length < 100) l.queue.push(msg)
  }, [])

  const stop = useCallback(
    async (cancel = false) => {
      if (starting.current) {
        // Still asking for the mic: stop as soon as recording begins.
        pendingStop.current = { cancel }
        return
      }
      if (maxTimer.current) clearTimeout(maxTimer.current)
      if (!active.current) return
      active.current = false
      closeLive()
      const result = await recorder.stopRecording().catch(() => null)
      setRecording(false)
      setLevel(0)
      if (cancel) {
        setWords({ firm: '', guess: '' })
        return
      }
      if (Date.now() - startedAt.current < MIN_MS || !result?.fileUri) {
        setWords({ firm: '', guess: '' })
        setHint('Speak a little longer, then send.')
        return
      }
      onRecorded(result.fileUri)
    },
    [onRecorded, recorder, closeLive],
  )

  const start = useCallback(async () => {
    if (starting.current || active.current) return
    setHint(null)
    setWords({ firm: '', guess: '' })
    starting.current = true
    pendingStop.current = null
    try {
      const perm = await requestRecordingPermissionsAsync()
      if (!perm.granted) {
        setHint('Allow microphone access to speak to pay.')
        return
      }
      if (opts.liveWords) void openLive()
      await recorder.startRecording({
        sampleRate: LIVE_STT_SAMPLE_RATE,
        channels: 1,
        encoding: 'pcm_16bit',
        interval: 100,
        output: { primary: { enabled: true } },
        onAudioStream: onChunk,
      })
      active.current = true
      startedAt.current = Date.now()
      setRecording(true)
      maxTimer.current = setTimeout(() => void stop(), MAX_MS)
    } catch {
      closeLive()
      setHint('Couldn’t start the microphone. Try again.')
    } finally {
      starting.current = false
    }
    const queued = pendingStop.current as null | { cancel: boolean }
    if (queued) {
      pendingStop.current = null
      await stop(queued.cancel)
    }
  }, [recorder, stop, onChunk, openLive, closeLive, opts.liveWords])

  const clearWords = useCallback(() => setWords({ firm: '', guess: '' }), [])

  return { recording, hint, start, stop, level, words, clearWords }
}
