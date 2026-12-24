import { useState } from 'react'
import { Reorder } from 'framer-motion'
import ProjectOrderRow, { type OrderProject } from './ProjectOrderRow'

type Project = OrderProject & { isPinned?: boolean }

export default function PortfolioOrderEditor({apiBase, token, onSaved}: {
  apiBase: string; token: string; onSaved: () => Promise<void>
}) {
  const [rows, setRows] = useState<Project[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  async function request(save: boolean) {
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch(`${apiBase}/projects/order`, {
        method: save ? 'PUT' : 'GET',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: save ? JSON.stringify({projects: rows.map(row => row._id)}) : undefined
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.message || 'Could not update project order.')
      if (save) {
        setRows(null)
        setMessage('Portfolio order saved.')
        await onSaved()
      } else {
        setRows(data.projects)
      }
    } catch (error) {
      setMessage(error.message)
    } finally {
      setBusy(false)
    }
  }

  return <section className="bg-white shadow sm:rounded-lg p-5">
    {rows === null ? <button disabled={busy} onClick={() => request(false)} className="font-medium text-blue-700">Rearrange projects</button> :
      <fieldset disabled={busy} className="space-y-4">
        <legend className="font-semibold">Portfolio order</legend>
        <p id="portfolio-order-help" className="text-sm text-gray-600">Drag within each group, or focus a handle and use the arrow keys. Pinned projects appear first.</p>
        {[true, false].map(pinned => {
          const group = rows.filter(row => Boolean(row.isPinned) === pinned)
          const ids = group.map(row => row._id)
          function reorder(order: string[]) {
            const byId = new Map(group.map(row => [row._id, row]))
            const arranged = order.map(id => byId.get(id))
            const other = rows.filter(row => Boolean(row.isPinned) !== pinned)
            setRows(pinned ? [...arranged, ...other] : [...other, ...arranged])
          }
          return group.length > 0 && <div key={String(pinned)}>
            <h4 className="font-medium mb-1">{pinned ? 'Pinned projects' : 'Other projects'}</h4>
            <Reorder.Group axis="y" values={ids} onReorder={reorder} className="divide-y border rounded">
              {group.map((row, index) => <ProjectOrderRow key={row._id} helpId="portfolio-order-help" project={row} index={index}
                onMove={offset => {
                  const to = index + offset
                  if (to < 0 || to >= ids.length) return
                  const moved = [...ids]
                  moved.splice(to, 0, ...moved.splice(index, 1))
                  reorder(moved)
                }} />)}
            </Reorder.Group>
          </div>
        })}
        <button onClick={() => request(true)} className="bg-blue-600 rounded text-white px-4 py-2">Save portfolio order</button>
        <button onClick={() => { setRows(null); setMessage('') }} className="ml-4">Cancel</button>
      </fieldset>}
    <p role="status" className="text-sm">{message}</p>
  </section>
}
