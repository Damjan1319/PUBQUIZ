const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const DATA_DIR = path.join(__dirname, 'data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const QUIZZES_FILE = path.join(DATA_DIR, 'quizzes.json');

// Ensure data directory exists
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

// Initialize files if they don't exist
if (!fs.existsSync(USERS_FILE)) {
  fs.writeFileSync(USERS_FILE, JSON.stringify([], null, 2));
}
if (!fs.existsSync(QUIZZES_FILE)) {
  fs.writeFileSync(QUIZZES_FILE, JSON.stringify([], null, 2));
}

// Helper functions
const readJSON = (file) => {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return [];
  }
};

const writeJSON = (file, data) => {
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
};

// USER FUNCTIONS
const createUser = (username, password) => {
  const users = readJSON(USERS_FILE);
  
  if (users.find(u => u.username.toLowerCase() === username.toLowerCase())) {
    return { success: false, message: 'Korisnicko ime vec postoji' };
  }
  
  const user = {
    id: uuidv4(),
    username,
    password, // In production, hash this!
    createdAt: new Date().toISOString()
  };
  
  users.push(user);
  writeJSON(USERS_FILE, users);
  
  return { success: true, user: { id: user.id, username: user.username } };
};

const loginUser = (username, password) => {
  const users = readJSON(USERS_FILE);
  const user = users.find(u => 
    u.username.toLowerCase() === username.toLowerCase() && 
    u.password === password
  );
  
  if (!user) {
    return { success: false, message: 'Pogresno korisnicko ime ili lozinka' };
  }
  
  return { success: true, user: { id: user.id, username: user.username } };
};

const getUser = (userId) => {
  const users = readJSON(USERS_FILE);
  const user = users.find(u => u.id === userId);
  return user ? { id: user.id, username: user.username } : null;
};

// QUIZ FUNCTIONS
const createQuiz = (userId, name, language = 'sr') => {
  const quizzes = readJSON(QUIZZES_FILE);
  const quizCode = uuidv4().substring(0, 6).toUpperCase();
  
  const quiz = {
    id: uuidv4(),
    code: quizCode,
    name,
    userId,
    language,
    rounds: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  
  quizzes.push(quiz);
  writeJSON(QUIZZES_FILE, quizzes);
  
  return quiz;
};

const getQuizzesByUser = (userId) => {
  const quizzes = readJSON(QUIZZES_FILE);
  return quizzes.filter(q => q.userId === userId);
};

const getQuizById = (quizId) => {
  const quizzes = readJSON(QUIZZES_FILE);
  return quizzes.find(q => q.id === quizId);
};

const getQuizByCode = (code) => {
  const quizzes = readJSON(QUIZZES_FILE);
  return quizzes.find(q => q.code === code.toUpperCase());
};

const updateQuiz = (quizId, updates) => {
  const quizzes = readJSON(QUIZZES_FILE);
  const index = quizzes.findIndex(q => q.id === quizId);
  
  if (index === -1) return null;
  
  quizzes[index] = {
    ...quizzes[index],
    ...updates,
    updatedAt: new Date().toISOString()
  };
  
  writeJSON(QUIZZES_FILE, quizzes);
  return quizzes[index];
};

const deleteQuiz = (quizId) => {
  const quizzes = readJSON(QUIZZES_FILE);
  const filtered = quizzes.filter(q => q.id !== quizId);
  writeJSON(QUIZZES_FILE, filtered);
  return true;
};

// ROUND FUNCTIONS
const addRound = (quizId, roundData) => {
  const quiz = getQuizById(quizId);
  if (!quiz) return null;
  
  const round = {
    id: uuidv4(),
    name: roundData.name,
    questions: roundData.questions.map(q => ({
      id: uuidv4(),
      text: q.text,
      correctAnswers: Array.isArray(q.correctAnswers) 
        ? q.correctAnswers 
        : q.correctAnswer 
          ? q.correctAnswer.split(',').map(a => a.trim())
          : [],
      points: q.points || 10,
      timeLimit: q.timeLimit || 30,
      mediaType: q.mediaType || null, // 'image', 'video', 'audio', or null
      mediaUrl: q.mediaUrl || null,
      allowPartialScore: q.allowPartialScore || false // Dozvoli parcijalno bodovanje
    }))
  };
  
  quiz.rounds.push(round);
  updateQuiz(quizId, { rounds: quiz.rounds });
  
  return round;
};

const updateRound = (quizId, roundId, roundData) => {
  const quiz = getQuizById(quizId);
  if (!quiz) return null;
  
  const roundIndex = quiz.rounds.findIndex(r => r.id === roundId);
  if (roundIndex === -1) return null;
  
  quiz.rounds[roundIndex] = {
    ...quiz.rounds[roundIndex],
    name: roundData.name,
    questions: roundData.questions.map(q => ({
      id: q.id || uuidv4(),
      text: q.text,
      correctAnswers: Array.isArray(q.correctAnswers) 
        ? q.correctAnswers 
        : q.correctAnswer 
          ? q.correctAnswer.split(',').map(a => a.trim())
          : [],
      points: q.points || 10,
      timeLimit: q.timeLimit || 30,
      mediaType: q.mediaType || null,
      mediaUrl: q.mediaUrl || null,
      allowPartialScore: q.allowPartialScore || false
    }))
  };
  
  updateQuiz(quizId, { rounds: quiz.rounds });
  return quiz.rounds[roundIndex];
};

const deleteRound = (quizId, roundId) => {
  const quiz = getQuizById(quizId);
  if (!quiz) return false;
  
  quiz.rounds = quiz.rounds.filter(r => r.id !== roundId);
  updateQuiz(quizId, { rounds: quiz.rounds });
  return true;
};

module.exports = {
  createUser,
  loginUser,
  getUser,
  createQuiz,
  getQuizzesByUser,
  getQuizById,
  getQuizByCode,
  updateQuiz,
  deleteQuiz,
  addRound,
  updateRound,
  deleteRound
};

