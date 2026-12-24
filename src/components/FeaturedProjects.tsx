import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'

import ProjectCard, { type Project } from './ProjectCard'

export default function FeaturedProjects() {
  const [projects, setProjects] = useState<Project[]>([])
  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      const apiBase = import.meta.env.VITE_API_URL || 'http://localhost:5002/api'
      const response = await fetch(`${apiBase}/projects/featured`, { signal: controller.signal })
      if (!response.ok) throw new Error('Could not load featured projects')
      const data = await response.json()
      if (Array.isArray(data.projects)) setProjects(data.projects)
    }
    load().catch(error => {
      if (!controller.signal.aborted) console.error(error)
    })
    return () => controller.abort()
  }, [])

  if (!projects.length) return null
  return (
    <section aria-labelledby="featured-projects-title" className="py-16 md:py-24 bg-primary-white">
      <div className="container-custom">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
          <h2 id="featured-projects-title" className="font-heading font-bold text-3xl md:text-5xl">Featured Projects</h2>
          <Link to="/projects" className="inline-flex items-center gap-2 font-semibold hover:underline">
            View all projects <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {projects.map((project, index) => <ProjectCard key={project._id} project={project} index={index} />)}
        </div>
      </div>
    </section>
  )
}
