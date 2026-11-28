import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, useAudioRecorderState } from 'expo-audio'
import { useCallback, useRef, useState } from 'react'

const MIN_MS = 700
const MAX_MS = 15_000

/**
 * Mic recorder for Speak. `start()` begins recording; `stop()` sends it, `stop(true)` throws it away.
 * Works for both hold-to-talk (stop on release) and tap-to-talk (stop on Send).
 * `level` (0..1) is the live microphone volume from expo-audio metering.
 */
export function useHoldToTalk(onRecorded: (uri: string) => void) {
  const recorder = useAudioRecorder({ ...RecordingPresets.HIGH_QUALITY, isMeteringEnabled: true })
  const state = useAudioRecorderState(recorder, 80)
  const [recording, setRecording] = useState(false)
  const [hint, setHint] = useState<string | null>(null)
  const startedAt = useRef(0)
  const starting = useRef(false)
  const pendingStop = useRef<null | { cancel: boolean }>(null)
  const maxTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const stop = useCallback(
    async (cancel = false) => {
      if (starting.current) {
        // Still asking for the mic: stop as soon as recording begins.
        pendingStop.current = { cancel }
        return
      }
      if (maxTimer.current) clearTimeout(maxTimer.current)
      if (!recorder.isRecording) return
      await recorder.stop()
      setRecording(false)
      if (cancel) return
      if (Date.now() - startedAt.current < MIN_MS || !recorder.uri) {
        setHint('Speak a little longer, then send.')
        return
      }
      onRecorded(recorder.uri)
    },
    [onRecorded, recorder],
  )

  const start = useCallback(async () => {
    if (starting.current || recorder.isRecording) return
    setHint(null)
    starting.current = true
    pendingStop.current = null
    try {
      const perm = await requestRecordingPermissionsAsync()
      if (!perm.granted) {
        setHint('Allow microphone access to speak to pay.')
        return
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true })
      await recorder.prepareToRecordAsync()
      recorder.record()
      startedAt.current = Date.now()
      setRecording(true)
      maxTimer.current = setTimeout(() => void stop(), MAX_MS)
    } finally {
      starting.current = false
    }
    const queued = pendingStop.current as null | { cancel: boolean }
    if (queued) {
      pendingStop.current = null
      await stop(queued.cancel)
    }
  }, [recorder, stop])

  // metering is in dBFS (about -60 quiet … 0 loud)
  const db = recording && typeof state.metering === 'number' ? state.metering : -160
  const level = Math.max(0, Math.min(1, (db + 55) / 50))
  return { recording, hint, start, stop, level }
}
