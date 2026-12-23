import { useEffect, useRef, useState } from 'react'
import { Button } from '../../../components/ui/Button'
import { ApiError } from '../../../api/client'
import { enrollFace, isLinkExpired } from '../../../api/public-links.api'
import { readFaceEnrollLink, type FaceEnrollLink } from '../linkData'
import { LinkDetails, LinkNotice, PublicLinkPage } from '../PublicLinkPage'

/** Public: /face/enroll?data=... (holds the person's email and a login token). */
export function FaceEnrollPage() {
  // Kept in memory only: the token in the link is a login of this person.
  const [link] = useState(() => readFaceEnrollLink(window.location.search))

  useEffect(() => {
    if (window.location.search) window.history.replaceState({}, document.title, window.location.pathname)
  }, [])

  return (
    <PublicLinkPage title="Add your face photo">
      {link ? <FaceCamera link={link} /> : (
        <LinkNotice tone="error">
          This link is not complete or is damaged. Please open it again from the email you received, or ask your admin
          for a new link.
        </LinkNotice>
      )}
    </PublicLinkPage>
  )
}

function FaceCamera({ link }: { link: FaceEnrollLink }) {
  const video = useRef<HTMLVideoElement>(null)
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (video.current) video.current.srcObject = stream
    return () => stream?.getTracks().forEach((track) => track.stop())
  }, [stream])

  const openCamera = async () => {
    setBusy(true)
    setError('')
    try {
      setStream(await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
      }))
    } catch (reason) {
      setError(cameraError(reason))
    } finally {
      setBusy(false)
    }
  }

  const savePhoto = async () => {
    setBusy(true)
    setError('')
    try {
      const photo = video.current && (await takePhoto(video.current))
      if (!photo) {
        setError('The photo could not be taken. Please wait until you see yourself, then try again.')
        return
      }
      await enrollFace(link.email, photo, link.token)
      setSaved(true)
      setStream(null)
    } catch (reason) {
      setError(saveErrorText(reason))
    } finally {
      setBusy(false)
    }
  }

  if (saved) {
    return (
      <>
        <LinkNotice tone="success">Your face photo is saved. You can close this page.</LinkNotice>
        <a className="secondary-button ui-btn--lg ui-btn--full justify-center" href="/login">Go to login</a>
      </>
    )
  }

  return (
    <>
      <LinkDetails rows={[{ label: 'Email', value: link.email }]} />
      {stream && (
        <video ref={video} autoPlay playsInline muted aria-label="Camera" className="w-full rounded-lg bg-slate-900 -scale-x-100" />
      )}
      {error && <LinkNotice tone="error">{error}</LinkNotice>}
      <Button size="lg" fullWidth className="justify-center" loading={busy} onClick={() => void (stream ? savePhoto() : openCamera())}>
        {stream ? 'Take and save photo' : 'Open camera'}
      </Button>
      <p className="text-xs text-slate-500 text-center">
        Use good light, look straight at the camera, and take off glasses or a mask.
      </p>
    </>
  )
}

async function takePhoto(video: HTMLVideoElement): Promise<Blob | null> {
  if (!video.videoWidth || !video.videoHeight) return null
  const canvas = document.createElement('canvas')
  canvas.width = video.videoWidth
  canvas.height = video.videoHeight
  const context = canvas.getContext('2d')
  if (!context) return null
  context.drawImage(video, 0, 0)
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.95))
}

function cameraError(reason: unknown): string {
  const name = (reason as { name?: string } | null)?.name
  if (name === 'NotAllowedError') return 'The camera is blocked. Please allow the camera for this page and try again.'
  if (name === 'NotFoundError') return 'No camera was found on this device.'
  if (name === 'NotReadableError') return 'The camera is used by another app. Close that app and try again.'
  return 'The camera could not be opened. Please try another browser or device.'
}

function saveErrorText(reason: unknown): string {
  if (isLinkExpired(reason)) return 'This link has expired. Please ask your admin for a new one.'
  if (reason instanceof ApiError && reason.status === 404) return 'Saving a face photo is not available right now. Please tell your admin.'
  if (reason instanceof ApiError && reason.status < 500) return reason.message
  return 'The photo could not be saved. Please try again.'
}
