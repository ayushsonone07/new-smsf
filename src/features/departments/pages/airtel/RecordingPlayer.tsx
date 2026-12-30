import { useEffect, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Loader2, Play } from 'lucide-react'
import { fetchCallRecording } from '../../../../api/airtel.api'
import './CallCheck.css'

/** The recording of a call. The sound comes with the login of the person, and only once they press play. */
export function RecordingPlayer({ callId, leadId, person, length }: { callId: number | string; leadId?: string; person?: string; length?: string }) {
  const [sound, setSound] = useState<string | null>(null)
  const load = useMutation({
    mutationFn: () => fetchCallRecording(callId, leadId, person),
    onSuccess: (blob) => setSound(URL.createObjectURL(blob)),
  })
  useEffect(() => () => { if (sound) URL.revokeObjectURL(sound) }, [sound])

  if (sound) return <audio className="call-player" controls autoPlay src={sound} aria-label="Recording" />
  return (
    <span className="call-player-wrap">
      <button type="button" className="call-player" disabled={load.isPending} onClick={() => load.mutate()} aria-label="Play recording">
        {load.isPending ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
        <i aria-hidden="true" />
        <span>{load.isPending ? 'Loading…' : length || 'Play'}</span>
      </button>
      {load.error && <small role="alert">{load.error.message}</small>}
    </span>
  )
}
