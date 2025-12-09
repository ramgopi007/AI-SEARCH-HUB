const express = require('express');
const { body, validationResult } = require('express-validator');
const Query = require('../models/Query');
const Document = require('../models/Document');
const auth = require('../middleware/auth');
const { generateAnswer } = require('../utils/aiService');

const router = express.Router();

// @route   POST /api/queries/ask
// @desc    Ask a question about documents
// @access  Private
router.post(
  '/ask',
  [
    auth,
    body('question').trim().notEmpty().withMessage('Question is required')
  ],
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const { question } = req.body;

      // Get all completed documents for the user
      const documents = await Document.find({
        userId: req.userId,
        status: 'completed'
      });

      if (documents.length === 0) {
        return res.status(400).json({
          message: 'No documents available. Please upload documents first.'
        });
      }

      // Generate answer using AI
      const { answer, references } = await generateAnswer(question, documents);

      // Save query to database
      const query = new Query({
        userId: req.userId,
        question,
        answer,
        references
      });

      await query.save();

      res.json({
        query: {
          id: query._id,
          question: query.question,
          answer: query.answer,
          references: query.references,
          createdAt: query.createdAt
        }
      });
    } catch (error) {
      console.error('Query error:', error);
      res.status(500).json({ message: 'Error processing your question' });
    }
  }
);

// @route   GET /api/queries
// @desc    Get query history for the user
// @access  Private
router.get('/', auth, async (req, res) => {
  try {
    const queries = await Query.find({ userId: req.userId })
      .sort({ createdAt: -1 })
      .limit(50); // Limit to last 50 queries

    res.json({ queries });
  } catch (error) {
    console.error('Get queries error:', error);
    res.status(500).json({ message: 'Error fetching query history' });
  }
});

// @route   GET /api/queries/:id
// @desc    Get a specific query
// @access  Private
router.get('/:id', auth, async (req, res) => {
  try {
    const query = await Query.findOne({
      _id: req.params.id,
      userId: req.userId
    });

    if (!query) {
      return res.status(404).json({ message: 'Query not found' });
    }

    res.json({ query });
  } catch (error) {
    console.error('Get query error:', error);
    res.status(500).json({ message: 'Error fetching query' });
  }
});

// @route   DELETE /api/queries/:id
// @desc    Delete a query from history
// @access  Private
router.delete('/:id', auth, async (req, res) => {
  try {
    const query = await Query.findOne({
      _id: req.params.id,
      userId: req.userId
    });

    if (!query) {
      return res.status(404).json({ message: 'Query not found' });
    }

    await Query.deleteOne({ _id: req.params.id });

    res.json({ message: 'Query deleted successfully' });
  } catch (error) {
    console.error('Delete query error:', error);
    res.status(500).json({ message: 'Error deleting query' });
  }
});

module.exports = router;