const OpenAI = require('openai');

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

// Function to find relevant excerpts from documents
const findRelevantExcerpts = (documents, question) => {
  const excerpts = [];
  
  documents.forEach(doc => {
    const content = doc.content.toLowerCase();
    const questionWords = question.toLowerCase().split(' ').filter(w => w.length > 3);
    
    // Simple relevance scoring based on keyword matches
    let relevanceScore = 0;
    questionWords.forEach(word => {
      const matches = (content.match(new RegExp(word, 'g')) || []).length;
      relevanceScore += matches;
    });
    
    if (relevanceScore > 0) {
      // Extract relevant excerpt (300 characters around first keyword match)
      const firstKeyword = questionWords.find(word => content.includes(word));
      if (firstKeyword) {
        const index = content.indexOf(firstKeyword);
        const start = Math.max(0, index - 150);
        const end = Math.min(doc.content.length, index + 150);
        const excerpt = doc.content.substring(start, end).trim();
        
        excerpts.push({
          documentId: doc._id,
          documentName: doc.originalName,
          excerpt: excerpt,
          relevanceScore: relevanceScore,
          fullContent: doc.content
        });
      }
    }
  });
  
  // Sort by relevance and return top results
  return excerpts.sort((a, b) => b.relevanceScore - a.relevanceScore).slice(0, 5);
};

// Function to generate answer using OpenAI
const generateAnswer = async (question, documents) => {
  try {
    // Find relevant excerpts
    const relevantExcerpts = findRelevantExcerpts(documents, question);
    
    if (relevantExcerpts.length === 0) {
      return {
        answer: "I couldn't find any relevant information in your uploaded documents to answer this question.",
        references: []
      };
    }
    
    // Prepare context from documents
    const context = relevantExcerpts.map((excerpt, idx) => 
      `Document ${idx + 1} (${excerpt.documentName}):\n${excerpt.fullContent.substring(0, 2000)}`
    ).join('\n\n---\n\n');
    
    // Create prompt for OpenAI
    const prompt = `You are a helpful assistant that answers questions based strictly on the provided document content. 
    
Context from documents:
${context}

Question: ${question}

Instructions:
- Answer the question based ONLY on the information provided in the documents above
- If the documents don't contain enough information to answer the question, say so
- Be concise and specific
- Reference which document(s) you're using for your answer

Answer:`;

    const completion = await openai.chat.completions.create({
      model: "gpt-3.5-turbo",
      messages: [
        {
          role: "system",
          content: "You are a helpful assistant that answers questions based strictly on provided document content."
        },
        {
          role: "user",
          content: prompt
        }
      ],
      temperature: 0.3,
      max_tokens: 500
    });
    
    const answer = completion.choices[0].message.content;
    
    // Prepare references
    const references = relevantExcerpts.map(excerpt => ({
      documentId: excerpt.documentId,
      documentName: excerpt.documentName,
      excerpt: excerpt.excerpt,
      relevanceScore: excerpt.relevanceScore
    }));
    
    return {
      answer,
      references
    };
  } catch (error) {
    console.error('OpenAI API error:', error);
    throw new Error('Failed to generate answer from AI service');
  }
};

module.exports = { generateAnswer };