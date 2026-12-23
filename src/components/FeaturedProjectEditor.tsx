import { useState } from 'react'

import { Reorder, useDragControls } from 'framer-motion'
import { GripVertical } from 'lucide-react'

interface Option {
  _id: string
  projectName: string
  location: string
}

function FeaturedRow({ project, index, onMove, onRemove }: {
  project: Option
  index: number
  onMove: (offset: number) => void
  onRemove: () => void
}) {
  const controls = useDragControls()
  return (
    <Reorder.Item value={project._id} dragListener={false} dragControls={controls}
      whileDrag={{ boxShadow: '0 4px 16px rgba(0,0,0,0.15)' }}
      className="relative flex items-center gap-3 bg-white px-3 py-3">
      <button type="button" aria-label={`Reorder ${project.projectName}, position ${index + 1}`}
        aria-describedby="featured-order-help"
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
      <button type="button" onClick={onRemove} aria-label={`Remove ${project.projectName} from featured`}
        className="text-sm text-gray-700 underline">Remove from featured</button>
    </Reorder.Item>
  )
}

export default function FeaturedProjectEditor({ apiBase, token }: { apiBase: string; token: string }) {
  const [options, setOptions] = useState<Option[]>([])
  const [selected, setSelected] = useState<string[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }

  async function open() {
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch(`${apiBase}/projects/featured/options`, { headers })
      if (!response.ok) throw new Error('Could not load the project selection. Please try again.')
      const data = await response.json()
      setOptions(data.projects)
      setSelected(data.selected)
    } catch (error) {
      setMessage(error.message)
    } finally {
      setBusy(false)
    }
  }

  async function save() {
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch(`${apiBase}/projects/featured`, {
        method: 'PUT', headers, body: JSON.stringify({ projects: selected })
      })
      if (!response.ok) {
        const data = await response.json().catch(() => ({}))
        throw new Error(data.message || 'Could not save featured projects.')
      }
      setSelected(null)
      setMessage('Homepage selection saved.')
    } catch (error) {
      setMessage(error.message)
    } finally {
      setBusy(false)
    }
  }

  const byId = new Map(options.map(project => [project._id, project]))
  const available = options.filter(project => !selected?.includes(project._id))

  function move(index: number, offset: number) {
    const next = [...selected]
    const target = index + offset
    if (target < 0 || target >= next.length) return
    ;[next[index], next[target]] = [next[target], next[index]]
    setSelected(next)
  }

  return (
    <section className="bg-white shadow sm:rounded-lg p-5">
      <h3 className="text-lg font-semibold">Homepage featured projects</h3>
      {selected ? (
        <fieldset disabled={busy} className="space-y-3 mt-2">
          <legend className="text-sm text-gray-600 mb-3">
            {selected.length} featured · Listed in homepage order
          </legend>
          {selected.length > 0 && <p id="featured-order-help" className="text-sm text-gray-600">
            Drag a handle to reorder, or focus it and use the arrow keys.
          </p>}
          <Reorder.Group as="ol" axis="y" values={selected} onReorder={setSelected} className="divide-y rounded-md border">
            {selected.map((id, index) => (
              <FeaturedRow key={id} project={byId.get(id)} index={index}
                onMove={offset => move(index, offset)}
                onRemove={() => setSelected(selected.filter(item => item !== id))} />
            ))}
          </Reorder.Group>
          {!selected.length && <p className="text-sm text-gray-600">Save an empty list to hide the homepage section.</p>}
          {available.length > 0 && (
            <label className="block text-sm font-medium">Add to featured
              <select value="" onChange={event => setSelected([...selected, event.target.value])}
                className="mt-1 block w-full border rounded-md p-2">
                <option value="" disabled>Choose a project to add</option>
                {available.map(project => <option key={project._id} value={project._id}>{project.projectName} — {project.location}</option>)}
              </select>
            </label>
          )}
          <button type="button" onClick={save} disabled={busy}
            className="bg-blue-600 text-white rounded-md px-4 py-2 disabled:opacity-50">Save selection</button>
          <button type="button" onClick={() => { setSelected(null); setMessage('') }} className="ml-4">Cancel</button>
        </fieldset>
      ) : (
        <button type="button" disabled={busy} onClick={open} className="mt-2 text-blue-700 font-medium">
          {busy ? 'Loading projects…' : 'Manage featured projects'}
        </button>
      )}
      <p role="status" className="text-sm mt-2">{message}</p>
    </section>
  )
}
