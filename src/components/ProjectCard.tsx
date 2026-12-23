import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowRight, Building2, MapPin } from 'lucide-react'

interface ProjectImage {
  url: string;
  cloudinaryId: string;
  caption: string;
  isMain?: boolean;
}

export interface Project {
  _id: string;
  projectName: string;
  projectDescription: string;
  typeOfProject: string;
  client: string;
  area: string;
  status: string;
  location: string;
  mapLink?: string;
  images: ProjectImage[];
}

const truncateDescription = (description: string, maxLength: number = 100) => {
  if (description.length <= maxLength) return description
  return description.substring(0, maxLength).trim() + '...'
}

export default function ProjectCard({ project, index }: { project: Project; index: number }) {
  const navigate = useNavigate()
  const [expanded, setExpanded] = useState(false)
  return (
    <motion.div
      initial={{ opacity: 0, y: 30 }}
      whileInView={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.8, delay: Math.min(index, 5) * 0.1 }}
      viewport={{ once: true }}
      className="bg-white border border-gray-200 shadow-lg overflow-hidden group cursor-pointer hover:shadow-xl transition-all duration-300"
      onClick={() => navigate('/contact')}
    >
      <div className="relative h-64 overflow-hidden">
        {project.images && project.images.length > 0 ? (
          <ProjectImageCarousel images={project.images} />
        ) : (
          <div className="w-full h-full bg-gray-200 flex items-center justify-center">
            <Building2 className="w-16 h-16 text-gray-400" />
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent"></div>
        <div className="absolute bottom-4 left-4 right-4">
          <div className="flex items-center justify-between text-white">
            <div className="flex items-center space-x-2">
              <MapPin className="w-4 h-4" />
              {project.mapLink ? (
                <a
                  href={project.mapLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm hover:underline cursor-pointer"
                  title="Click to open in Google Maps"
                  onClick={(e) => e.stopPropagation()}
                >
                  {project.location}
                </a>
              ) : (
                <span className="text-sm">{project.location}</span>
              )}
            </div>
            <div className="flex items-center space-x-2">
              <span className={`px-2 py-1 text-xs rounded-full ${
                project.status === 'ongoing' 
                  ? 'bg-green-500 text-white' 
                  : 'bg-blue-500 text-white'
              }`}>
                {project.status}
              </span>
            </div>
          </div>
        </div>
      </div>
      <div className="p-6">
        <h3 className="text-xl font-bold mb-3 text-gray-900 group-hover:text-blue-600 transition-colors duration-300">
          {project.projectName}
        </h3>
        <p className="text-gray-600 mb-3 leading-relaxed">
          <strong>Client:</strong> {project.client}
        </p>
        <div className="text-gray-600 mb-4 leading-relaxed text-sm">
          {expanded ? (
            <div>
              <p>{project.projectDescription}</p>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setExpanded(value => !value);
                }}
                className="text-blue-600 hover:text-blue-800 text-xs font-medium mt-2"
              >
                Show Less
              </button>
            </div>
          ) : (
            <div>
              <p>{truncateDescription(project.projectDescription)}</p>
              {project.projectDescription.length > 100 && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setExpanded(value => !value);
                  }}
                  className="text-blue-600 hover:text-blue-800 text-xs font-medium mt-2"
                >
                  Read More
                </button>
              )}
            </div>
          )}
        </div>
        <div className="mb-4">
          <h4 className="text-sm font-semibold text-blue-600 mb-2">Project Details:</h4>
          <div className="space-y-2 text-sm text-gray-600">
            <div><strong>Area:</strong> {project.area}</div>
            <div><strong>Type:</strong> <span className="capitalize">{project.typeOfProject}</span></div>
            <div><strong>Images:</strong> {project.images ? project.images.length : 0}</div>
          </div>
        </div>
        <Link 
          to="/contact" 
          className="inline-flex items-center text-blue-600 font-semibold hover:text-blue-800 transition-colors duration-300"
          onClick={(e) => e.stopPropagation()}
        >
          Contact for more info
          <ArrowRight className="ml-2 w-4 h-4" />
        </Link>
      </div>
    </motion.div>
  )
}

// Image Carousel Component
const ProjectImageCarousel = ({ images }: { images: ProjectImage[] }) => {
  // Find main image index, default to 0 if not found
  const mainImageIndex = images.findIndex(img => img.isMain);
  const [currentImageIndex, setCurrentImageIndex] = useState(mainImageIndex >= 0 ? mainImageIndex : 0);

  useEffect(() => {
    if (images.length <= 1) return;

    const interval = setInterval(() => {
      setCurrentImageIndex((prevIndex) => 
        prevIndex === images.length - 1 ? 0 : prevIndex + 1
      );
    }, 3000); // Change image every 3 seconds

    return () => clearInterval(interval);
  }, [images.length]);

  if (!images || images.length === 0) {
    return (
      <div className="w-full h-full bg-gray-200 flex items-center justify-center">
        <Building2 className="w-16 h-16 text-gray-400" />
      </div>
    );
  }

  if (images.length === 1) {
    return (
      <img
        src={images[0].url}
        alt={images[0].caption || 'Project Image'}
        className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-500"
        style={{ objectPosition: 'center center' }}
      />
    );
  }

  return (
    <div className="relative w-full h-full">
      {/* Main Image */}
      <img
        src={images[currentImageIndex].url}
        alt={images[currentImageIndex].caption || 'Project Image'}
        className="w-full h-full object-cover object-center group-hover:scale-105 transition-all duration-500"
        style={{ objectPosition: 'center center' }}
      />
      
      {/* Image Caption - Only show for non-main images */}
      {images[currentImageIndex].caption && !images[currentImageIndex].isMain && (
        <div className="absolute bottom-16 left-4 right-4 text-center">
          <p className="text-white text-sm font-medium bg-black/50 px-3 py-1 rounded-full">
            {images[currentImageIndex].caption}
          </p>
        </div>
      )}
      
      {/* Navigation Dots */}
      <div className="absolute z-10 bottom-4 left-1/2 transform -translate-x-1/2 flex space-x-2">
        {images.map((_, index) => (
          <button
            key={index}
            aria-label={`Show project image ${index + 1}`}
            onClick={event => { event.stopPropagation(); setCurrentImageIndex(index) }}
            className={`w-2 h-2 rounded-full transition-all duration-300 ${
              index === currentImageIndex ? 'bg-white' : 'bg-white/50'
            }`}
          />
        ))}
      </div>
    </div>
  );
};
