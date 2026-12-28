import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ExternalLink, Loader2, Play, RefreshCw } from 'lucide-react'
import {
  fetchRecordingLink,
  lookForRecording,
  type LeadMeeting,
  type LeadMeetingsView,
  type MeetingRecording,
} from '../../../api/zoho-meetings.api'
import { Badge } from '../pipeline/parts'

const minutes = (seconds: number) => (seconds < 60 ? `${seconds} sec` : `${Math.round(seconds / 60)} min`)
const tone = (score: number) => (score >= 75 ? 'green' : score >= 50 ? 'amber' : 'red')

function Score({ recording }: { recording: MeetingRecording }) {
  if (recording.score != null) return <Badge tone={tone(recording.score)}>{recording.score}/100</Badge>
  if (recording.auditStatus === 'PENDING' || recording.auditStatus === 'PROCESSING') return <span className="calls-none">Checking...</span>
  if (recording.auditStatus === 'FAILED') return <span className="calls-none">Not scored</span>
  return null
}

function Recording({ leadId, meetingId, recording }: { leadId: string; meetingId: number; recording: MeetingRecording }) {
  const video = useMutation({ mutationFn: () => fetchRecordingLink(leadId, meetingId, recording.id) })
  const working = recording.status === 'WAITING' || recording.status === 'WORKING'
  return (
    <div className="meet-rec">
      <div className="sp-row">
        {recording.saved ? !video.data && (
          <button type="button" className="sp-btn" disabled={video.isPending} onClick={() => video.mutate()}>
            {video.isPending ? <Loader2 size={16} className="animate-spin" /> : <Play size={16} />} Play recording
          </button>
        ) : recording.zohoLink && (
          <a className="sp-btn" href={recording.zohoLink} target="_blank" rel="noopener noreferrer"><ExternalLink size={16} /> Open in Zoho</a>
        )}
        {recording.seconds > 0 && <span className="calls-none">{minutes(recording.seconds)}</span>}
        <Score recording={recording} />
        {working && !recording.message && <span className="calls-none">{recording.saved ? 'Writing down what was said...' : 'Saving the recording...'}</span>}
      </div>
      {recording.message && <p className={`pay-note${recording.status === 'FAILED' ? ' is-bad' : ''}`}>{recording.message.replace(/\.$/, '')}.</p>}
      {video.error && <p role="alert" className="pay-note is-bad">{video.error.message}</p>}
      {video.data && <video controls autoPlay playsInline preload="metadata" src={video.data} aria-label="Meeting recording" />}
    </div>
  )
}

/** The recordings of one meeting that is over, or why there is none. */
export function MeetingRecordings({ leadId, meeting, ready, onLooked }: {
  leadId: string
  meeting: LeadMeeting
  /** Zoho is connected. */
  ready: boolean
  onLooked: (view: LeadMeetingsView) => void
}) {
  const queryClient = useQueryClient()
  const recordings = meeting.recordings ?? []
  const look = useMutation({
    mutationFn: () => lookForRecording(leadId, meeting.id),
    onSuccess: (view) => {
      onLooked(view)
      void queryClient.invalidateQueries({ queryKey: ['sales-audit', 'lead', leadId] })
    },
  })
  const failed = recordings.some((recording) => recording.status === 'FAILED')
  return (
    <div className="meet-recs">
      {recordings.map((recording) => <Recording key={recording.id} leadId={leadId} meetingId={meeting.id} recording={recording} />)}
      {(recordings.length === 0 || failed) && (
        <div className="sp-row">
          {recordings.length === 0 && (
            <span className="calls-none">
              {meeting.recordingExpected ? 'Waiting for the recording from Zoho.' : 'Zoho has no recording of this meeting.'}
            </span>
          )}
          {ready && (
            <button type="button" className="sp-btn" disabled={look.isPending} onClick={() => look.mutate()}>
              {look.isPending ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />} {failed ? 'Try again' : 'Check now'}
            </button>
          )}
        </div>
      )}
      {look.error && <p role="alert" className="pay-note is-bad">{look.error.message}</p>}
    </div>
  )
}
