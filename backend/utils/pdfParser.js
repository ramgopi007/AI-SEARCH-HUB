const fs = require('fs').promises;
const pdfParse = require('pdf-parse');

const extractTextFromPDF = async (filePath) => {
  try {
    const dataBuffer = await fs.readFile(filePath);
    const data = await pdfParse(dataBuffer);
    return data.text;
  } catch (error) {
    console.error('PDF parsing error:', error);
    throw new Error('Failed to extract text from PDF');
  }
};

const extractTextFromTXT = async (filePath) => {
  try {
    const content = await fs.readFile(filePath, 'utf-8');
    return content;
  } catch (error) {
    console.error('TXT reading error:', error);
    throw new Error('Failed to read text file');
  }
};

const extractText = async (filePath, fileType) => {
  if (fileType === 'pdf') {
    return await extractTextFromPDF(filePath);
  } else if (fileType === 'txt') {
    return await extractTextFromTXT(filePath);
  } else {
    throw new Error('Unsupported file type');
  }
};

module.exports = { extractText };