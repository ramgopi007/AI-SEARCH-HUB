const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs').promises;
const Document = require('../models/Document');
const auth = require('../middleware/auth');
const { extractText } = require('../utils/pdfParser');

const router = express.Router();

// Configure multer for file upload
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, 'uploads/');
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + '-' + file.originalname);
  }
});

const fileFilter = (req, file, cb) => {
  const allowedTypes = ['application/pdf', 'text/plain'];
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Invalid file type. Only PDF and TXT files are allowed.'), false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 10 * 1024 * 1024 } // 10MB limit
});

// @route   POST /api/documents/upload
// @desc    Upload a document
// @access  Private
router.post('/upload', auth, upload.single('document'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'No file uploaded' });
    }

    const fileType = req.file.mimetype === 'application/pdf' ? 'pdf' : 'txt';
    
    // Create document record with processing status
    const document = new Document({
      userId: req.userId,
      filename: req.file.filename,
      originalName: req.file.originalname,
      fileType,
      filePath: req.file.path,
      fileSize: req.file.size,
      content: '', // Will be filled after processing
      status: 'processing'
    });

    await document.save();

    // Process document asynchronously
    processDocument(document._id, req.file.path, fileType);

    res.status(201).json({
      message: 'Document uploaded successfully',
      document: {
        id: document._id,
        originalName: document.originalName,
        fileType: document.fileType,
        status: document.status,
        uploadedAt: document.uploadedAt
      }
    });
  } catch (error) {
    console.error('Upload error:', error);
    res.status(500).json({ message: 'Error uploading document' });
  }
});

// Process document in background
const processDocument = async (documentId, filePath, fileType) => {
  try {
    const content = await extractText(filePath, fileType);
    
    await Document.findByIdAndUpdate(documentId, {
      content,
      status: 'completed',
      processedAt: new Date()
    });
  } catch (error) {
    console.error('Document processing error:', error);
    await Document.findByIdAndUpdate(documentId, {
      status: 'failed'
    });
  }
};

// @route   GET /api/documents
// @desc    Get all documents for the user
// @access  Private
router.get('/', auth, async (req, res) => {
  try {
    const documents = await Document.find({ userId: req.userId })
      .select('-content') // Exclude content for list view
      .sort({ uploadedAt: -1 });

    res.json({ documents });
  } catch (error) {
    console.error('Get documents error:', error);
    res.status(500).json({ message: 'Error fetching documents' });
  }
});

// @route   GET /api/documents/:id
// @desc    Get a specific document
// @access  Private
router.get('/:id', auth, async (req, res) => {
  try {
    const document = await Document.findOne({
      _id: req.params.id,
      userId: req.userId
    });

    if (!document) {
      return res.status(404).json({ message: 'Document not found' });
    }

    res.json({ document });
  } catch (error) {
    console.error('Get document error:', error);
    res.status(500).json({ message: 'Error fetching document' });
  }
});

// @route   DELETE /api/documents/:id
// @desc    Delete a document
// @access  Private
router.delete('/:id', auth, async (req, res) => {
  try {
    const document = await Document.findOne({
      _id: req.params.id,
      userId: req.userId
    });

    if (!document) {
      return res.status(404).json({ message: 'Document not found' });
    }

    // Delete file from filesystem
    try {
      await fs.unlink(document.filePath);
    } catch (err) {
      console.error('Error deleting file:', err);
    }

    await Document.deleteOne({ _id: req.params.id });

    res.json({ message: 'Document deleted successfully' });
  } catch (error) {
    console.error('Delete document error:', error);
    res.status(500).json({ message: 'Error deleting document' });
  }
});

module.exports = router;