const express = require('express');
const multer = require('multer');
const cloudinary = require('cloudinary').v2;
const convert = require('heic-convert');
const Project = require('../models/Project');
const HomepageSelection = require('../models/HomepageSelection');
const auth = require('../middleware/auth');
const router = express.Router();

// Configure Cloudinary with better timeout settings
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  timeout: 120000, // 120 seconds timeout for large files
  secure: true
});

// Helper function to process HEIC files with heic-convert
const processHeicWithConvert = async (buffer, filename) => {
  try {
    console.log('Processing HEIC file with heic-convert:', filename);
    
    // Convert HEIC to JPEG using heic-convert
    const jpegBuffer = await convert({
      buffer: buffer,
      format: 'JPEG',
      quality: 0.8
    });
    
    console.log('HEIC conversion successful with heic-convert');
    return jpegBuffer;
  } catch (error) {
    console.error('heic-convert processing failed:', error);
    throw new Error('Failed to process HEIC file on server');
  }
};

// Configure multer for memory storage
const upload = multer({ 
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 4 * 1024 * 1024 // 4MB limit
  },
  fileFilter: (req, file, cb) => {
    // Accept all image types including HEIC/HEIF
    if (file.mimetype.startsWith('image/') || 
        file.mimetype === 'image/heic' || 
        file.mimetype === 'image/heif' ||
        file.originalname.toLowerCase().endsWith('.heic') ||
        file.originalname.toLowerCase().endsWith('.heif')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed (including HEIC/HEIF)'), false);
    }
  }
});

// Configure multer for project images (mainImage + images)
const uploadProjectImages = multer({ 
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 4 * 1024 * 1024 // 4MB limit
  },
  fileFilter: (req, file, cb) => {
    // Accept all image types including HEIC/HEIF
    if (file.mimetype.startsWith('image/') || 
        file.mimetype === 'image/heic' || 
        file.mimetype === 'image/heif' ||
        file.originalname.toLowerCase().endsWith('.heic') ||
        file.originalname.toLowerCase().endsWith('.heif')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed (including HEIC/HEIF)'), false);
    }
  }
}).fields([
  { name: 'mainImage', maxCount: 1 },
  { name: 'images', maxCount: 10 }
]);

const portfolioOrderKey = 'portfolio-order';

async function orderedProjectPipeline(filter) {
  const order = await HomepageSelection.findById(portfolioOrderKey).lean();
  const pipeline = [{ $match: filter }];
  const sort = { isPinned: -1 };
  if (order?.projects.length) {
    // New projects have position -1 and appear first within their pin group.
    pipeline.push({ $addFields: { position: { $indexOfArray: [order.projects, '$_id'] } } });
    sort.position = 1;
  }
  pipeline.push({ $sort: { ...sort, createdAt: -1, _id: -1 } });
  return pipeline;
}

router.get('/order', auth, async (req, res, next) => {
  try {
    const pipeline = await orderedProjectPipeline({ isActive: true });
    const projects = await Project.aggregate([...pipeline, { $project: { projectName: 1, location: 1, isPinned: 1 } }]);
    res.json({ projects });
  } catch (error) {
    next(error);
  }
});

router.put('/order', auth, async (req, res, next) => {
  try {
    const ids = req.body?.projects;
    if (!Array.isArray(ids) || !ids.every(id => typeof id === 'string' && /^[a-f0-9]{24}$/.test(id)) ||
        new Set(ids).size !== ids.length) {
      return res.status(400).json({ message: 'Invalid project list.' });
    }
    const active = await Project.find({ isActive: true }).select('_id').lean();
    const submitted = new Set(ids);
    if (active.length !== ids.length || active.some(project => !submitted.has(String(project._id)))) {
      return res.status(409).json({ message: 'The project list changed. Cancel and reopen the order editor.' });
    }
    await HomepageSelection.updateOne({ _id: portfolioOrderKey }, { $set: { projects: ids } }, { upsert: true });
    res.json({ saved: true });
  } catch (error) {
    next(error);
  }
});

// Get all projects with pagination
const listProjects = (includePinState) => async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 6;
    const status = req.query.status;
    const type = req.query.type;
    const search = req.query.search;

    const skip = (page - 1) * limit;
    
    // Build filter
    const filter = { isActive: true };
    if (status) filter.status = status;
    if (type) filter.typeOfProject = type;
    if (search) {
      filter.$or = [
        { projectName: { $regex: search, $options: 'i' } },
        { projectDescription: { $regex: search, $options: 'i' } },
        { client: { $regex: search, $options: 'i' } },
        { location: { $regex: search, $options: 'i' } }
      ];
    }

    const pipeline = await orderedProjectPipeline(filter);
    const projection = includePinState ? { position: 0 } : { position: 0, isPinned: 0 };
    const projects = await Project.aggregate([...pipeline, { $skip: skip }, { $limit: limit }, { $project: projection }]);

    const total = await Project.countDocuments(filter);
    const totalPages = Math.ceil(total / limit);

    res.json({
      projects,
      pagination: {
        currentPage: page,
        totalPages,
        totalProjects: total,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1
      }
    });
  } catch (error) {
    console.error('Get projects error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

router.get('/', listProjects(false));
router.get('/management', auth, listProjects(true));

router.put('/:id/pin', auth, async (req, res, next) => {
  try {
    const isPinned = req.body?.isPinned;
    if (typeof isPinned !== 'boolean' || !/^[a-f0-9]{24}$/i.test(req.params.id)) {
      return res.status(400).json({ message: 'Invalid project or pin state.' });
    }
    const update = isPinned ? { $set: { isPinned: true } } : { $unset: { isPinned: 1 } };
    const result = await Project.updateOne({ _id: req.params.id, isActive: true }, update);
    if (!result.matchedCount) return res.status(404).json({ message: 'Project no longer available.' });
    res.json({ isPinned });
  } catch (error) {
    next(error);
  }
});

// Store the ordered homepage selection together so each save is atomic.
const selectionKey = 'featured-projects';

router.get('/featured', async (req, res, next) => {
  try {
    const selection = await HomepageSelection.findById(selectionKey).populate({
      path: 'projects',
      match: { isActive: true },
      select: 'projectName location mapLink status client area typeOfProject projectDescription images.url images.caption images.isMain'
    }).lean();
    res.json({ projects: selection?.projects || [] });
  } catch (error) {
    next(error);
  }
});

router.get('/featured/options', auth, async (req, res, next) => {
  try {
    const [projects, selection] = await Promise.all([
      Project.find({ isActive: true }).select('projectName location').sort({ projectName: 1 }).lean(),
      HomepageSelection.findById(selectionKey).lean()
    ]);
    const available = new Set(projects.map(project => String(project._id)));
    const selected = (selection?.projects || []).map(String).filter(id => available.has(id));
    res.json({ projects, selected });
  } catch (error) {
    next(error);
  }
});

router.put('/featured', auth, async (req, res, next) => {
  try {
    const ids = req.body.projects;
    if (!Array.isArray(ids) ||
        !ids.every(id => typeof id === 'string' && /^[a-f0-9]{24}$/.test(id)) ||
        new Set(ids).size !== ids.length) {
      return res.status(400).json({ message: 'Select each project only once using a valid project ID.' });
    }
    const count = await Project.countDocuments({ _id: { $in: ids }, isActive: true });
    if (count !== ids.length) {
      return res.status(400).json({ message: 'A project is no longer available. Reopen the selection to refresh it.' });
    }
    await HomepageSelection.updateOne({ _id: selectionKey }, { $set: { projects: ids } }, { upsert: true });
    res.json({ selected: ids });
  } catch (error) {
    next(error);
  }
});

// Get project by ID
router.get('/:id', async (req, res) => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project || !project.isActive) {
      return res.status(404).json({ message: 'Project not found' });
    }
    res.json({ project });
  } catch (error) {
    console.error('Get project error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Create new project (admin only)
router.post('/', auth, uploadProjectImages, async (req, res) => {
  try {
    // Debug: Log received data
    console.log('Received project data:', req.body);
    
    const {
      projectName,
      projectDescription,
      typeOfProject,
      client,
      area,
      status,
      location,
      mapLink,
      imageCaptions
    } = req.body;

    if (!projectName || !projectDescription || !typeOfProject || !client || !area || !status || !location) {
      console.log('Missing fields:', { projectName, projectDescription, typeOfProject, client, area, status, location });
      return res.status(400).json({ message: 'All fields are required' });
    }

    const images = [];
    const captions = imageCaptions ? JSON.parse(imageCaptions) : [];

    // Handle main image upload
    if (req.files && req.files.mainImage && req.files.mainImage.length > 0) {
      try {
        const file = req.files.mainImage[0];
        
        // Check file size before upload
        if (file.size > 4 * 1024 * 1024) { // 4MB limit
          return res.status(400).json({ message: 'Image is too large. Maximum size is 4MB.' });
        }

        // Convert buffer to base64 for Cloudinary
        const buffer = file.buffer;
        let processedBuffer = buffer;
        let mimeType = file.mimetype;
        
        // Handle HEIC/HEIF files by converting to JPEG using Sharp
        if (file.mimetype === 'image/heic' || file.mimetype === 'image/heif' ||
            file.originalname.toLowerCase().endsWith('.heic') ||
            file.originalname.toLowerCase().endsWith('.heif')) {
          try {
            console.log('Processing HEIC file on server:', file.originalname);
            processedBuffer = await processHeicWithConvert(buffer, file.originalname);
            mimeType = 'image/jpeg'; // Convert HEIC to JPEG for Cloudinary
          } catch (error) {
            console.error('Server-side HEIC processing failed:', error);
            return res.status(400).json({ 
              message: 'Unable to process this image. Please try a different image.' 
            });
          }
        }
        
        const base64String = processedBuffer.toString('base64');
        const dataURI = `data:${mimeType};base64,${base64String}`;

        // Upload with retry logic
        let result;
        let retryCount = 0;
        const maxRetries = 3;

        while (retryCount < maxRetries) {
          try {
            result = await cloudinary.uploader.upload(dataURI, {
              folder: 'jay-ambe-construction/projects',
              transformation: [
                { width: 800, height: 600, crop: 'fill' },
                { quality: 'auto' }
              ],
              timeout: 120000, // 120 seconds per image for large files
              resource_type: 'image'
            });
            break; // Success, exit retry loop
          } catch (uploadError) {
            retryCount++;
            console.error(`Cloudinary upload attempt ${retryCount} failed for main image:`, uploadError);
            
            if (retryCount >= maxRetries) {
              throw uploadError; // Final failure
            }
            
            // Wait before retry (exponential backoff)
            await new Promise(resolve => setTimeout(resolve, 1000 * retryCount));
          }
        }

        images.push({
          url: result.secure_url,
          cloudinaryId: result.public_id,
          caption: '',
          isMain: true
        });

        console.log(`Successfully uploaded main image: ${result.public_id}`);
      } catch (uploadError) {
        console.error('Main image upload error:', uploadError);
        return res.status(500).json({ 
          message: 'Main image upload failed after multiple attempts. Please try again with a smaller image or check your internet connection.' 
        });
      }
    }

    // Upload additional images to Cloudinary if provided
    if (req.files && req.files.images && req.files.images.length > 0) {
      for (let i = 0; i < req.files.images.length; i++) {
        try {
          const file = req.files.images[i];
          
          // Check file size before upload
          if (file.size > 5 * 1024 * 1024) { // 5MB limit
            return res.status(400).json({ message: `Image ${i + 1} is too large. Maximum size is 5MB.` });
          }

          // Convert buffer to base64 for Cloudinary
          const buffer = file.buffer;
          const base64String = buffer.toString('base64');
          const dataURI = `data:${file.mimetype};base64,${base64String}`;

          // Upload with retry logic
          let result;
          let retryCount = 0;
          const maxRetries = 3;

          while (retryCount < maxRetries) {
            try {
              result = await cloudinary.uploader.upload(dataURI, {
                folder: 'jay-ambe-construction/projects',
                transformation: [
                  { width: 800, height: 600, crop: 'fill' },
                  { quality: 'auto' }
                ],
                timeout: 120000, // 120 seconds per image for large files
                resource_type: 'image'
              });
              break; // Success, exit retry loop
            } catch (uploadError) {
              retryCount++;
              console.error(`Cloudinary upload attempt ${retryCount} failed for image ${i + 1}:`, uploadError);
              
              if (retryCount >= maxRetries) {
                throw uploadError; // Final failure
              }
              
              // Wait before retry (exponential backoff)
              await new Promise(resolve => setTimeout(resolve, 1000 * retryCount));
            }
          }

          images.push({
            url: result.secure_url,
            cloudinaryId: result.public_id,
            caption: captions[i] || ''
          });

          console.log(`Successfully uploaded image ${i + 1}: ${result.public_id}`);
        } catch (uploadError) {
          console.error(`Cloudinary upload error for image ${i + 1}:`, uploadError);
          
          // Clean up any previously uploaded images
          for (const uploadedImage of images) {
            try {
              await cloudinary.uploader.destroy(uploadedImage.cloudinaryId);
            } catch (cleanupError) {
              console.error('Error cleaning up image:', cleanupError);
            }
          }
          
          return res.status(500).json({ 
            message: `Image ${i + 1} upload failed after multiple attempts. Please try again with a smaller image or check your internet connection.` 
          });
        }
      }
    }

    // Create project
    const project = new Project({
      projectName,
      projectDescription,
      typeOfProject,
      client,
      area,
      status,
      location,
      mapLink,
      images
    });

    await project.save();
    res.status(201).json({ message: 'Project created successfully', project });

  } catch (error) {
    console.error('Create project error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Update project (admin only)
router.put('/:id', auth, uploadProjectImages, async (req, res) => {
  try {
    // Debug: Log received data
    console.log('Received update data:', req.body);
    
    const project = await Project.findById(req.params.id);
    if (!project) {
      return res.status(404).json({ message: 'Project not found' });
    }

    const {
      projectName,
      projectDescription,
      typeOfProject,
      client,
      area,
      status,
      location,
      mapLink,
      imageCaptions,
      existingImages,
      imagesToDelete
    } = req.body;

    // Update fields
    if (projectName) project.projectName = projectName;
    if (projectDescription) project.projectDescription = projectDescription;
    if (typeOfProject) project.typeOfProject = typeOfProject;
    if (client) project.client = client;
    if (area) project.area = area;
    if (status) project.status = status;
    if (location) project.location = location;
    if (mapLink !== undefined) project.mapLink = mapLink;

    // Handle existing images update
    if (existingImages) {
      const parsedExistingImages = JSON.parse(existingImages);
      project.images = project.images.map(img => {
        const existing = parsedExistingImages.find(e => e.cloudinaryId === img.cloudinaryId);
        if (existing) {
          img.caption = existing.caption || '';
        }
        return img;
      });
    }

    // Handle image deletion
    if (imagesToDelete) {
      const imagesToDeleteArray = JSON.parse(imagesToDelete);
      for (const imageId of imagesToDeleteArray) {
        try {
          await cloudinary.uploader.destroy(imageId);
        } catch (error) {
          console.error('Error deleting image from Cloudinary:', error);
        }
      }
      project.images = project.images.filter(img => !imagesToDeleteArray.includes(img.cloudinaryId));
    }

    // Handle main image upload
    if (req.files && req.files.mainImage && req.files.mainImage.length > 0) {
      try {
        const file = req.files.mainImage[0];
        
        // Check file size before upload
        if (file.size > 4 * 1024 * 1024) { // 4MB limit
          return res.status(400).json({ message: 'Image is too large. Maximum size is 4MB.' });
        }

        // Convert buffer to base64 for Cloudinary
        const buffer = file.buffer;
        let processedBuffer = buffer;
        let mimeType = file.mimetype;
        
        // Handle HEIC/HEIF files by converting to JPEG using Sharp
        if (file.mimetype === 'image/heic' || file.mimetype === 'image/heif' ||
            file.originalname.toLowerCase().endsWith('.heic') ||
            file.originalname.toLowerCase().endsWith('.heif')) {
          try {
            console.log('Processing HEIC file on server:', file.originalname);
            processedBuffer = await processHeicWithConvert(buffer, file.originalname);
            mimeType = 'image/jpeg'; // Convert HEIC to JPEG for Cloudinary
          } catch (error) {
            console.error('Server-side HEIC processing failed:', error);
            return res.status(400).json({ 
              message: 'Unable to process this image. Please try a different image.' 
            });
          }
        }
        
        const base64String = processedBuffer.toString('base64');
        const dataURI = `data:${mimeType};base64,${base64String}`;

        // Upload with retry logic
        let result;
        let retryCount = 0;
        const maxRetries = 3;

        while (retryCount < maxRetries) {
          try {
            result = await cloudinary.uploader.upload(dataURI, {
              folder: 'jay-ambe-construction/projects',
              transformation: [
                { width: 800, height: 600, crop: 'fill' },
                { quality: 'auto' }
              ],
              timeout: 120000, // 120 seconds per image for large files
              resource_type: 'image'
            });
            break; // Success, exit retry loop
          } catch (uploadError) {
            retryCount++;
            console.error(`Cloudinary upload attempt ${retryCount} failed for main image:`, uploadError);
            
            if (retryCount >= maxRetries) {
              throw uploadError; // Final failure
            }
            
            // Wait before retry (exponential backoff)
            await new Promise(resolve => setTimeout(resolve, 1000 * retryCount));
          }
        }

        project.images.push({
          url: result.secure_url,
          cloudinaryId: result.public_id,
          caption: '',
          isMain: true
        });

        console.log(`Successfully uploaded main image: ${result.public_id}`);
      } catch (uploadError) {
        console.error('Main image upload error:', uploadError);
        return res.status(500).json({ 
          message: 'Main image upload failed after multiple attempts. Please try again with a smaller image or check your internet connection.' 
        });
      }
    }

    // Handle additional image uploads
    if (req.files && req.files.images && req.files.images.length > 0) {
      const captions = imageCaptions ? JSON.parse(imageCaptions) : [];
      
      for (let i = 0; i < req.files.images.length; i++) {
        try {
          const file = req.files.images[i];
          
          // Check file size before upload
          if (file.size > 5 * 1024 * 1024) { // 5MB limit
            return res.status(400).json({ message: `Image ${i + 1} is too large. Maximum size is 5MB.` });
          }

          // Convert buffer to base64 for Cloudinary
          const buffer = file.buffer;
          const base64String = buffer.toString('base64');
          const dataURI = `data:${file.mimetype};base64,${base64String}`;

          // Upload with retry logic
          let result;
          let retryCount = 0;
          const maxRetries = 3;

          while (retryCount < maxRetries) {
            try {
              result = await cloudinary.uploader.upload(dataURI, {
                folder: 'jay-ambe-construction/projects',
                transformation: [
                  { width: 800, height: 600, crop: 'fill' },
                  { quality: 'auto' }
                ],
                timeout: 120000, // 120 seconds per image for large files
                resource_type: 'image'
              });
              break; // Success, exit retry loop
            } catch (uploadError) {
              retryCount++;
              console.error(`Cloudinary upload attempt ${retryCount} failed for image ${i + 1}:`, uploadError);
              
              if (retryCount >= maxRetries) {
                throw uploadError; // Final failure
              }
              
              // Wait before retry (exponential backoff)
              await new Promise(resolve => setTimeout(resolve, 1000 * retryCount));
            }
          }

          project.images.push({
            url: result.secure_url,
            cloudinaryId: result.public_id,
            caption: captions[i] || ''
          });

          console.log(`Successfully uploaded image ${i + 1}: ${result.public_id}`);
        } catch (uploadError) {
          console.error(`Cloudinary upload error for image ${i + 1}:`, uploadError);
          return res.status(500).json({ 
            message: `Image ${i + 1} upload failed after multiple attempts. Please try again with a smaller image or check your internet connection.` 
          });
        }
      }
    }

    await project.save();
    res.json({ message: 'Project updated successfully', project });

  } catch (error) {
    console.error('Update project error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Delete project (admin only)
router.delete('/:id', auth, async (req, res) => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) {
      return res.status(404).json({ message: 'Project not found' });
    }

    // Delete all images from Cloudinary
    if (project.images && project.images.length > 0) {
      for (const image of project.images) {
        try {
          await cloudinary.uploader.destroy(image.cloudinaryId);
        } catch (error) {
          console.error('Error deleting image from Cloudinary:', error);
        }
      }
    }

    // Soft delete
    project.isActive = false;
    await project.save();

    res.json({ message: 'Project deleted successfully' });
  } catch (error) {
    console.error('Delete project error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get project statistics
router.get('/stats/overview', async (req, res) => {
  try {
    const totalProjects = await Project.countDocuments({ isActive: true });
    const ongoingProjects = await Project.countDocuments({ status: 'ongoing', isActive: true });
    const completedProjects = await Project.countDocuments({ status: 'completed', isActive: true });
    const residentialProjects = await Project.countDocuments({ typeOfProject: 'residential', isActive: true });
    const commercialProjects = await Project.countDocuments({ typeOfProject: 'commercial', isActive: true });

    res.json({
      totalProjects,
      ongoingProjects,
      completedProjects,
      residentialProjects,
      commercialProjects
    });
  } catch (error) {
    console.error('Get stats error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Export projects to CSV (admin only)
router.get('/export/csv', auth, async (req, res) => {
  try {
    const projects = await Project.find({ isActive: true }).sort({ createdAt: -1 });
    
         // Create CSV content
           const csvHeaders = [
        'Project Name',
        'Project Description',
        'Type of Project', 
        'Client',
        'Area',
        'Status',
        'Location',
        'Map Link',
        'Number of Images',
        'Created Date'
      ];
      
      const csvRows = projects.map(project => [
        project.projectName,
        project.projectDescription,
        project.typeOfProject,
        project.client,
        project.area,
        project.status,
        project.location,
        project.mapLink || '',
        project.images ? project.images.length : 0,
        new Date(project.createdAt).toLocaleDateString()
      ]);
    
    const csvContent = [csvHeaders, ...csvRows]
      .map(row => row.map(field => `"${field}"`).join(','))
      .join('\n');
    
    // Set headers for CSV download
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="projects-${new Date().toISOString().split('T')[0]}.csv"`);
    
    res.send(csvContent);
  } catch (error) {
    console.error('CSV export error:', error);
    res.status(500).json({ message: 'Failed to export projects' });
  }
});

module.exports = router;
