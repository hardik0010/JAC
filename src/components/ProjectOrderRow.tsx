import { Reorder, useDragControls } from 'framer-motion'
import { GripVertical } from 'lucide-react'

export interface OrderProject {
  _id: string
  projectName: string
  location: string
}

export default function ProjectOrderRow({ project, index, onMove, onRemove, helpId }: {
  project: OrderProject
  index: number
  onMove: (offset: number) => void
  helpId: string
  onRemove?: () => void
}) {
  const controls = useDragControls()
  return (
    <Reorder.Item value={project._id} dragListener={false} dragControls={controls}
      whileDrag={{ boxShadow: '0 4px 16px rgba(0,0,0,0.15)' }}
      className="relative flex items-center gap-3 bg-white px-3 py-3">
      <button type="button" aria-label={`Reorder ${project.projectName}, position ${index + 1}`}
        aria-describedby={helpId}
        className="touch-none cursor-grab active:cursor-grabbing p-3 rounded hover:bg-gray-100 text-gray-600"
        onPointerDown={event => { if (event.button === 0) controls.start(event) }}
        onKeyDown={event => {
          if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
            event.preventDefault()
            onMove(event.key === 'ArrowUp' ? -1 : 1)
          }
        }}>
        <GripVertical size={20} aria-hidden="true" />
      </button>
      <div className="flex-1 min-w-0">
        <p className="font-medium">{index + 1}. {project.projectName}</p>
        <p className="text-sm text-gray-600">{project.location}</p>
      </div>
      {onRemove && <button type="button" onClick={onRemove} aria-label={`Remove ${project.projectName} from featured`}
        className="text-sm text-gray-700 underline">Remove from featured</button>}
    </Reorder.Item>
  )
}

