import { Camera } from 'lucide-react'
import { NextSteps } from './TabState'

/** The server has no face service yet, so there is nothing to count or list and no link that would work. */
export function FaceRecognitionTab() {
  return (
    <NextSteps
      icon={<Camera className="h-5 w-5" />}
      title="Waiting for the face service"
      note="Face recognition does not run on the server yet, so there are no people or numbers to show here."
      steps={[
        'The developer turns on the face service on the server.',
        'Each team member gets a link by mail and takes a photo of their face.',
        'This page then shows who is enrolled and who is still missing.',
      ]}
    />
  )
}
